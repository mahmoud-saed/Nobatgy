# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Messaging orchestration: consent, anti-spam, enqueue, background send.

DocType controllers and APIs call ``enqueue_message`` only. Provider HTTP
lives under ``providers/``. Failures are logged; this module never raises
into booking / queue flows.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe.utils import add_days, now_datetime

from nobatgy.messaging.constants import (
	EVENT_APPOINTMENT_REMINDER,
	EVENT_BOOKING_CONFIRMATION,
	EVENT_DOCUMENT_SHARE,
	EVENT_FOLLOW_UP_REMINDER,
	EVENT_NO_SHOW_RECOVERY,
	OUTBOUND_EVENTS,
	STATUS_FAILED,
	STATUS_QUEUED,
	STATUS_SENT,
	STATUS_SKIPPED,
)
from nobatgy.messaging.templates import build_message_body
from nobatgy.utils.phone import normalize_egyptian_mobile


def enqueue_message(
	*,
	event_type: str,
	patient: str | None = None,
	appointment: str | None = None,
	reference_doctype: str | None = None,
	reference_name: str | None = None,
	clinic: str | None = None,
	to_mobile: str | None = None,
	context: dict[str, Any] | None = None,
	force_resend: bool = False,
) -> str | None:
	"""Create a WhatsApp Message Log and enqueue send when eligible.

	Returns the Message Log name, or ``None`` if creation itself failed.
	Never raises to the caller.
	"""
	try:
		return _enqueue_message(
			event_type=event_type,
			patient=patient,
			appointment=appointment,
			reference_doctype=reference_doctype,
			reference_name=reference_name,
			clinic=clinic,
			to_mobile=to_mobile,
			context=context or {},
			force_resend=force_resend,
		)
	except Exception:
		frappe.log_error(title="Nobatgy WhatsApp enqueue failed", message=frappe.get_traceback())
		return None


def send_queued_message(log_name: str) -> None:
	"""Background job: deliver one Queued Message Log via the configured provider."""
	try:
		_send_queued_message(log_name)
	except Exception:
		frappe.log_error(title="Nobatgy WhatsApp send failed", message=frappe.get_traceback())
		_safe_mark_failed(log_name, "Unhandled send error — see Error Log")


# ---------------------------------------------------------------------------
# Internal
# ---------------------------------------------------------------------------


def _enqueue_message(
	*,
	event_type: str,
	patient: str | None,
	appointment: str | None,
	reference_doctype: str | None,
	reference_name: str | None,
	clinic: str | None,
	to_mobile: str | None,
	context: dict[str, Any],
	force_resend: bool = False,
) -> str | None:
	if event_type not in OUTBOUND_EVENTS:
		frappe.throw(frappe._("Invalid WhatsApp event type: {0}").format(event_type))

	resolved = _resolve_recipients(
		patient=patient,
		appointment=appointment,
		to_mobile=to_mobile,
		clinic=clinic,
	)
	patient = resolved["patient"]
	appointment = resolved["appointment"]
	clinic = resolved["clinic"]
	mobile = resolved["mobile"]
	settings = messaging_settings(clinic)

	skip_reason = _skip_reason(
		settings=settings,
		event_type=event_type,
		patient=patient,
		appointment=appointment,
		reference_doctype=reference_doctype,
		reference_name=reference_name,
		mobile=mobile,
		force_resend=force_resend,
	)

	body = ""
	if not skip_reason:
		enriched = _enrich_context(context, patient=patient, appointment=appointment, clinic=clinic)
		body = build_message_body(event_type, enriched)

	log = frappe.get_doc(
		{
			"doctype": "WhatsApp Message Log",
			"status": STATUS_SKIPPED if skip_reason else STATUS_QUEUED,
			"direction": "Outbound",
			"event_type": event_type,
			"to_mobile": mobile or to_mobile or "",
			"patient": patient,
			"appointment": appointment,
			"reference_doctype": reference_doctype,
			"reference_name": reference_name,
			"clinic": clinic,
			"body": body or skip_reason,
			"error": skip_reason or None,
			"sent_on": now_datetime() if skip_reason else None,
		}
	)
	log.insert(ignore_permissions=True)
	frappe.db.commit()

	if skip_reason:
		return log.name

	frappe.enqueue(
		"nobatgy.messaging.service.send_queued_message",
		queue="short",
		log_name=log.name,
		enqueue_after_commit=True,
	)
	return log.name


def _send_queued_message(log_name: str) -> None:
	log = frappe.get_doc("WhatsApp Message Log", log_name)
	if log.status != STATUS_QUEUED:
		return

	from nobatgy.messaging.providers import get_provider

	try:
		provider = get_provider()
		result = provider.send_text(to_mobile=log.to_mobile, body=log.body or "")
	except Exception as exc:
		result_ok = False
		provider_message_id = None
		error = str(exc)[:500]
	else:
		result_ok = result.ok
		provider_message_id = result.provider_message_id
		error = result.error

	if result_ok:
		log.status = STATUS_SENT
		log.provider_message_id = provider_message_id
		log.sent_on = now_datetime()
		log.error = None
		log.save(ignore_permissions=True)
		_stamp_sent_markers(log)
		frappe.db.commit()
		return

	log.status = STATUS_FAILED
	log.error = error or "Send failed"
	log.sent_on = now_datetime()
	log.save(ignore_permissions=True)
	frappe.db.commit()
	frappe.log_error(title="Nobatgy WhatsApp provider failed", message=log.error)


def _skip_reason(
	*,
	settings,
	event_type: str,
	patient: str | None,
	appointment: str | None,
	reference_doctype: str | None,
	reference_name: str | None,
	mobile: str | None,
	force_resend: bool = False,
) -> str | None:
	if not settings.platform_enabled:
		return "WhatsApp is not configured on the platform"
	if not settings.whatsapp_enabled:
		return "WhatsApp disabled in clinic settings"

	if not patient:
		return "No patient linked"

	consent = frappe.db.get_value("Patient", patient, "whatsapp_consent")
	if not consent:
		return "Patient has not consented to WhatsApp"

	if not mobile:
		return "Invalid or missing mobile number"

	if event_type == EVENT_APPOINTMENT_REMINDER and appointment and not force_resend:
		if frappe.db.get_value("Appointment", appointment, "reminder_sent_on"):
			return "Reminder already sent for this appointment"

	if event_type == EVENT_NO_SHOW_RECOVERY:
		if not settings.no_show_recovery_enabled:
			return "No-show recovery disabled"
		if not force_resend:
			if appointment and frappe.db.get_value("Appointment", appointment, "no_show_recovery_sent_on"):
				return "No-show recovery already sent for this appointment"
			cooldown = int(settings.no_show_cooldown_days or 0)
			if patient and cooldown > 0 and _patient_has_recent_no_show_recovery(patient, cooldown):
				return f"No-show recovery cooldown ({cooldown} days)"

	if event_type == EVENT_FOLLOW_UP_REMINDER and reference_doctype == "Clinical Note" and reference_name:
		if frappe.db.get_value("Clinical Note", reference_name, "follow_up_reminder_sent_on"):
			return "Follow-up reminder already sent for this note"

	if event_type == EVENT_BOOKING_CONFIRMATION and appointment and not force_resend:
		existing = frappe.db.exists(
			"WhatsApp Message Log",
			{
				"appointment": appointment,
				"event_type": EVENT_BOOKING_CONFIRMATION,
				"status": ["in", [STATUS_QUEUED, STATUS_SENT, "Delivered"]],
			},
		)
		if existing:
			return "Booking confirmation already queued or sent"

	if event_type == EVENT_DOCUMENT_SHARE and reference_doctype and reference_name:
		# Allow multiple shares over time; no hard anti-spam beyond consent/mobile.
		pass

	return None


def messaging_settings(clinic: str | None) -> frappe._dict:
	"""Effective WhatsApp settings: platform provider switch AND the clinic's own toggles."""
	from nobatgy.tenancy import clinic_flag, get_clinic_setting

	platform_enabled = bool(frappe.db.get_single_value("Clinic Settings", "whatsapp_enabled"))
	return frappe._dict(
		platform_enabled=platform_enabled,
		whatsapp_enabled=platform_enabled and bool(clinic) and clinic_flag("whatsapp_enabled", clinic),
		no_show_recovery_enabled=clinic_flag("no_show_recovery_enabled", clinic),
		no_show_cooldown_days=int(get_clinic_setting("no_show_cooldown_days", clinic) or 0),
		reminder_hours_before=int(get_clinic_setting("reminder_hours_before", clinic) or 0),
	)


def _patient_has_recent_no_show_recovery(patient: str, cooldown_days: int) -> bool:
	since = add_days(now_datetime(), -cooldown_days)
	return bool(
		frappe.db.exists(
			"WhatsApp Message Log",
			{
				"patient": patient,
				"event_type": EVENT_NO_SHOW_RECOVERY,
				"status": ["in", [STATUS_QUEUED, STATUS_SENT, "Delivered"]],
				"creation": [">=", since],
			},
		)
	)


def _resolve_recipients(
	*,
	patient: str | None,
	appointment: str | None,
	to_mobile: str | None,
	clinic: str | None,
) -> dict[str, str | None]:
	appt_patient = appt_clinic = appt_mobile = None
	if appointment and frappe.db.exists("Appointment", appointment):
		row = frappe.db.get_value(
			"Appointment",
			appointment,
			["patient", "clinic", "patient_mobile"],
			as_dict=True,
		)
		if row:
			appt_patient = row.patient
			appt_clinic = row.clinic
			appt_mobile = row.patient_mobile

	patient = patient or appt_patient
	clinic = clinic or appt_clinic

	raw_mobile = to_mobile or appt_mobile
	if not raw_mobile and patient:
		raw_mobile = frappe.db.get_value("Patient", patient, "mobile")

	return {
		"patient": patient,
		"appointment": appointment,
		"clinic": clinic,
		"mobile": normalize_egyptian_mobile(raw_mobile),
	}


def _enrich_context(
	context: dict[str, Any],
	*,
	patient: str | None,
	appointment: str | None,
	clinic: str | None,
) -> dict[str, Any]:
	ctx = dict(context)

	if patient and "patient_name" not in ctx:
		ctx["patient_name"] = frappe.db.get_value("Patient", patient, "patient_name") or ""

	if clinic and "clinic_name" not in ctx:
		ctx["clinic_name"] = frappe.db.get_value("Clinic", clinic, "clinic_name") or clinic

	if appointment and frappe.db.exists("Appointment", appointment):
		row = frappe.db.get_value(
			"Appointment",
			appointment,
			["appointment_date", "appointment_time", "doctor", "patient_name", "clinic"],
			as_dict=True,
		)
		if row:
			ctx.setdefault("appointment_date", str(row.appointment_date or ""))
			ctx.setdefault(
				"appointment_time",
				str(row.appointment_time)[:5] if row.appointment_time else "",
			)
			ctx.setdefault("patient_name", row.patient_name or ctx.get("patient_name", ""))
			if row.doctor and "doctor_name" not in ctx:
				ctx["doctor_name"] = frappe.db.get_value("Doctor", row.doctor, "doctor_name") or row.doctor
			if row.clinic and "clinic_name" not in ctx:
				ctx["clinic_name"] = (
					frappe.db.get_value("Clinic", row.clinic, "clinic_name") or row.clinic
				)
		if "queue_url" not in ctx:
			from nobatgy.patient_services.queue_link import queue_url_for_appointment

			ctx["queue_url"] = queue_url_for_appointment(appointment)

	return ctx


def _stamp_sent_markers(log) -> None:
	"""Idempotent markers so schedulers / anti-spam stay correct after send."""
	now = now_datetime()
	if log.event_type == EVENT_APPOINTMENT_REMINDER and log.appointment:
		frappe.db.set_value("Appointment", log.appointment, "reminder_sent_on", now, update_modified=False)
	elif log.event_type == EVENT_NO_SHOW_RECOVERY and log.appointment:
		frappe.db.set_value(
			"Appointment", log.appointment, "no_show_recovery_sent_on", now, update_modified=False
		)
	elif (
		log.event_type == EVENT_FOLLOW_UP_REMINDER
		and log.reference_doctype == "Clinical Note"
		and log.reference_name
	):
		frappe.db.set_value(
			"Clinical Note",
			log.reference_name,
			"follow_up_reminder_sent_on",
			now,
			update_modified=False,
		)


def _safe_mark_failed(log_name: str, error: str) -> None:
	try:
		if not log_name or not frappe.db.exists("WhatsApp Message Log", log_name):
			return
		frappe.db.set_value(
			"WhatsApp Message Log",
			log_name,
			{
				"status": STATUS_FAILED,
				"error": error[:500],
				"sent_on": now_datetime(),
			},
			update_modified=False,
		)
		frappe.db.commit()
	except Exception:
		frappe.log_error(title="Nobatgy WhatsApp mark-failed error", message=frappe.get_traceback())
