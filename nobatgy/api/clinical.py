# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Clinical note helpers."""

from __future__ import annotations

import base64
import re

import frappe
from frappe import _
from frappe.utils.file_manager import save_file


@frappe.whitelist()
def get_or_create_note_for_appointment(appointment: str) -> str:
	"""Return existing note for an appointment, or create a Draft one."""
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


@frappe.whitelist()
def save_handwriting(clinical_note: str, image_data: str) -> str:
	"""Save a canvas PNG (data URL) onto Clinical Note.handwriting_image."""
	if not clinical_note or not image_data:
		frappe.throw(_("Clinical Note and image are required"))

	match = re.match(r"^data:image/png;base64,(.+)$", image_data, re.DOTALL)
	if not match:
		frappe.throw(_("Invalid handwriting image"))

	content = base64.b64decode(match.group(1))
	file_doc = save_file(
		f"handwriting-{clinical_note}.png",
		content,
		"Clinical Note",
		clinical_note,
		is_private=1,
	)
	frappe.db.set_value("Clinical Note", clinical_note, "handwriting_image", file_doc.file_url)
	return file_doc.file_url
