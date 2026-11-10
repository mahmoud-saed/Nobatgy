#!/usr/bin/env python3
"""Generate Phase 2 + Phase 3 DocTypes (no voice/AI)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "nobatgy"
DT = ROOT / "nobatgy" / "doctype"
PAGE = ROOT / "nobatgy" / "page"
PF = ROOT / "nobatgy" / "print_format"


def dump(path: Path, data: dict) -> None:
	path.parent.mkdir(parents=True, exist_ok=True)
	path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def write(path: Path, text: str) -> None:
	path.parent.mkdir(parents=True, exist_ok=True)
	path.write_text(text.lstrip("\n"), encoding="utf-8")


def perms(*roles: str, read_only: list[str] | None = None) -> list[dict]:
	out = [
		{
			"role": "System Manager",
			"create": 1,
			"read": 1,
			"write": 1,
			"delete": 1,
			"export": 1,
			"print": 1,
			"email": 1,
			"report": 1,
			"share": 1,
		}
	]
	for role in roles:
		out.append(
			{
				"role": role,
				"create": 1,
				"read": 1,
				"write": 1,
				"delete": 0,
				"export": 1,
				"print": 1,
				"email": 1,
				"report": 1,
				"share": 0,
			}
		)
	for role in read_only or []:
		out.append(
			{
				"role": role,
				"create": 0,
				"read": 1,
				"write": 0,
				"delete": 0,
				"export": 0,
				"print": 1,
				"email": 0,
				"report": 0,
				"share": 0,
			}
		)
	return out


def doctype(
	name: str,
	*,
	fields: list[dict],
	field_order: list[str],
	autoname: str | None = None,
	naming_rule: str | None = None,
	istable: int = 0,
	title_field: str | None = None,
	search_fields: str | None = None,
	permissions: list[dict] | None = None,
	is_submittable: int = 0,
) -> dict:
	meta = {
		"actions": [],
		"creation": "2026-10-17 21:00:00.000000",
		"doctype": "DocType",
		"engine": "InnoDB",
		"field_order": field_order,
		"fields": fields,
		"idx": 0,
		"links": [],
		"modified": "2026-10-17 21:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": name,
		"owner": "Administrator",
		"permissions": permissions or [],
		"row_format": "Dynamic",
		"sort_field": "modified",
		"sort_order": "DESC",
		"states": [],
		"track_changes": 1,
	}
	if autoname:
		meta["autoname"] = autoname
	if naming_rule:
		meta["naming_rule"] = naming_rule
	if title_field:
		meta["title_field"] = title_field
	if search_fields:
		meta["search_fields"] = search_fields
	if istable:
		meta["istable"] = 1
		meta["editable_grid"] = 1
		meta["permissions"] = []
	if is_submittable:
		meta["is_submittable"] = 1
	return meta


# --- Medical Template ---
dump(
	DT / "medical_template" / "medical_template.json",
	doctype(
		"Medical Template",
		autoname="naming_series:",
		naming_rule='By "Naming Series" field',
		title_field="template_name",
		search_fields="template_name,template_type",
		permissions=perms("Nobatgy Clinic Admin", "Nobatgy Doctor"),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "TPL-.####", "default": "TPL-.####", "reqd": 1},
			{"fieldname": "template_name", "fieldtype": "Data", "label": "Template Name", "reqd": 1, "in_list_view": 1},
			{
				"fieldname": "template_type",
				"fieldtype": "Select",
				"label": "Type",
				"options": "Quick Phrase\nConsultation\nExamination\nTreatment",
				"default": "Quick Phrase",
				"reqd": 1,
				"in_list_view": 1,
				"in_standard_filter": 1,
			},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{
				"fieldname": "target_field",
				"fieldtype": "Select",
				"label": "Insert Into Field",
				"options": "chief_complaint\nexamination\ndiagnosis\nmedical_opinion\ntreatment_plan\nadditional_notes",
				"default": "medical_opinion",
				"reqd": 1,
				"in_list_view": 1,
			},
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor (optional)", "options": "Doctor", "description": "Leave empty for clinic-wide templates"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic"},
			{"fieldname": "is_active", "fieldtype": "Check", "label": "Active", "default": "1"},
			{"fieldname": "section_content", "fieldtype": "Section Break", "label": "Content"},
			{"fieldname": "content", "fieldtype": "Text", "label": "Content", "reqd": 1},
		],
		field_order=[
			"naming_series",
			"template_name",
			"template_type",
			"column_break_1",
			"target_field",
			"doctor",
			"clinic",
			"is_active",
			"section_content",
			"content",
		],
	),
)
write(
	DT / "medical_template" / "medical_template.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class MedicalTemplate(Document):
	pass
''',
)
write(DT / "medical_template" / "medical_template.js", "frappe.ui.form.on('Medical Template', { refresh(frm) {} });\n")


# --- Medicine ---
dump(
	DT / "medicine" / "medicine.json",
	doctype(
		"Medicine",
		autoname="hash",
		naming_rule="Random",
		title_field="brand_name",
		search_fields="brand_name,brand_name_ar,generic_name,alternative_names,manufacturer",
		permissions=perms(
			"Nobatgy Clinic Admin",
			"Nobatgy Doctor",
			read_only=["Nobatgy Receptionist"],
		),
		fields=[
			{"fieldname": "brand_name", "fieldtype": "Data", "label": "Brand Name", "reqd": 1, "in_list_view": 1, "in_global_search": 1},
			{"fieldname": "brand_name_ar", "fieldtype": "Data", "label": "Brand Name (Arabic)", "in_list_view": 1},
			{"fieldname": "generic_name", "fieldtype": "Data", "label": "Generic Name", "in_list_view": 1, "in_global_search": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "strength", "fieldtype": "Data", "label": "Strength"},
			{"fieldname": "dosage_form", "fieldtype": "Data", "label": "Dosage Form", "in_standard_filter": 1},
			{"fieldname": "manufacturer", "fieldtype": "Data", "label": "Manufacturer", "in_standard_filter": 1},
			{"fieldname": "category", "fieldtype": "Data", "label": "Category", "in_standard_filter": 1},
			{"fieldname": "section_extra", "fieldtype": "Section Break", "label": "Search & Source"},
			{"fieldname": "alternative_names", "fieldtype": "Small Text", "label": "Alternative Names"},
			{"fieldname": "specialty_tags", "fieldtype": "Small Text", "label": "Specialty Tags"},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{
				"fieldname": "data_source",
				"fieldtype": "Select",
				"label": "Data Source",
				"options": "egyptian-drug-database\neg-drugs\nmanual",
				"default": "manual",
				"in_standard_filter": 1,
				"reqd": 1,
			},
			{"fieldname": "source_record_id", "fieldtype": "Data", "label": "Source Record ID"},
			{"fieldname": "normalized_key", "fieldtype": "Data", "label": "Normalized Key", "read_only": 1},
			{"fieldname": "duplicate_review", "fieldtype": "Check", "label": "Flagged for Duplicate Review", "default": "0"},
			{"fieldname": "last_imported_on", "fieldtype": "Datetime", "label": "Last Imported On", "read_only": 1},
			{"fieldname": "is_active", "fieldtype": "Check", "label": "Active", "default": "1"},
		],
		field_order=[
			"brand_name",
			"brand_name_ar",
			"generic_name",
			"column_break_1",
			"strength",
			"dosage_form",
			"manufacturer",
			"category",
			"section_extra",
			"alternative_names",
			"specialty_tags",
			"column_break_2",
			"data_source",
			"source_record_id",
			"normalized_key",
			"duplicate_review",
			"last_imported_on",
			"is_active",
		],
	),
)
write(
	DT / "medicine" / "medicine.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document

from nobatgy.nobatgy.medicine.normalize import build_normalized_key


class Medicine(Document):
	def validate(self):
		self.normalized_key = build_normalized_key(
			self.brand_name, self.strength, self.dosage_form, self.manufacturer
		)
''',
)
write(DT / "medicine" / "medicine.js", "frappe.ui.form.on('Medicine', { refresh(frm) {} });\n")


# --- Doctor Favorite Medicine ---
dump(
	DT / "doctor_favorite_medicine" / "doctor_favorite_medicine.json",
	doctype(
		"Doctor Favorite Medicine",
		autoname="hash",
		naming_rule="Random",
		title_field="medicine_name",
		permissions=perms("Nobatgy Clinic Admin", "Nobatgy Doctor"),
		fields=[
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor", "options": "Doctor", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1},
			{"fieldname": "medicine", "fieldtype": "Link", "label": "Medicine", "options": "Medicine", "reqd": 1, "in_list_view": 1},
			{"fieldname": "medicine_name", "fieldtype": "Data", "label": "Medicine Name", "fetch_from": "medicine.brand_name", "read_only": 1, "in_list_view": 1},
		],
		field_order=["doctor", "medicine", "medicine_name"],
	),
)
write(
	DT / "doctor_favorite_medicine" / "doctor_favorite_medicine.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class DoctorFavoriteMedicine(Document):
	def validate(self):
		exists = frappe.db.exists(
			"Doctor Favorite Medicine",
			{"doctor": self.doctor, "medicine": self.medicine, "name": ["!=", self.name or ""]},
		)
		if exists:
			frappe.throw(frappe._("Medicine already in favorites for this doctor"))
''',
)
write(
	DT / "doctor_favorite_medicine" / "doctor_favorite_medicine.js",
	"frappe.ui.form.on('Doctor Favorite Medicine', { refresh(frm) {} });\n",
)


# --- Prescription child / parent ---
dump(
	DT / "prescription_item" / "prescription_item.json",
	doctype(
		"Prescription Item",
		istable=1,
		fields=[
			{"fieldname": "medicine", "fieldtype": "Link", "label": "Medicine", "options": "Medicine", "in_list_view": 1},
			{"fieldname": "medicine_name", "fieldtype": "Data", "label": "Medicine Name", "reqd": 1, "in_list_view": 1},
			{"fieldname": "dose", "fieldtype": "Data", "label": "Dose", "in_list_view": 1},
			{"fieldname": "frequency", "fieldtype": "Data", "label": "Frequency", "in_list_view": 1},
			{"fieldname": "duration", "fieldtype": "Data", "label": "Duration", "in_list_view": 1},
			{"fieldname": "timing", "fieldtype": "Data", "label": "Timing"},
			{"fieldname": "instructions", "fieldtype": "Small Text", "label": "Patient Instructions"},
		],
		field_order=["medicine", "medicine_name", "dose", "frequency", "duration", "timing", "instructions"],
	),
)
write(
	DT / "prescription_item" / "prescription_item.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class PrescriptionItem(Document):
	pass
''',
)

dump(
	DT / "prescription" / "prescription.json",
	doctype(
		"Prescription",
		autoname="naming_series:",
		naming_rule='By "Naming Series" field',
		title_field="title",
		search_fields="patient_name,doctor,prescription_status",
		permissions=perms("Nobatgy Clinic Admin", "Nobatgy Doctor", read_only=["Nobatgy Receptionist"]),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "RX-.YYYY.-.#####", "default": "RX-.YYYY.-.#####", "reqd": 1},
			{"fieldname": "title", "fieldtype": "Data", "label": "Title", "read_only": 1},
			{
				"fieldname": "prescription_status",
				"fieldtype": "Select",
				"label": "Status",
				"options": "Draft\nApproved",
				"default": "Draft",
				"reqd": 1,
				"in_list_view": 1,
				"in_standard_filter": 1,
			},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic", "reqd": 1},
			{"fieldname": "appointment", "fieldtype": "Link", "label": "Appointment", "options": "Appointment"},
			{"fieldname": "clinical_note", "fieldtype": "Link", "label": "Clinical Note", "options": "Clinical Note"},
			{"fieldname": "section_people", "fieldtype": "Section Break", "label": "Patient & Doctor"},
			{"fieldname": "patient", "fieldtype": "Link", "label": "Patient", "options": "Patient", "reqd": 1, "in_list_view": 1},
			{"fieldname": "patient_name", "fieldtype": "Data", "label": "Patient Name", "fetch_from": "patient.patient_name", "read_only": 1, "in_list_view": 1},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor", "options": "Doctor", "reqd": 1, "in_list_view": 1},
			{"fieldname": "prescription_date", "fieldtype": "Date", "label": "Date", "default": "Today", "reqd": 1},
			{"fieldname": "section_items", "fieldtype": "Section Break", "label": "Medicines"},
			{"fieldname": "items", "fieldtype": "Table", "label": "Items", "options": "Prescription Item", "reqd": 1},
			{"fieldname": "section_meta", "fieldtype": "Section Break", "label": "Approval"},
			{"fieldname": "notes", "fieldtype": "Small Text", "label": "Notes"},
			{"fieldname": "approved_on", "fieldtype": "Datetime", "label": "Approved On", "read_only": 1},
			{"fieldname": "approved_by", "fieldtype": "Link", "label": "Approved By", "options": "User", "read_only": 1},
		],
		field_order=[
			"naming_series",
			"title",
			"prescription_status",
			"column_break_1",
			"clinic",
			"appointment",
			"clinical_note",
			"section_people",
			"patient",
			"patient_name",
			"column_break_2",
			"doctor",
			"prescription_date",
			"section_items",
			"items",
			"section_meta",
			"notes",
			"approved_on",
			"approved_by",
		],
	),
)
write(
	DT / "prescription" / "prescription.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


class Prescription(Document):
	def validate(self):
		self.title = f"{self.patient_name or self.patient} — {self.prescription_date}"
		if not self.items:
			frappe.throw(frappe._("Add at least one medicine"))
		for row in self.items:
			if row.medicine and not row.medicine_name:
				row.medicine_name = frappe.db.get_value("Medicine", row.medicine, "brand_name")
		if self.prescription_status == "Approved":
			self.approved_on = self.approved_on or now_datetime()
			self.approved_by = self.approved_by or frappe.session.user
		else:
			self.approved_on = None
			self.approved_by = None
''',
)


# --- Prescription Template ---
dump(
	DT / "prescription_template_item" / "prescription_template_item.json",
	doctype(
		"Prescription Template Item",
		istable=1,
		fields=[
			{"fieldname": "medicine", "fieldtype": "Link", "label": "Medicine", "options": "Medicine", "in_list_view": 1},
			{"fieldname": "medicine_name", "fieldtype": "Data", "label": "Medicine Name", "reqd": 1, "in_list_view": 1},
			{"fieldname": "dose", "fieldtype": "Data", "label": "Dose", "in_list_view": 1},
			{"fieldname": "frequency", "fieldtype": "Data", "label": "Frequency", "in_list_view": 1},
			{"fieldname": "duration", "fieldtype": "Data", "label": "Duration", "in_list_view": 1},
			{"fieldname": "timing", "fieldtype": "Data", "label": "Timing"},
			{"fieldname": "instructions", "fieldtype": "Small Text", "label": "Patient Instructions"},
		],
		field_order=["medicine", "medicine_name", "dose", "frequency", "duration", "timing", "instructions"],
	),
)
write(
	DT / "prescription_template_item" / "prescription_template_item.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class PrescriptionTemplateItem(Document):
	pass
''',
)

dump(
	DT / "prescription_template" / "prescription_template.json",
	doctype(
		"Prescription Template",
		autoname="naming_series:",
		naming_rule='By "Naming Series" field',
		title_field="template_name",
		permissions=perms("Nobatgy Clinic Admin", "Nobatgy Doctor"),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "RXT-.####", "default": "RXT-.####", "reqd": 1},
			{"fieldname": "template_name", "fieldtype": "Data", "label": "Template Name", "reqd": 1, "in_list_view": 1},
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor", "options": "Doctor", "in_standard_filter": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic"},
			{"fieldname": "is_active", "fieldtype": "Check", "label": "Active", "default": "1"},
			{"fieldname": "section_items", "fieldtype": "Section Break", "label": "Medicines"},
			{"fieldname": "items", "fieldtype": "Table", "label": "Items", "options": "Prescription Template Item", "reqd": 1},
		],
		field_order=[
			"naming_series",
			"template_name",
			"doctor",
			"column_break_1",
			"clinic",
			"is_active",
			"section_items",
			"items",
		],
	),
)
write(
	DT / "prescription_template" / "prescription_template.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class PrescriptionTemplate(Document):
	pass
''',
)
write(
	DT / "prescription_template" / "prescription_template.js",
	"frappe.ui.form.on('Prescription Template', { refresh(frm) {} });\n",
)


# --- Medicine Import Run ---
dump(
	DT / "medicine_import_run" / "medicine_import_run.json",
	doctype(
		"Medicine Import Run",
		autoname="naming_series:",
		naming_rule='By "Naming Series" field',
		title_field="title",
		permissions=perms("Nobatgy Clinic Admin"),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "IMP-.YYYY.-.#####", "default": "IMP-.YYYY.-.#####", "reqd": 1},
			{"fieldname": "title", "fieldtype": "Data", "label": "Title", "read_only": 1},
			{
				"fieldname": "source",
				"fieldtype": "Select",
				"label": "Source",
				"options": "egyptian-drug-database\neg-drugs\nboth",
				"default": "both",
				"reqd": 1,
				"in_list_view": 1,
			},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{
				"fieldname": "status",
				"fieldtype": "Select",
				"label": "Status",
				"options": "Draft\nQueued\nRunning\nCompleted\nFailed",
				"default": "Draft",
				"read_only": 1,
				"in_list_view": 1,
			},
			{"fieldname": "section_stats", "fieldtype": "Section Break", "label": "Results"},
			{"fieldname": "created_count", "fieldtype": "Int", "label": "Created", "read_only": 1, "default": "0"},
			{"fieldname": "updated_count", "fieldtype": "Int", "label": "Updated", "read_only": 1, "default": "0"},
			{"fieldname": "skipped_count", "fieldtype": "Int", "label": "Skipped / Invalid", "read_only": 1, "default": "0"},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "flagged_duplicates", "fieldtype": "Int", "label": "Flagged Duplicates", "read_only": 1, "default": "0"},
			{"fieldname": "started_on", "fieldtype": "Datetime", "label": "Started On", "read_only": 1},
			{"fieldname": "completed_on", "fieldtype": "Datetime", "label": "Completed On", "read_only": 1},
			{"fieldname": "section_log", "fieldtype": "Section Break", "label": "Log"},
			{"fieldname": "error_log", "fieldtype": "Long Text", "label": "Error / Notes", "read_only": 1},
		],
		field_order=[
			"naming_series",
			"title",
			"source",
			"column_break_1",
			"status",
			"section_stats",
			"created_count",
			"updated_count",
			"skipped_count",
			"column_break_2",
			"flagged_duplicates",
			"started_on",
			"completed_on",
			"section_log",
			"error_log",
		],
	),
)
write(
	DT / "medicine_import_run" / "medicine_import_run.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class MedicineImportRun(Document):
	def before_insert(self):
		self.title = f"Import {self.source}"
		self.status = self.status or "Draft"

	@frappe.whitelist()
	def start_import(self):
		if self.status in ("Queued", "Running"):
			frappe.throw(frappe._("Import already in progress"))
		self.db_set("status", "Queued")
		frappe.enqueue(
			"nobatgy.nobatgy.medicine.import_medicines.run_import",
			import_run=self.name,
			queue="long",
			timeout=3600,
		)
		return {"status": "Queued"}
''',
)

# --- Patient Timeline page ---
dump(
	PAGE / "patient_timeline" / "patient_timeline.json",
	{
		"content": None,
		"creation": "2026-10-17 21:00:00.000000",
		"docstatus": 0,
		"doctype": "Page",
		"modified": "2026-10-17 21:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": "patient_timeline",
		"owner": "Administrator",
		"page_name": "patient_timeline",
		"roles": [
			{"role": "Nobatgy Doctor"},
			{"role": "Nobatgy Clinic Admin"},
			{"role": "Nobatgy Receptionist"},
			{"role": "System Manager"},
		],
		"script": None,
		"standard": "Yes",
		"style": None,
		"system_page": 0,
		"title": "Patient Timeline",
	},
)

# --- Print formats ---
dump(
	PF / "medical_opinion" / "medical_opinion.json",
	{
		"creation": "2026-10-17 21:00:00.000000",
		"custom_format": 1,
		"disabled": 0,
		"doc_type": "Clinical Note",
		"docstatus": 0,
		"doctype": "Print Format",
		"font": "Default",
		"html": """
<div class="nobatgy-print">
  {% set clinic = frappe.get_doc('Clinic', doc.clinic) if doc.clinic else None %}
  {% set doctor = frappe.get_doc('Doctor', doc.doctor) if doc.doctor else None %}
  <div style="text-align:center; margin-bottom: 16px;">
    {% if clinic and clinic.logo %}<img src="{{ clinic.logo }}" style="max-height:64px;"><br>{% endif %}
    <h2 style="margin:4px 0;">{{ clinic.clinic_name if clinic else '' }}</h2>
    <div>{% if doc.note_status != 'Approved' %}<strong style="color:#c00;">DRAFT</strong>{% else %}Medical Opinion{% endif %}</div>
  </div>
  <table class="table table-bordered" style="width:100%;">
    <tr><td><b>Patient</b></td><td>{{ doc.patient_name }}</td><td><b>Date</b></td><td>{{ doc.consultation_date }}</td></tr>
    <tr><td><b>Doctor</b></td><td>{{ doctor.doctor_name if doctor else doc.doctor }}</td><td><b>Specialty</b></td><td>{{ doctor.specialty if doctor else '' }}</td></tr>
  </table>
  {% if doc.chief_complaint %}<p><b>Chief Complaint</b><br>{{ doc.chief_complaint }}</p>{% endif %}
  {% if doc.examination %}<p><b>Examination</b><br>{{ doc.examination }}</p>{% endif %}
  {% if doc.diagnosis %}<p><b>Diagnosis</b><br>{{ doc.diagnosis }}</p>{% endif %}
  {% if doc.medical_opinion %}<p><b>Medical Opinion</b><br>{{ doc.medical_opinion }}</p>{% endif %}
  {% if doc.treatment_plan %}<p><b>Treatment Plan</b><br>{{ doc.treatment_plan }}</p>{% endif %}
  {% if doc.handwriting_image %}<p><b>Handwritten Notes</b><br><img src="{{ doc.handwriting_image }}" style="max-width:100%;"></p>{% endif %}
  <div style="margin-top:48px; text-align:right;">
    <div style="display:inline-block; min-width:180px; border-top:1px solid #333; padding-top:6px;">
      Signature / Stamp
      {% if doctor and doctor.signature %}<br><img src="{{ doctor.signature }}" style="max-height:60px;">{% endif %}
    </div>
  </div>
</div>
""",
		"idx": 0,
		"modified": "2026-10-17 21:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": "Medical Opinion",
		"owner": "Administrator",
		"print_format_type": "Jinja",
		"standard": "Yes",
	},
)

dump(
	PF / "prescription_print" / "prescription_print.json",
	{
		"creation": "2026-10-17 21:00:00.000000",
		"custom_format": 1,
		"disabled": 0,
		"doc_type": "Prescription",
		"docstatus": 0,
		"doctype": "Print Format",
		"font": "Default",
		"html": """
<div class="nobatgy-print">
  {% set clinic = frappe.get_doc('Clinic', doc.clinic) if doc.clinic else None %}
  {% set doctor = frappe.get_doc('Doctor', doc.doctor) if doc.doctor else None %}
  <div style="text-align:center; margin-bottom: 16px;">
    {% if clinic and clinic.logo %}<img src="{{ clinic.logo }}" style="max-height:64px;"><br>{% endif %}
    <h2 style="margin:4px 0;">{{ clinic.clinic_name if clinic else '' }}</h2>
    <div>{% if doc.prescription_status != 'Approved' %}<strong style="color:#c00;">DRAFT Prescription</strong>{% else %}Prescription{% endif %}</div>
  </div>
  <table class="table table-bordered" style="width:100%;">
    <tr><td><b>Patient</b></td><td>{{ doc.patient_name }}</td><td><b>Date</b></td><td>{{ doc.prescription_date }}</td></tr>
    <tr><td><b>Doctor</b></td><td>{{ doctor.doctor_name if doctor else doc.doctor }}</td><td><b>Specialty</b></td><td>{{ doctor.specialty if doctor else '' }}</td></tr>
  </table>
  <p><b>Rx</b></p>
  <table class="table table-bordered" style="width:100%;">
    <thead><tr><th>Medicine</th><th>Dose</th><th>Frequency</th><th>Duration</th><th>Instructions</th></tr></thead>
    <tbody>
    {% for row in doc.items %}
      <tr>
        <td>{{ row.medicine_name }}</td>
        <td>{{ row.dose or '' }}</td>
        <td>{{ row.frequency or '' }}</td>
        <td>{{ row.duration or '' }}{% if row.timing %} ({{ row.timing }}){% endif %}</td>
        <td>{{ row.instructions or '' }}</td>
      </tr>
    {% endfor %}
    </tbody>
  </table>
  {% if doc.notes %}<p>{{ doc.notes }}</p>{% endif %}
  <div style="margin-top:48px; text-align:right;">
    <div style="display:inline-block; min-width:180px; border-top:1px solid #333; padding-top:6px;">
      Signature / Stamp
      {% if doctor and doctor.signature %}<br><img src="{{ doctor.signature }}" style="max-height:60px;">{% endif %}
    </div>
  </div>
</div>
""",
		"idx": 0,
		"modified": "2026-10-17 21:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": "Prescription Print",
		"owner": "Administrator",
		"print_format_type": "Jinja",
		"standard": "Yes",
	},
)

print("Phase 2/3 DocTypes, pages metadata, and print formats written.")
