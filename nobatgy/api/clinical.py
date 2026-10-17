# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Clinical note helpers for the doctor dashboard (FR-07 / FR-08)."""

from __future__ import annotations

import frappe
from frappe import _


@frappe.whitelist()
def get_or_create_note_for_appointment(appointment: str) -> str:
	"""Return existing draft/approved note for an appointment, or create a Draft one."""
	if not appointment:
		frappe.throw(_("Appointment is required"))

	existing = frappe.db.get_value("Clinical Note", {"appointment": appointment}, "name")
	if existing:
		return existing

	appt = frappe.get_doc("Appointment", appointment)
	note = frappe.get_doc(
		{
			"doctype": "Clinical Note",
			"appointment": appt.name,
			"clinic": appt.clinic,
			"patient": appt.patient,
			"doctor": appt.doctor,
			"consultation_date": appt.appointment_date,
			"note_status": "Draft",
		}
	)
	note.insert()
	return note.name
