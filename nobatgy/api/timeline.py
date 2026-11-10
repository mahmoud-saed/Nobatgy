# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient timeline aggregation (FR-13)."""

from __future__ import annotations

import frappe
from frappe import _


@frappe.whitelist()
def get_patient_timeline(patient: str) -> list[dict]:
	if not patient:
		frappe.throw(_("Patient is required"))

	entries: list[dict] = []

	for note in frappe.get_all(
		"Clinical Note",
		filters={"patient": patient},
		fields=[
			"name",
			"consultation_date",
			"note_status",
			"diagnosis",
			"doctor",
			"modified",
		],
		order_by="consultation_date desc, modified desc",
		limit_page_length=100,
	):
		entries.append(
			{
				"doctype": "Clinical Note",
				"name": note.name,
				"date": note.consultation_date,
				"status": note.note_status,
				"title": _("Clinical Note"),
				"summary": note.diagnosis or "",
				"doctor": note.doctor,
			}
		)

	for rx in frappe.get_all(
		"Prescription",
		filters={"patient": patient},
		fields=["name", "prescription_date", "prescription_status", "doctor", "title"],
		order_by="prescription_date desc, modified desc",
		limit_page_length=100,
	):
		entries.append(
			{
				"doctype": "Prescription",
				"name": rx.name,
				"date": rx.prescription_date,
				"status": rx.prescription_status,
				"title": _("Prescription"),
				"summary": rx.title or "",
				"doctor": rx.doctor,
			}
		)

	for appt in frappe.get_all(
		"Appointment",
		filters={"patient": patient},
		fields=[
			"name",
			"appointment_date",
			"queue_status",
			"doctor",
			"consultation_type",
		],
		order_by="appointment_date desc, creation desc",
		limit_page_length=100,
	):
		entries.append(
			{
				"doctype": "Appointment",
				"name": appt.name,
				"date": appt.appointment_date,
				"status": appt.queue_status,
				"title": _("Appointment"),
				"summary": appt.consultation_type or "",
				"doctor": appt.doctor,
			}
		)

	for inv in frappe.get_all(
		"Patient Investigation",
		filters={"patient": patient},
		fields=["name", "title", "category", "uploaded_on", "source", "attach"],
		order_by="uploaded_on desc, creation desc",
		limit_page_length=100,
	):
		entries.append(
			{
				"doctype": "Patient Investigation",
				"name": inv.name,
				"date": inv.uploaded_on,
				"status": inv.source,
				"title": _("Investigation"),
				"summary": f"{inv.category}: {inv.title or ''}".strip(": "),
				"doctor": "",
				"file_url": inv.attach,
			}
		)

	entries.sort(key=lambda e: (str(e.get("date") or ""), e.get("name") or ""), reverse=True)
	return entries
