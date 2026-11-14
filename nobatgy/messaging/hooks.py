# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Doc-event entrypoints for WhatsApp outbound triggers.

Keep DocType controllers thin — call these helpers; never import providers here.
All paths swallow errors so booking / queue never break.
"""

from __future__ import annotations

import frappe

from nobatgy.messaging.constants import EVENT_BOOKING_CONFIRMATION, EVENT_NO_SHOW_RECOVERY
from nobatgy.messaging.service import enqueue_message


def on_appointment_after_insert(doc, method: str | None = None) -> None:
	"""T12 — booking confirmation after a new Appointment is inserted."""
	notify_booking_confirmation(doc)


def on_appointment_no_show(appointment_name: str) -> None:
	"""T13 — no-show recovery after queue status becomes No-show."""
	try:
		_enqueue_no_show_recovery(appointment_name)
	except Exception:
		frappe.log_error(title="Nobatgy no-show recovery hook failed", message=frappe.get_traceback())


def notify_booking_confirmation(doc) -> None:
	"""Public entry for booking confirmation (insert, reschedule, resend)."""
	try:
		_enqueue_booking_confirmation(doc)
	except Exception:
		frappe.log_error(title="Nobatgy booking confirmation failed", message=frappe.get_traceback())


def _enqueue_booking_confirmation(doc) -> None:
	# Walk-ins are already at the clinic — skip confirmation spam.
	if getattr(doc, "is_walk_in", 0):
		return
	if getattr(doc, "queue_status", None) in ("Cancelled", "No-show"):
		return

	enqueue_message(
		event_type=EVENT_BOOKING_CONFIRMATION,
		patient=doc.patient,
		appointment=doc.name,
		clinic=doc.clinic,
		to_mobile=doc.patient_mobile,
		reference_doctype="Appointment",
		reference_name=doc.name,
	)


def _enqueue_no_show_recovery(appointment_name: str) -> None:
	if not appointment_name or not frappe.db.exists("Appointment", appointment_name):
		return

	row = frappe.db.get_value(
		"Appointment",
		appointment_name,
		["name", "patient", "clinic", "patient_mobile", "queue_status", "no_show_recovery_sent_on"],
		as_dict=True,
	)
	if not row or row.queue_status != "No-show":
		return

	enqueue_message(
		event_type=EVENT_NO_SHOW_RECOVERY,
		patient=row.patient,
		appointment=row.name,
		clinic=row.clinic,
		to_mobile=row.patient_mobile,
		reference_doctype="Appointment",
		reference_name=row.name,
	)
