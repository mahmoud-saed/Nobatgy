# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Clinical note / consultation helpers for the doctor workspace."""

from __future__ import annotations

import base64
import re

import frappe
from frappe import _
from frappe.utils.file_manager import save_file

from nobatgy import tenancy
from nobatgy.patient_services import family as family_svc

DOCTOR_STAFF_ROLES = frozenset({"System Manager", "Nobatgy Clinic Admin", "Nobatgy Doctor"})
CLINIC_STAFF_ROLES = frozenset(
	{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Receptionist", "Nobatgy Doctor"}
)


def _require_doctor_staff() -> None:
	if not set(frappe.get_roles()).intersection(DOCTOR_STAFF_ROLES):
		frappe.throw(_("Only doctor staff can access consultation context"), frappe.PermissionError)
	tenancy.require_clinic()


def _require_clinic_staff() -> None:
	if not set(frappe.get_roles()).intersection(CLINIC_STAFF_ROLES):
		frappe.throw(_("Only clinic staff can list investigations"), frappe.PermissionError)
	tenancy.require_clinic()


def _doctor_for_user() -> str | None:
	return tenancy.current_doctor()


def _require_appointment_access(appointment: str):
	"""Return Appointment doc if caller may access it (own doctor or admin)."""
	_require_doctor_staff()
	if not appointment:
		frappe.throw(_("Appointment not found"))

	doc = tenancy.get_tenant_doc("Appointment", appointment)
	roles = set(frappe.get_roles())
	is_admin = bool(roles.intersection({"System Manager", "Nobatgy Clinic Admin"}))
	doctor = _doctor_for_user()
	if not is_admin and doctor and doc.doctor != doctor:
		frappe.throw(_("You can only open consultations assigned to you"), frappe.PermissionError)
	if not is_admin and not doctor:
		frappe.throw(_("No Doctor profile linked to your user"), frappe.PermissionError)
	return doc


@frappe.whitelist()
def get_or_create_note_for_appointment(appointment: str) -> str:
	"""Return existing note for an appointment, or create a Draft one."""
	if not appointment:
		frappe.throw(_("Appointment is required"))
	appt = _require_appointment_access(appointment)

	existing = frappe.db.get_value(
		"Clinical Note", {"appointment": appointment, "clinic": appt.clinic}, "name"
	)
	if existing:
		return existing

	note = frappe.get_doc(
		{
			"doctype": "Clinical Note",
			"appointment": appt.name,
			"clinic": appt.clinic,
			"patient": appt.patient,
			"doctor": appt.doctor,
			"consultation_date": appt.appointment_date,
			"chief_complaint": appt.get("chief_complaint"),
			"note_status": "Draft",
		}
	)
	note.insert()
	return note.name


@frappe.whitelist()
def get_or_create_prescription_for_appointment(appointment: str) -> str:
	"""Return an existing prescription for the visit, or create a Draft one."""
	appt = _require_appointment_access(appointment)

	existing = frappe.db.get_value(
		"Prescription",
		{"appointment": appointment, "clinic": appt.clinic},
		"name",
		order_by="creation desc",
	)
	if existing:
		return existing

	rx = frappe.get_doc(
		{
			"doctype": "Prescription",
			"appointment": appt.name,
			"clinic": appt.clinic,
			"patient": appt.patient,
			"doctor": appt.doctor,
			"prescription_date": appt.appointment_date,
			"prescription_status": "Draft",
		}
	)
	rx.insert()
	return rx.name


@frappe.whitelist()
def get_consultation_context(appointment: str) -> dict:
	"""Compact pointers for the doctor consultation shell (no note/Rx bodies)."""
	appt = _require_appointment_access(appointment)

	patient = frappe.db.get_value(
		"Patient",
		appt.patient,
		[
			"name",
			"first_name",
			"middle_name",
			"last_name",
			"patient_name",
			"mobile",
			"email",
			"dob",
			"sex",
			"blood_group",
			"marital_status",
			"governorate",
			"preferred_language",
			"clinic",
			"status",
			"whatsapp_consent",
			"has_insurance",
			"insurance_provider",
			"insurance_policy_number",
			"insurance_member_id",
			"insurance_notes",
			"insurance_coverage_type",
			"insurance_coverage_percent",
			"insurance_coverage_amount",
			"medical_history_summary",
			"family_account",
		],
		as_dict=True,
	)
	if patient:
		patient["phones"] = frappe.get_all(
			"Patient Phone",
			filters={"parent": patient.name, "parenttype": "Patient"},
			fields=["phone", "phone_type", "is_primary"],
			order_by="idx asc",
		)

	note_name = frappe.db.get_value("Clinical Note", {"appointment": appt.name}, "name")
	clinical_note = None
	if note_name:
		clinical_note = frappe.db.get_value(
			"Clinical Note",
			note_name,
			["name", "note_status"],
			as_dict=True,
		)

	prescriptions = frappe.get_all(
		"Prescription",
		filters={"appointment": appt.name},
		fields=["name", "prescription_status", "creation"],
		order_by="creation desc",
		limit_page_length=20,
	)

	investigation_count = frappe.db.count(
		"Patient Investigation", {"patient": appt.patient, "clinic": appt.clinic}
	)

	family = []
	if appt.patient:
		family = [
			{"patient_name": m.get("patient_name"), "relationship": m.get("relationship"), "patient": m.get("patient")}
			for m in family_svc.list_family_members(appt.patient)
		]

	return {
		"appointment": {
			"name": appt.name,
			"patient": appt.patient,
			"patient_name": appt.patient_name,
			"patient_mobile": appt.patient_mobile,
			"doctor": appt.doctor,
			"clinic": appt.clinic,
			"appointment_date": str(appt.appointment_date) if appt.appointment_date else None,
			"appointment_time": str(appt.appointment_time) if appt.appointment_time else None,
			"consultation_type": appt.consultation_type,
			"consultation_type_name": appt.consultation_type_name,
			"consultation_price": appt.consultation_price,
			"queue_status": appt.queue_status,
			"queue_number": appt.queue_number,
			"payment_status": appt.payment_status,
			"is_walk_in": appt.is_walk_in,
			"notes": appt.notes,
		},
		"intake": _intake(appt),
		"patient": patient,
		"clinical_note": clinical_note,
		"prescriptions": prescriptions,
		"investigation_count": investigation_count,
		"family": family,
	}


@frappe.whitelist()
def list_patient_investigations(
	patient: str,
	category: str | None = None,
	limit: int = 50,
) -> list[dict]:
	"""Staff-facing investigation list for a patient (no review fields)."""
	_require_clinic_staff()
	if not patient:
		frappe.throw(_("Patient not found"))
	clinic = tenancy.require_clinic()
	tenancy.assert_same_clinic("Patient", patient, clinic)

	limit = max(1, min(int(limit or 50), 100))
	filters: dict = {"patient": patient, "clinic": clinic}
	if category:
		filters["category"] = category

	rows = frappe.get_all(
		"Patient Investigation",
		filters=filters,
		fields=["name", "title", "category", "source", "uploaded_on", "attach", "notes"],
		order_by="uploaded_on desc, creation desc",
		limit_page_length=limit,
	)
	for row in rows:
		row["file_url"] = row.get("attach")
	return rows


@frappe.whitelist()
def get_visit_completion_status(appointment: str) -> dict:
	"""Draft notes/Rx for Finish Visit warning — does not approve or block finish."""
	appt = _require_appointment_access(appointment)

	draft_notes = frappe.get_all(
		"Clinical Note",
		filters={"appointment": appt.name, "note_status": "Draft"},
		pluck="name",
	)
	draft_prescriptions = frappe.get_all(
		"Prescription",
		filters={"appointment": appt.name, "prescription_status": "Draft"},
		pluck="name",
	)

	return {
		"appointment": appt.name,
		"queue_status": appt.queue_status,
		"draft_notes": draft_notes,
		"draft_prescriptions": draft_prescriptions,
		"has_drafts": bool(draft_notes or draft_prescriptions),
	}


@frappe.whitelist()
def save_handwriting(clinical_note: str, image_data: str) -> str:
	"""Save a canvas PNG (data URL) onto Clinical Note.handwriting_image."""
	if not clinical_note or not image_data:
		frappe.throw(_("Clinical Note and image are required"))
	_require_doctor_staff()
	note = tenancy.get_tenant_doc("Clinical Note", clinical_note)
	if note.note_status == "Approved":
		frappe.throw(_("Approved notes cannot be changed"))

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


def _intake(appt) -> dict:
	from nobatgy.api.appointment import intake_payload

	return intake_payload(appt)


PRINT_CLINIC_FIELDS = [
	"clinic_name",
	"clinic_name_ar",
	"specialty",
	"logo",
	"stamp",
	"phone",
	"whatsapp_number",
	"address",
	"city",
	"governorate",
	"working_days",
	"opening_time",
	"closing_time",
	"print_header",
	"print_footer",
	"brand_color",
]


def _print_context(clinic: str, doctor: str | None, patient: str | None) -> dict:
	"""Letterhead data shared by every printed document (روشتة, تقرير طبي)."""
	clinic_row = frappe.db.get_value("Clinic", clinic, PRINT_CLINIC_FIELDS, as_dict=True)
	for key in ("opening_time", "closing_time"):
		if clinic_row.get(key) is not None:
			clinic_row[key] = str(clinic_row[key])
	doctor_row = (
		frappe.db.get_value(
			"Doctor",
			doctor,
			["doctor_name", "doctor_name_ar", "title_prefix", "specialty", "qualifications", "signature", "mobile"],
			as_dict=True,
		)
		if doctor
		else None
	)
	patient_row = (
		frappe.db.get_value("Patient", patient, ["patient_name", "dob", "sex", "name"], as_dict=True) if patient else None
	) or {}
	if patient_row.get("dob"):
		patient_row["dob"] = str(patient_row["dob"])
	return {"clinic": clinic_row, "doctor": doctor_row, "patient": patient_row}


@frappe.whitelist()
def get_prescription_print(prescription: str) -> dict:
	"""Everything the printed روشتة needs: clinic, doctor, patient, medicines, requested tests."""
	clinic = tenancy.require_clinic()
	rx = tenancy.get_tenant_doc("Prescription", prescription, clinic)

	note = None
	if rx.clinical_note or rx.appointment:
		note_name = rx.clinical_note or frappe.db.get_value("Clinical Note", {"appointment": rx.appointment}, "name")
		if note_name:
			note = frappe.db.get_value("Clinical Note", note_name, ["diagnosis", "follow_up_date"], as_dict=True)
			if note and note.get("follow_up_date"):
				note["follow_up_date"] = str(note["follow_up_date"])

	return {
		**_print_context(clinic, rx.doctor, rx.patient),
		"name": rx.name,
		"status": rx.prescription_status,
		"date": str(rx.prescription_date) if rx.prescription_date else None,
		"notes": rx.notes,
		"diagnosis": note.get("diagnosis") if note else None,
		"follow_up_date": note.get("follow_up_date") if note else None,
		"items": [
			{
				"medicine_name": i.medicine_name,
				"route": i.route,
				"dose": i.dose,
				"frequency": i.frequency,
				"duration": i.duration,
				"timing": i.timing,
				"instructions": i.instructions,
			}
			for i in rx.items or []
		],
		"investigations": [
			{"investigation_type": i.investigation_type, "test_name": i.test_name, "urgent": i.urgent, "notes": i.notes}
			for i in rx.investigations or []
		],
	}


@frappe.whitelist()
def get_note_print(clinical_note: str) -> dict:
	"""Data for the handwritten medical report (تقرير طبي) of one visit."""
	clinic = tenancy.require_clinic()
	note = tenancy.get_tenant_doc("Clinical Note", clinical_note, clinic)
	intake = {}
	if note.appointment:
		intake = (
			frappe.db.get_value(
				"Appointment",
				note.appointment,
				["chief_complaint", "bp_systolic", "bp_diastolic", "pulse", "temperature", "spo2", "blood_sugar", "weight"],
				as_dict=True,
			)
			or {}
		)
	return {
		**_print_context(clinic, note.doctor, note.patient),
		"name": note.name,
		"status": note.note_status,
		"date": str(note.consultation_date) if note.consultation_date else None,
		"chief_complaint": intake.get("chief_complaint") or note.chief_complaint,
		"vitals": {k: intake.get(k) for k in ("bp_systolic", "bp_diastolic", "pulse", "temperature", "spo2", "blood_sugar", "weight")},
		"examination": note.examination,
		"diagnosis": note.diagnosis,
		"medical_opinion": frappe.utils.strip_html(note.medical_opinion or "").strip() or None,
		"treatment_plan": note.treatment_plan,
		"follow_up_date": str(note.follow_up_date) if note.follow_up_date else None,
	}
