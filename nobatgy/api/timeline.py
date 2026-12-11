# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient timeline aggregation (FR-13): visits, clinical notes, prescriptions, investigations."""

from __future__ import annotations

from collections import defaultdict

import frappe
from frappe import _

from nobatgy import tenancy

LIMIT = 200


def _doctor_names(clinic: str) -> dict[str, str]:
	return {
		d.name: d.doctor_name
		for d in frappe.get_all("Doctor", filters={"clinic": clinic}, fields=["name", "doctor_name"])
	}


@frappe.whitelist()
def get_patient_timeline(patient: str) -> list[dict]:
	if not patient:
		frappe.throw(_("Patient is required"))
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Receptionist", "Nobatgy Doctor"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	clinic = tenancy.require_clinic()
	tenancy.assert_same_clinic("Patient", patient, clinic)

	# Reception sees visits and files; clinical content is for doctors / admins.
	clinical = bool(roles.intersection({"System Manager", "Nobatgy Clinic Admin", "Nobatgy Doctor"}))
	doctors = _doctor_names(clinic)
	entries: list[dict] = []
	base = {"patient": patient, "clinic": clinic}

	for appt in frappe.get_all(
		"Appointment",
		filters=base,
		fields=[
			"name",
			"appointment_date",
			"appointment_time",
			"queue_status",
			"doctor",
			"consultation_type",
			"consultation_type_name",
			"consultation_price",
			"amount_due",
			"amount_paid",
			"insurance_covered",
			"payment_status",
			"payment_method",
			"insurance_provider",
			"is_walk_in",
			"notes",
		],
		order_by="appointment_date desc, creation desc",
		limit_page_length=LIMIT,
	):
		entries.append(
			{
				"kind": "visit",
				"doctype": "Appointment",
				"name": appt.name,
				"date": str(appt.appointment_date) if appt.appointment_date else None,
				"time": str(appt.appointment_time) if appt.appointment_time else None,
				"status": appt.queue_status,
				"title": appt.consultation_type_name or appt.consultation_type or _("Visit"),
				"summary": appt.notes or "",
				"doctor": appt.doctor,
				"doctor_name": doctors.get(appt.doctor, appt.doctor),
				"details": {
					"price": appt.consultation_price,
					"amount_due": appt.amount_due,
					"amount_paid": appt.amount_paid,
					"insurance_covered": appt.insurance_covered,
					"payment_status": appt.payment_status,
					"payment_method": appt.payment_method,
					"insurance": appt.insurance_provider,
					"walk_in": appt.is_walk_in,
				},
			}
		)

	if clinical:
		for note in frappe.get_all(
			"Clinical Note",
			filters=base,
			fields=[
				"name",
				"appointment",
				"consultation_date",
				"note_status",
				"chief_complaint",
				"examination",
				"diagnosis",
				"treatment_plan",
				"follow_up_date",
				"doctor",
				"modified",
			],
			order_by="consultation_date desc, modified desc",
			limit_page_length=LIMIT,
		):
			entries.append(
				{
					"kind": "note",
					"doctype": "Clinical Note",
					"name": note.name,
					"appointment": note.appointment,
					"date": str(note.consultation_date) if note.consultation_date else str(note.modified)[:10],
					"status": note.note_status,
					"title": note.diagnosis or note.chief_complaint or _("Clinical Note"),
					"summary": note.chief_complaint or "",
					"doctor": note.doctor,
					"doctor_name": doctors.get(note.doctor, note.doctor),
					"details": {
						"chief_complaint": note.chief_complaint,
						"examination": note.examination,
						"diagnosis": note.diagnosis,
						"treatment_plan": note.treatment_plan,
						"follow_up_date": str(note.follow_up_date) if note.follow_up_date else None,
					},
				}
			)

		rx_rows = frappe.get_all(
			"Prescription",
			filters=base,
			fields=["name", "appointment", "prescription_date", "prescription_status", "doctor", "title", "modified"],
			order_by="prescription_date desc, modified desc",
			limit_page_length=LIMIT,
		)
		items: dict[str, list[dict]] = defaultdict(list)
		if rx_rows:
			for it in frappe.get_all(
				"Prescription Item",
				filters={"parenttype": "Prescription", "parent": ["in", [r.name for r in rx_rows]]},
				fields=["parent", "medicine_name", "dose", "frequency", "duration", "route", "timing"],
				order_by="idx asc",
				limit_page_length=0,
			):
				items[it.parent].append(it)
		for rx in rx_rows:
			meds = items.get(rx.name, [])
			entries.append(
				{
					"kind": "prescription",
					"doctype": "Prescription",
					"name": rx.name,
					"appointment": rx.appointment,
					"date": str(rx.prescription_date) if rx.prescription_date else str(rx.modified)[:10],
					"status": rx.prescription_status,
					"title": ", ".join(m.medicine_name for m in meds[:3] if m.medicine_name) or _("Prescription"),
					"summary": "",
					"doctor": rx.doctor,
					"doctor_name": doctors.get(rx.doctor, rx.doctor),
					"details": {"items": meds},
				}
			)

	for inv in frappe.get_all(
		"Patient Investigation",
		filters=base,
		fields=["name", "title", "category", "uploaded_on", "source", "attach", "notes"],
		order_by="uploaded_on desc, creation desc",
		limit_page_length=LIMIT,
	):
		entries.append(
			{
				"kind": "investigation",
				"doctype": "Patient Investigation",
				"name": inv.name,
				"date": str(inv.uploaded_on)[:10] if inv.uploaded_on else None,
				"status": inv.source,
				"title": inv.title or inv.category or _("Investigation"),
				"summary": inv.notes or "",
				"doctor": "",
				"doctor_name": "",
				"file_url": inv.attach,
				"details": {"category": inv.category, "source": inv.source},
			}
		)

	entries.sort(key=lambda e: (str(e.get("date") or ""), str(e.get("time") or ""), e.get("name") or ""), reverse=True)
	return entries
