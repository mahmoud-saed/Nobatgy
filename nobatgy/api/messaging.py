# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Reception WhatsApp helpers (manual resend)."""

from __future__ import annotations

import frappe
from frappe import _

from nobatgy import tenancy
from nobatgy.messaging.constants import (
	EVENT_APPOINTMENT_REMINDER,
	EVENT_BOOKING_CONFIRMATION,
	EVENT_NO_SHOW_RECOVERY,
	STATUS_QUEUED,
	STATUS_SKIPPED,
)
from nobatgy.messaging.service import enqueue_message

EVENT_ALIASES = {
	"booking_confirmation": EVENT_BOOKING_CONFIRMATION,
	"Booking Confirmation": EVENT_BOOKING_CONFIRMATION,
	"appointment_reminder": EVENT_APPOINTMENT_REMINDER,
	"Appointment Reminder": EVENT_APPOINTMENT_REMINDER,
	"no_show_recovery": EVENT_NO_SHOW_RECOVERY,
	"No-show Recovery": EVENT_NO_SHOW_RECOVERY,
}


def _require_reception() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection({"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin"}):
		frappe.throw(_("Only reception staff can resend WhatsApp messages"), frappe.PermissionError)


@frappe.whitelist()
def resend_appointment_message(
	appointment: str,
	event_type: str = "booking_confirmation",
) -> dict:
	"""Manually resend an outbound WhatsApp message for an appointment."""
	_require_reception()

	resolved_event = EVENT_ALIASES.get(event_type or "booking_confirmation")
	if not resolved_event:
		frappe.throw(_("Unsupported event type: {0}").format(event_type))

	doc = tenancy.get_tenant_doc("Appointment", appointment)
	if not doc.patient:
		return {"queued": False, "log": None, "reason": "No patient linked"}

	consent = frappe.db.get_value("Patient", doc.patient, "whatsapp_consent")
	if not consent:
		return {"queued": False, "log": None, "reason": "Patient has not consented to WhatsApp"}

	mobile = (doc.patient_mobile or "").strip()
	if not mobile:
		return {"queued": False, "log": None, "reason": "No mobile number"}

	if resolved_event == EVENT_BOOKING_CONFIRMATION and doc.queue_status in ("Cancelled", "No-show"):
		return {"queued": False, "log": None, "reason": f"Appointment is {doc.queue_status}"}

	log_name = enqueue_message(
		event_type=resolved_event,
		patient=doc.patient,
		appointment=doc.name,
		clinic=doc.clinic,
		to_mobile=mobile,
		reference_doctype="Appointment",
		reference_name=doc.name,
		force_resend=True,
	)
	if not log_name:
		return {"queued": False, "log": None, "reason": "Enqueue failed"}

	status, error = frappe.db.get_value("WhatsApp Message Log", log_name, ["status", "error"])
	return {
		"queued": status == STATUS_QUEUED,
		"log": log_name,
		"status": status,
		"reason": error if status == STATUS_SKIPPED else None,
	}
