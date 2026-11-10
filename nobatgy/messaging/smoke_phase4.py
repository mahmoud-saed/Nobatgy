# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Phase 4 smoke checks (Group G). Run via::

	bench --site nobatgy.localhost execute nobatgy.messaging.smoke_phase4.run
"""

from __future__ import annotations

import frappe
from frappe.utils import add_to_date, now_datetime, today
from werkzeug.test import EnvironBuilder
from werkzeug.wrappers import Request

from nobatgy.api.queue import set_queue_status
from nobatgy.messaging import send_queued_message
from nobatgy.messaging.constants import (
	EVENT_APPOINTMENT_REMINDER,
	EVENT_BOOKING_CONFIRMATION,
	EVENT_DOCUMENT_SHARE,
	EVENT_NO_SHOW_RECOVERY,
)
from nobatgy.messaging.reminders import send_due_appointment_reminders
from nobatgy.messaging.share import share_document, validate_token
from nobatgy.messaging.webhook import _process_inbound, process_request


def run() -> dict:
	"""Return a dict of smoke results. Never leaves WhatsApp enabled."""
	frappe.set_user("Administrator")
	frappe.local.request = None
	results: dict[str, str] = {}

	patient = frappe.db.get_value("Patient", {}, ["name", "mobile_normalized", "mobile"], as_dict=True)
	doctor = frappe.db.get_value("Doctor", {}, "name")
	clinic = frappe.db.get_value("Clinic", {}, "name")
	ctype = frappe.db.get_value("Consultation Type", {}, ["name", "default_price"], as_dict=True)
	assert patient and doctor and clinic and ctype, "Missing Phase 1 fixtures"

	# --- T24 disabled path ---
	_set_whatsapp(enabled=0)
	appt = _new_appointment(patient.name, doctor, clinic, ctype, "10:00:00")
	log = frappe.db.get_value(
		"WhatsApp Message Log",
		{"appointment": appt.name, "event_type": EVENT_BOOKING_CONFIRMATION},
		["name", "status"],
		as_dict=True,
	)
	assert log and log.status == "Skipped", log
	results["t24_booking_disabled"] = "ok"

	# Queue transition must not raise even with messaging imported.
	set_queue_status(appt.name, "Waiting")
	set_queue_status(appt.name, "Booked")
	results["t24_queue_ok"] = "ok"

	# --- T25 mock path ---
	_set_whatsapp(enabled=1, provider="Mock")

	appt2 = _new_appointment(patient.name, doctor, clinic, ctype, "11:00:00")
	log2 = frappe.db.get_value(
		"WhatsApp Message Log",
		{"appointment": appt2.name, "event_type": EVENT_BOOKING_CONFIRMATION},
		["name", "status"],
		as_dict=True,
	)
	assert log2 and log2.status == "Queued", log2
	send_queued_message(log2.name)
	assert frappe.db.get_value("WhatsApp Message Log", log2.name, "status") == "Sent"
	results["t25_booking"] = "ok"

	# Reminder for soon appointment
	soon = add_to_date(now_datetime(), hours=2)
	appt3 = _new_appointment(
		patient.name,
		doctor,
		clinic,
		ctype,
		soon.strftime("%H:%M:%S"),
		on_date=str(soon.date()),
	)
	send_due_appointment_reminders()
	rem = frappe.db.get_value(
		"WhatsApp Message Log",
		{"appointment": appt3.name, "event_type": EVENT_APPOINTMENT_REMINDER},
		["name", "status"],
		as_dict=True,
	)
	assert rem and rem.status == "Queued", rem
	send_queued_message(rem.name)
	results["t25_reminder"] = "ok"

	# No-show
	set_queue_status(appt2.name, "No-show")
	ns = frappe.db.get_value(
		"WhatsApp Message Log",
		{"appointment": appt2.name, "event_type": EVENT_NO_SHOW_RECOVERY},
		["name", "status"],
		as_dict=True,
	)
	assert ns and ns.status == "Queued", ns
	send_queued_message(ns.name)
	results["t25_noshow"] = "ok"

	# Confirm reply
	wa = (patient.mobile_normalized or "").replace("+", "")
	appt4 = _new_appointment(patient.name, doctor, clinic, ctype, "14:00:00")
	_process_inbound(
		{"from_mobile": wa, "profile_name": "Smoke", "text": "CONFIRM", "provider_message_id": "smoke-c"}
	)
	assert frappe.db.get_value("Appointment", appt4.name, "patient_confirmation") == "Confirmed"
	results["t25_confirm"] = "ok"

	# Webhook GET
	builder = EnvironBuilder(
		path="/nobatgy_whatsapp_webhook",
		method="GET",
		query_string="hub.mode=subscribe&hub.verify_token=nobatgy-test-token&hub.challenge=g-challenge",
	)
	frappe.local.request = Request(builder.get_environ())
	frappe.form_dict = frappe._dict(frappe.local.request.args)
	status, body, _ = process_request()
	assert status == 200 and body == "g-challenge", (status, body)
	results["t25_webhook_get"] = "ok"

	# Share
	note = frappe.db.get_value("Clinical Note", {"note_status": "Approved"}, "name")
	assert note, "Need an Approved Clinical Note"
	share = share_document("Clinical Note", note)
	assert validate_token(share["token"])
	share_logs = frappe.get_all(
		"WhatsApp Message Log",
		filters={"event_type": EVENT_DOCUMENT_SHARE, "reference_name": note},
		fields=["name", "status"],
		order_by="creation desc",
		limit_page_length=1,
	)
	if share_logs and share_logs[0].status == "Queued":
		send_queued_message(share_logs[0].name)
	results["t25_share"] = "ok"

	# Workspace links present
	ws = frappe.get_doc("Workspace", "Nobatgy")
	labels = {row.label for row in ws.links}
	assert "WhatsApp Message Log" in labels and "Secure Document Link" in labels
	results["t22_workspace"] = "ok"

	# Appointment meta read-only
	meta = frappe.get_meta("Appointment")
	assert meta.get_field("patient_confirmation").read_only
	assert meta.get_field("reminder_sent_on").read_only
	assert meta.get_field("no_show_recovery_sent_on").read_only
	results["t21_readonly"] = "ok"

	_set_whatsapp(enabled=0, cooldown_days=7)
	frappe.db.commit()
	results["final"] = "Phase 4 smoke passed"
	return results


def _set_whatsapp(*, enabled: int, provider: str = "Mock", cooldown_days: int | None = None) -> None:
	cs = frappe.get_single("Clinic Settings")
	cs.whatsapp_enabled = enabled
	cs.whatsapp_provider = provider
	cs.whatsapp_webhook_verify_token = "nobatgy-test-token"
	cs.reminder_hours_before = 24
	cs.no_show_recovery_enabled = 1
	# 0 during smoke so repeated local runs stay deterministic; restore 7 on cleanup.
	cs.no_show_cooldown_days = 0 if cooldown_days is None else cooldown_days
	cs.document_share_expiry_hours = 72
	cs.save(ignore_permissions=True)
	frappe.db.commit()
	frappe.clear_cache()


def _new_appointment(patient, doctor, clinic, ctype, time, on_date=None):
	doc = frappe.get_doc(
		{
			"doctype": "Appointment",
			"clinic": clinic,
			"patient": patient,
			"doctor": doctor,
			"appointment_date": on_date or today(),
			"appointment_time": time,
			"consultation_type": ctype.name,
			"consultation_price": ctype.default_price or 100,
			"queue_status": "Booked",
			"is_walk_in": 0,
		}
	).insert(ignore_permissions=True)
	frappe.db.commit()
	return doc
