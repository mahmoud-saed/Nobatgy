# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Inbound Meta WhatsApp webhook — verify + confirm/cancel replies.

Public URL: ``/nobatgy_whatsapp_webhook`` (custom page renderer).
Also exposed as ``/api/method/nobatgy.messaging.webhook.whatsapp_webhook``.
"""

from __future__ import annotations

import json
import re
from typing import Any

import frappe
from frappe.utils import now_datetime
from frappe.website.page_renderers.base_renderer import BaseRenderer
from frappe.website.utils import build_response

from nobatgy.messaging.constants import (
	EVENT_CANCEL_REPLY,
	EVENT_CONFIRM_REPLY,
	STATUS_RECEIVED,
)
from nobatgy.utils.phone import normalize_egyptian_mobile

CONFIRM_WORDS = frozenset({"confirm", "yes", "ok", "1", "تأكيد", "تاكيد", "نعم"})
CANCEL_WORDS = frozenset({"cancel", "no", "0", "إلغاء", "الغاء", "لا"})


class WhatsAppWebhookRenderer(BaseRenderer):
	"""Serve Meta GET challenge + POST inbound as plain HTTP (no HTML shell)."""

	def can_render(self):
		return self.path == "nobatgy_whatsapp_webhook"

	def render(self):
		frappe.local.flags.ignore_csrf = True
		status, body, mimetype = process_request()
		headers = {"Content-Type": mimetype}
		return build_response(self.path, body, http_status_code=status, headers=headers)


@frappe.whitelist(allow_guest=True, methods=["GET", "POST"])
def whatsapp_webhook() -> str | dict:
	"""API fallback for Meta callback URL."""
	frappe.local.flags.ignore_csrf = True
	status, body, mimetype = process_request()
	frappe.local.response["http_status_code"] = status
	if mimetype.startswith("text/"):
		frappe.local.response["type"] = "text"
		frappe.local.response["message"] = body
		return body
	frappe.local.response["type"] = "json"
	try:
		return json.loads(body) if body else {"ok": True}
	except json.JSONDecodeError:
		return {"ok": True, "raw": body}


def process_request() -> tuple[int, str, str]:
	"""Return ``(status_code, body, mimetype)`` for the current request."""
	try:
		if frappe.request.method == "GET":
			return _handle_get()
		if frappe.request.method == "POST":
			return _handle_post()
		return 405, "Method Not Allowed", "text/plain; charset=utf-8"
	except Exception:
		frappe.log_error(title="Nobatgy WhatsApp webhook failed", message=frappe.get_traceback())
		# Always 200 on POST so Meta does not retry forever on our bugs.
		if frappe.request.method == "POST":
			return 200, json.dumps({"ok": False}), "application/json"
		return 500, "Error", "text/plain; charset=utf-8"


def _handle_get() -> tuple[int, str, str]:
	params = frappe.form_dict
	mode = params.get("hub.mode") or params.get("hub_mode")
	token = params.get("hub.verify_token") or params.get("hub_verify_token")
	challenge = params.get("hub.challenge") or params.get("hub_challenge")

	expected = frappe.db.get_single_value("Clinic Settings", "whatsapp_webhook_verify_token") or ""
	if mode == "subscribe" and expected and token == expected and challenge is not None:
		return 200, str(challenge), "text/plain; charset=utf-8"
	return 403, "Forbidden", "text/plain; charset=utf-8"


def _handle_post() -> tuple[int, str, str]:
	payload = _read_json_payload()
	for inbound in iter_inbound_messages(payload):
		_process_inbound(inbound)
	return 200, json.dumps({"ok": True}), "application/json"


def _read_json_payload() -> dict[str, Any]:
	raw = frappe.request.get_data(as_text=True) or ""
	if not raw:
		return {}
	try:
		data = json.loads(raw)
		return data if isinstance(data, dict) else {}
	except json.JSONDecodeError:
		return {}


def iter_inbound_messages(payload: dict[str, Any]):
	"""Yield normalized inbound dicts from a Meta Cloud API webhook payload."""
	for entry in payload.get("entry") or []:
		for change in entry.get("changes") or []:
			value = change.get("value") or {}
			contacts = {c.get("wa_id"): c for c in (value.get("contacts") or []) if c.get("wa_id")}
			for msg in value.get("messages") or []:
				wa_id = msg.get("from")
				contact = contacts.get(wa_id) or {}
				profile = (contact.get("profile") or {}).get("name") or ""
				text = ""
				if msg.get("type") == "text":
					text = ((msg.get("text") or {}).get("body")) or ""
				elif msg.get("type") == "button":
					text = ((msg.get("button") or {}).get("text")) or ""
				elif msg.get("type") == "interactive":
					interactive = msg.get("interactive") or {}
					text = (
						((interactive.get("button_reply") or {}).get("title"))
						or ((interactive.get("list_reply") or {}).get("title"))
						or ""
					)
				yield {
					"from_mobile": wa_id,
					"profile_name": profile,
					"text": text,
					"provider_message_id": msg.get("id"),
					"timestamp": msg.get("timestamp"),
				}


def _process_inbound(inbound: dict[str, Any]) -> None:
	raw_mobile = inbound.get("from_mobile")
	mobile = normalize_egyptian_mobile(raw_mobile) or normalize_egyptian_mobile(f"+{raw_mobile}")
	text = (inbound.get("text") or "").strip()
	intent = classify_reply(text)

	appointment = _find_target_appointment(None, mobile) if mobile else None
	clinic = None
	if appointment:
		patient, clinic = frappe.db.get_value("Appointment", appointment, ["patient", "clinic"])
	else:
		patient = _find_patient(mobile, raw_mobile)
		clinic = frappe.db.get_value("Patient", patient, "clinic") if patient else None

	if intent == "confirm":
		event_type = EVENT_CONFIRM_REPLY
	elif intent == "cancel":
		event_type = EVENT_CANCEL_REPLY
	else:
		event_type = "Other"

	log = frappe.get_doc(
		{
			"doctype": "WhatsApp Message Log",
			"status": STATUS_RECEIVED,
			"direction": "Inbound",
			"event_type": event_type,
			"to_mobile": mobile or (f"+{raw_mobile}" if raw_mobile else ""),
			"patient": patient,
			"clinic": clinic,
			"appointment": appointment,
			"reference_doctype": "Appointment" if appointment else None,
			"reference_name": appointment,
			"body": text,
			"provider_message_id": inbound.get("provider_message_id"),
			"sent_on": now_datetime(),
		}
	)
	log.insert(ignore_permissions=True)

	if intent and appointment:
		_apply_appointment_reply(appointment, intent)

	frappe.db.commit()


def classify_reply(text: str) -> str | None:
	"""Return ``confirm``, ``cancel``, or ``None``."""
	if not text:
		return None
	normalized = re.sub(r"\s+", " ", text.strip().lower())
	# Exact / first-token match keeps free-text noise from cancelling visits.
	token = normalized.split(" ", 1)[0]
	token = token.strip(".,!؟?")
	if normalized in CONFIRM_WORDS or token in CONFIRM_WORDS:
		return "confirm"
	if normalized in CANCEL_WORDS or token in CANCEL_WORDS:
		return "cancel"
	return None


def _find_patient(mobile: str | None, raw_mobile: str | None) -> str | None:
	"""Kept for compatibility: first patient matching the number (any clinic)."""
	matches = _find_patients(mobile, raw_mobile)
	return matches[0] if matches else None


def _find_patients(mobile: str | None, raw_mobile: str | None) -> list[str]:
	"""All patients (across clinics) that use this mobile number."""
	if mobile:
		rows = frappe.get_all(
			"Patient", filters={"mobile_normalized": mobile}, pluck="name", limit_page_length=20
		)
		if rows:
			return rows
	digits = "".join(ch for ch in str(raw_mobile or mobile or "") if ch.isdigit())
	if len(digits) >= 10:
		tail = digits[-10:]
		return frappe.get_all(
			"Patient",
			filters={"mobile": ["like", f"%{tail}%"]},
			pluck="name",
			limit_page_length=20,
		)
	return []


def _find_target_appointment(patient: str | None, mobile: str | None) -> str | None:
	"""Pick the Booked appointment this reply most likely refers to.

	1. The appointment of the latest outbound message sent to this number (the patient is
	   replying to that clinic's confirmation / reminder).
	2. Otherwise the nearest upcoming Booked visit of any patient using this number.
	"""
	if mobile:
		recent = frappe.get_all(
			"WhatsApp Message Log",
			filters={
				"direction": "Outbound",
				"to_mobile": mobile,
				"appointment": ["is", "set"],
			},
			pluck="appointment",
			order_by="creation desc",
			limit_page_length=5,
		)
		for name in recent:
			if frappe.db.get_value("Appointment", name, "queue_status") == "Booked":
				return name

	patients = [patient] if patient else _find_patients(mobile, mobile)
	if not patients:
		return None
	rows = frappe.get_all(
		"Appointment",
		filters={
			"queue_status": "Booked",
			"patient": ["in", patients],
			"appointment_date": [">=", frappe.utils.today()],
		},
		pluck="name",
		order_by="appointment_date asc, appointment_time asc",
		limit_page_length=1,
	)
	return rows[0] if rows else None


def _apply_appointment_reply(appointment: str, intent: str) -> None:
	doc = frappe.get_doc("Appointment", appointment)
	if intent == "confirm":
		doc.patient_confirmation = "Confirmed"
		doc.save(ignore_permissions=True)
		return

	if intent == "cancel":
		doc.patient_confirmation = "Cancelled by Patient"
		# Only cancel the visit if reception has not already moved the queue.
		if doc.queue_status == "Booked":
			doc.queue_status = "Cancelled"
		doc.save(ignore_permissions=True)
