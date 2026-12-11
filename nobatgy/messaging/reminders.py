# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Scheduled WhatsApp reminder jobs (hourly appointment + daily follow-up)."""

from __future__ import annotations

from datetime import datetime, timedelta

import frappe
from frappe.utils import get_datetime, getdate, now_datetime, today

from nobatgy.messaging.constants import EVENT_APPOINTMENT_REMINDER, EVENT_FOLLOW_UP_REMINDER
from nobatgy.messaging.service import enqueue_message


def send_due_appointment_reminders() -> None:
	"""Hourly: enqueue reminders for Booked appointments inside the reminder window."""
	try:
		_send_due_appointment_reminders()
	except Exception:
		frappe.log_error(title="Nobatgy appointment reminders job failed", message=frappe.get_traceback())


def send_due_follow_up_reminders() -> None:
	"""Daily: enqueue follow-up reminders for Clinical Notes due today."""
	try:
		_send_due_follow_up_reminders()
	except Exception:
		frappe.log_error(title="Nobatgy follow-up reminders job failed", message=frappe.get_traceback())


def _whatsapp_clinics() -> list[str]:
	"""Clinics that opted into WhatsApp (only when the platform provider is enabled)."""
	if not frappe.db.get_single_value("Clinic Settings", "whatsapp_enabled"):
		return []
	return frappe.get_all(
		"Clinic",
		filters={
			"whatsapp_enabled": 1,
			"is_active": 1,
			"subscription_status": ["not in", ["Suspended", "Cancelled"]],
		},
		pluck="name",
	)


def _send_due_appointment_reminders() -> None:
	from nobatgy.messaging.service import messaging_settings

	for clinic in _whatsapp_clinics():
		hours = messaging_settings(clinic).reminder_hours_before or 24
		if hours > 0:
			_send_clinic_appointment_reminders(clinic, hours)


def _send_clinic_appointment_reminders(clinic: str, hours: int) -> None:
	now = now_datetime()
	window_end = now + timedelta(hours=hours)
	# Look at today and tomorrow (covers overnight windows); filter precisely in Python.
	dates = {getdate(now), getdate(window_end)}

	rows = frappe.get_all(
		"Appointment",
		filters={
			"clinic": clinic,
			"queue_status": "Booked",
			"reminder_sent_on": ["is", "not set"],
			"appointment_date": ["in", list(dates)],
			"is_walk_in": 0,
		},
		fields=[
			"name",
			"patient",
			"clinic",
			"patient_mobile",
			"appointment_date",
			"appointment_time",
		],
		limit_page_length=500,
	)

	for row in rows:
		appt_dt = _appointment_datetime(row.appointment_date, row.appointment_time)
		if appt_dt is None:
			continue
		# Due when appointment is in the future and within the reminder window.
		if now < appt_dt <= window_end:
			enqueue_message(
				event_type=EVENT_APPOINTMENT_REMINDER,
				patient=row.patient,
				appointment=row.name,
				clinic=row.clinic,
				to_mobile=row.patient_mobile,
				reference_doctype="Appointment",
				reference_name=row.name,
			)


def _send_due_follow_up_reminders() -> None:
	clinics = _whatsapp_clinics()
	if not clinics:
		return

	rows = frappe.get_all(
		"Clinical Note",
		filters={
			"clinic": ["in", clinics],
			"note_status": "Approved",
			"follow_up_date": today(),
			"follow_up_reminder_sent_on": ["is", "not set"],
		},
		fields=["name", "patient", "clinic", "doctor", "follow_up_date"],
		limit_page_length=500,
	)

	for row in rows:
		enqueue_message(
			event_type=EVENT_FOLLOW_UP_REMINDER,
			patient=row.patient,
			clinic=row.clinic,
			reference_doctype="Clinical Note",
			reference_name=row.name,
			context={
				"follow_up_date": str(row.follow_up_date),
				"doctor_name": frappe.db.get_value("Doctor", row.doctor, "doctor_name") if row.doctor else "",
			},
		)


def _appointment_datetime(appointment_date, appointment_time) -> datetime | None:
	if not appointment_date:
		return None
	date_part = getdate(appointment_date)
	if appointment_time:
		try:
			return get_datetime(f"{date_part} {appointment_time}")
		except Exception:
			pass
	# No time → treat as start of day so morning job can still fire.
	return get_datetime(f"{date_part} 00:00:00")
