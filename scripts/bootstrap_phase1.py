#!/usr/bin/env python3
"""One-shot writer for Nobatgy Phase 1 DocTypes, pages, and helpers."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "nobatgy"
DT = ROOT / "nobatgy" / "doctype"
PAGE = ROOT / "nobatgy" / "page"
WS = ROOT / "nobatgy" / "workspace"


def dump(path: Path, data: dict) -> None:
	path.parent.mkdir(parents=True, exist_ok=True)
	path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def write(path: Path, text: str) -> None:
	path.parent.mkdir(parents=True, exist_ok=True)
	path.write_text(text.lstrip("\n"), encoding="utf-8")


def base_perms(*roles_full: str, read_roles: list[str] | None = None) -> list[dict]:
	perms = [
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
	for role in roles_full:
		perms.append(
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
	for role in read_roles or []:
		perms.append(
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
	return perms


def doctype(
	name: str,
	*,
	fields: list[dict],
	field_order: list[str],
	autoname: str | None = None,
	naming_rule: str | None = None,
	is_submittable: int = 0,
	is_single: int = 0,
	istable: int = 0,
	title_field: str | None = None,
	search_fields: str | None = None,
	permissions: list[dict] | None = None,
	sort_field: str = "modified",
	track_changes: int = 1,
	quick_entry: int = 0,
	editable_grid: int = 0,
) -> dict:
	meta = {
		"actions": [],
		"creation": "2026-10-17 00:00:00.000000",
		"doctype": "DocType",
		"engine": "InnoDB",
		"field_order": field_order,
		"fields": fields,
		"idx": 0,
		"links": [],
		"modified": "2026-10-17 00:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": name,
		"owner": "Administrator",
		"permissions": permissions
		or base_perms("Nobatgy Clinic Admin", "Nobatgy Receptionist", read_roles=["Nobatgy Doctor"]),
		"row_format": "Dynamic",
		"sort_field": sort_field,
		"sort_order": "DESC",
		"states": [],
		"track_changes": track_changes,
	}
	if autoname:
		meta["autoname"] = autoname
	if naming_rule:
		meta["naming_rule"] = naming_rule
	if is_submittable:
		meta["is_submittable"] = 1
	if is_single:
		meta["issingle"] = 1
	if istable:
		meta["istable"] = 1
		meta["editable_grid"] = editable_grid or 1
		meta["permissions"] = []
	if title_field:
		meta["title_field"] = title_field
	if search_fields:
		meta["search_fields"] = search_fields
	if quick_entry:
		meta["quick_entry"] = 1
	return meta


# ---------------------------------------------------------------------------
# Clinic
# ---------------------------------------------------------------------------
dump(
	DT / "clinic" / "clinic.json",
	doctype(
		"Clinic",
		autoname="field:clinic_name",
		naming_rule="By fieldname",
		title_field="clinic_name",
		search_fields="clinic_name,phone",
		permissions=base_perms("Nobatgy Clinic Admin", read_roles=["Nobatgy Receptionist", "Nobatgy Doctor"]),
		fields=[
			{"fieldname": "clinic_name", "fieldtype": "Data", "label": "Clinic Name", "reqd": 1, "unique": 1, "in_list_view": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "is_active", "fieldtype": "Check", "label": "Is Active", "default": "1"},
			{"fieldname": "section_contact", "fieldtype": "Section Break", "label": "Contact"},
			{"fieldname": "phone", "fieldtype": "Data", "label": "Phone", "options": "Phone"},
			{"fieldname": "email", "fieldtype": "Data", "label": "Email", "options": "Email"},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "address", "fieldtype": "Small Text", "label": "Address"},
			{"fieldname": "section_branding", "fieldtype": "Section Break", "label": "Branding"},
			{"fieldname": "logo", "fieldtype": "Attach Image", "label": "Logo"},
			{"fieldname": "column_break_3", "fieldtype": "Column Break"},
			{"fieldname": "stamp", "fieldtype": "Attach Image", "label": "Stamp"},
		],
		field_order=[
			"clinic_name",
			"column_break_1",
			"is_active",
			"section_contact",
			"phone",
			"email",
			"column_break_2",
			"address",
			"section_branding",
			"logo",
			"column_break_3",
			"stamp",
		],
	),
)
write(
	DT / "clinic" / "clinic.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class Clinic(Document):
	pass
''',
)
write(DT / "clinic" / "clinic.js", "frappe.ui.form.on('Clinic', {\n\trefresh(frm) {}\n});\n")


# ---------------------------------------------------------------------------
# Clinic Settings (Single)
# ---------------------------------------------------------------------------
dump(
	DT / "clinic_settings" / "clinic_settings.json",
	doctype(
		"Clinic Settings",
		is_single=1,
		permissions=base_perms("Nobatgy Clinic Admin"),
		fields=[
			{"fieldname": "defaults_section", "fieldtype": "Section Break", "label": "Defaults"},
			{"fieldname": "default_clinic", "fieldtype": "Link", "label": "Default Clinic", "options": "Clinic"},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "currency", "fieldtype": "Data", "label": "Currency", "default": "EGP", "read_only": 1},
			{"fieldname": "queue_section", "fieldtype": "Section Break", "label": "Queue"},
			{
				"fieldname": "allow_multiple_inside",
				"fieldtype": "Check",
				"label": "Allow Multiple Patients Inside Same Doctor",
				"default": "0",
				"description": "When unchecked, only one appointment may be Inside per doctor.",
			},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{
				"fieldname": "reminder_hours_before",
				"fieldtype": "Int",
				"label": "WhatsApp Reminder Hours Before",
				"default": "24",
				"description": "Used in Phase 4 messaging.",
			},
			{"fieldname": "integrations_section", "fieldtype": "Section Break", "label": "Integrations (Phase 2+)"},
			{"fieldname": "speech_to_text_provider", "fieldtype": "Data", "label": "Speech-to-Text Provider"},
			{"fieldname": "llm_provider", "fieldtype": "Data", "label": "LLM Provider"},
			{"fieldname": "column_break_3", "fieldtype": "Column Break"},
			{"fieldname": "whatsapp_provider", "fieldtype": "Data", "label": "WhatsApp Provider"},
		],
		field_order=[
			"defaults_section",
			"default_clinic",
			"column_break_1",
			"currency",
			"queue_section",
			"allow_multiple_inside",
			"column_break_2",
			"reminder_hours_before",
			"integrations_section",
			"speech_to_text_provider",
			"llm_provider",
			"column_break_3",
			"whatsapp_provider",
		],
	),
)
write(
	DT / "clinic_settings" / "clinic_settings.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class ClinicSettings(Document):
	pass
''',
)
write(DT / "clinic_settings" / "clinic_settings.js", "frappe.ui.form.on('Clinic Settings', {\n\trefresh(frm) {}\n});\n")


# ---------------------------------------------------------------------------
# Doctor
# ---------------------------------------------------------------------------
dump(
	DT / "doctor" / "doctor.json",
	doctype(
		"Doctor",
		autoname="naming_series:",
		naming_rule="By \"Naming Series\" field",
		title_field="doctor_name",
		search_fields="doctor_name,specialty,mobile",
		permissions=base_perms(
			"Nobatgy Clinic Admin",
			read_roles=["Nobatgy Receptionist", "Nobatgy Doctor"],
		),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "DR-.####", "default": "DR-.####", "reqd": 1},
			{"fieldname": "doctor_name", "fieldtype": "Data", "label": "Doctor Name", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "specialty", "fieldtype": "Data", "label": "Specialty", "in_list_view": 1, "in_standard_filter": 1},
			{"fieldname": "status", "fieldtype": "Select", "label": "Status", "options": "Active\nInactive", "default": "Active", "in_list_view": 1},
			{"fieldname": "section_links", "fieldtype": "Section Break", "label": "Links"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic", "reqd": 1, "in_standard_filter": 1},
			{"fieldname": "user", "fieldtype": "Link", "label": "User", "options": "User", "description": "Desk login for this doctor"},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "mobile", "fieldtype": "Data", "label": "Mobile", "options": "Phone"},
			{"fieldname": "email", "fieldtype": "Data", "label": "Email", "options": "Email"},
			{"fieldname": "section_branding", "fieldtype": "Section Break", "label": "Signature"},
			{"fieldname": "signature", "fieldtype": "Attach Image", "label": "Signature Image"},
		],
		field_order=[
			"naming_series",
			"doctor_name",
			"column_break_1",
			"specialty",
			"status",
			"section_links",
			"clinic",
			"user",
			"column_break_2",
			"mobile",
			"email",
			"section_branding",
			"signature",
		],
	),
)
write(
	DT / "doctor" / "doctor.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class Doctor(Document):
	def validate(self):
		if self.user:
			existing = frappe.db.exists("Doctor", {"user": self.user, "name": ["!=", self.name or ""]})
			if existing:
				frappe.throw(frappe._("User {0} is already linked to Doctor {1}").format(self.user, existing))
''',
)
write(DT / "doctor" / "doctor.js", "frappe.ui.form.on('Doctor', {\n\trefresh(frm) {}\n});\n")


# ---------------------------------------------------------------------------
# Consultation Type
# ---------------------------------------------------------------------------
dump(
	DT / "consultation_type" / "consultation_type.json",
	doctype(
		"Consultation Type",
		autoname="field:type_name",
		naming_rule="By fieldname",
		title_field="type_name",
		search_fields="type_name",
		permissions=base_perms(
			"Nobatgy Clinic Admin",
			read_roles=["Nobatgy Receptionist", "Nobatgy Doctor"],
		),
		fields=[
			{"fieldname": "type_name", "fieldtype": "Data", "label": "Type Name", "reqd": 1, "unique": 1, "in_list_view": 1},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic", "in_standard_filter": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{
				"fieldname": "default_price",
				"fieldtype": "Currency",
				"label": "Default Price (EGP)",
				"reqd": 1,
				"in_list_view": 1,
				"options": "EGP",
			},
			{"fieldname": "duration_minutes", "fieldtype": "Int", "label": "Duration (Minutes)", "default": "15"},
			{"fieldname": "is_active", "fieldtype": "Check", "label": "Is Active", "default": "1"},
			{"fieldname": "description", "fieldtype": "Small Text", "label": "Description"},
		],
		field_order=[
			"type_name",
			"clinic",
			"column_break_1",
			"default_price",
			"duration_minutes",
			"is_active",
			"description",
		],
	),
)
write(
	DT / "consultation_type" / "consultation_type.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class ConsultationType(Document):
	pass
''',
)
write(
	DT / "consultation_type" / "consultation_type.js",
	"frappe.ui.form.on('Consultation Type', {\n\trefresh(frm) {}\n});\n",
)


# ---------------------------------------------------------------------------
# Patient
# ---------------------------------------------------------------------------
dump(
	DT / "patient" / "patient.json",
	doctype(
		"Patient",
		autoname="naming_series:",
		naming_rule="By \"Naming Series\" field",
		title_field="patient_name",
		search_fields="patient_name,mobile,mobile_normalized,national_id",
		permissions=base_perms(
			"Nobatgy Clinic Admin",
			"Nobatgy Receptionist",
			"Nobatgy Doctor",
			read_roles=["Nobatgy Patient"],
		),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "PAT-.####", "default": "PAT-.####", "reqd": 1},
			{"fieldname": "first_name", "fieldtype": "Data", "label": "First Name", "reqd": 1},
			{"fieldname": "middle_name", "fieldtype": "Data", "label": "Middle Name"},
			{"fieldname": "last_name", "fieldtype": "Data", "label": "Last Name"},
			{"fieldname": "patient_name", "fieldtype": "Data", "label": "Full Name", "read_only": 1, "in_list_view": 1, "in_global_search": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "sex", "fieldtype": "Select", "label": "Sex", "options": "\nMale\nFemale\nOther"},
			{"fieldname": "dob", "fieldtype": "Date", "label": "Date of Birth"},
			{"fieldname": "national_id", "fieldtype": "Data", "label": "National ID", "in_standard_filter": 1},
			{"fieldname": "status", "fieldtype": "Select", "label": "Status", "options": "Active\nInactive", "default": "Active", "in_list_view": 1},
			{"fieldname": "section_contact", "fieldtype": "Section Break", "label": "Contact"},
			{"fieldname": "mobile", "fieldtype": "Data", "label": "Mobile", "options": "Phone", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1},
			{
				"fieldname": "mobile_normalized",
				"fieldtype": "Data",
				"label": "Mobile (Normalized)",
				"read_only": 1,
				"in_standard_filter": 1,
			},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "email", "fieldtype": "Data", "label": "Email", "options": "Email"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Primary Clinic", "options": "Clinic", "in_standard_filter": 1},
			{"fieldname": "section_family", "fieldtype": "Section Break", "label": "Family"},
			{"fieldname": "family_account", "fieldtype": "Link", "label": "Family Account", "options": "Family Account"},
			{"fieldname": "column_break_3", "fieldtype": "Column Break"},
			{
				"fieldname": "whatsapp_consent",
				"fieldtype": "Check",
				"label": "WhatsApp Consent",
				"default": "1",
				"description": "Patient consents to WhatsApp clinic messages.",
			},
			{"fieldname": "section_notes", "fieldtype": "Section Break", "label": "Notes"},
			{"fieldname": "medical_history_summary", "fieldtype": "Text", "label": "Medical History Summary"},
		],
		field_order=[
			"naming_series",
			"first_name",
			"middle_name",
			"last_name",
			"patient_name",
			"column_break_1",
			"sex",
			"dob",
			"national_id",
			"status",
			"section_contact",
			"mobile",
			"mobile_normalized",
			"column_break_2",
			"email",
			"clinic",
			"section_family",
			"family_account",
			"column_break_3",
			"whatsapp_consent",
			"section_notes",
			"medical_history_summary",
		],
	),
)
write(
	DT / "patient" / "patient.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document

from nobatgy.utils.phone import normalize_egyptian_mobile


class Patient(Document):
	def validate(self):
		self.set_patient_name()
		self.mobile_normalized = normalize_egyptian_mobile(self.mobile) or ""

	def set_patient_name(self):
		parts = [self.first_name, self.middle_name, self.last_name]
		self.patient_name = " ".join(p.strip() for p in parts if p and p.strip())
''',
)
write(
	DT / "patient" / "patient.js",
	'''
frappe.ui.form.on('Patient', {
	refresh(frm) {
		if (!frm.is_new()) {
			frm.add_custom_button(__('Open Timeline'), () => {
				frappe.set_route('Form', 'Patient', frm.doc.name);
			});
		}
	},
	first_name: set_full_name,
	middle_name: set_full_name,
	last_name: set_full_name,
});

function set_full_name(frm) {
	const parts = [frm.doc.first_name, frm.doc.middle_name, frm.doc.last_name].filter(Boolean);
	frm.set_value('patient_name', parts.join(' '));
}
''',
)


# ---------------------------------------------------------------------------
# Family Account + Family Member
# ---------------------------------------------------------------------------
dump(
	DT / "family_member" / "family_member.json",
	doctype(
		"Family Member",
		istable=1,
		editable_grid=1,
		fields=[
			{"fieldname": "patient", "fieldtype": "Link", "label": "Patient", "options": "Patient", "reqd": 1, "in_list_view": 1},
			{
				"fieldname": "relationship",
				"fieldtype": "Select",
				"label": "Relationship",
				"options": "Self\nSpouse\nSon\nDaughter\nFather\nMother\nSibling\nOther",
				"reqd": 1,
				"in_list_view": 1,
			},
			{"fieldname": "notes", "fieldtype": "Data", "label": "Notes", "in_list_view": 1},
		],
		field_order=["patient", "relationship", "notes"],
	),
)
write(
	DT / "family_member" / "family_member.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class FamilyMember(Document):
	pass
''',
)

dump(
	DT / "family_account" / "family_account.json",
	doctype(
		"Family Account",
		autoname="naming_series:",
		naming_rule="By \"Naming Series\" field",
		title_field="family_title",
		search_fields="family_title,primary_mobile,primary_mobile_normalized",
		permissions=base_perms("Nobatgy Clinic Admin", "Nobatgy Receptionist", read_roles=["Nobatgy Doctor"]),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "FAM-.####", "default": "FAM-.####", "reqd": 1},
			{"fieldname": "family_title", "fieldtype": "Data", "label": "Family Title", "reqd": 1, "in_list_view": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic"},
			{"fieldname": "section_contact", "fieldtype": "Section Break", "label": "Shared Contact"},
			{"fieldname": "primary_mobile", "fieldtype": "Data", "label": "Primary Mobile", "options": "Phone", "reqd": 1, "in_list_view": 1},
			{"fieldname": "primary_mobile_normalized", "fieldtype": "Data", "label": "Primary Mobile (Normalized)", "read_only": 1},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "primary_contact_name", "fieldtype": "Data", "label": "Primary Contact Name"},
			{"fieldname": "section_members", "fieldtype": "Section Break", "label": "Members"},
			{
				"fieldname": "members",
				"fieldtype": "Table",
				"label": "Members",
				"options": "Family Member",
				"description": "Each member keeps a separate Patient record. Shared phone never merges medical access.",
			},
		],
		field_order=[
			"naming_series",
			"family_title",
			"column_break_1",
			"clinic",
			"section_contact",
			"primary_mobile",
			"primary_mobile_normalized",
			"column_break_2",
			"primary_contact_name",
			"section_members",
			"members",
		],
	),
)
write(
	DT / "family_account" / "family_account.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document

from nobatgy.utils.phone import normalize_egyptian_mobile


class FamilyAccount(Document):
	def validate(self):
		self.primary_mobile_normalized = normalize_egyptian_mobile(self.primary_mobile) or ""
''',
)
write(
	DT / "family_account" / "family_account.js",
	"frappe.ui.form.on('Family Account', {\n\trefresh(frm) {}\n});\n",
)


# ---------------------------------------------------------------------------
# Appointment (queue + booking)
# ---------------------------------------------------------------------------
dump(
	DT / "appointment" / "appointment.json",
	doctype(
		"Appointment",
		autoname="naming_series:",
		naming_rule="By \"Naming Series\" field",
		title_field="title",
		search_fields="patient_name,patient_mobile,doctor,queue_status",
		sort_field="appointment_date",
		permissions=base_perms(
			"Nobatgy Clinic Admin",
			"Nobatgy Receptionist",
			"Nobatgy Doctor",
		),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "APT-.YYYY.-.#####", "default": "APT-.YYYY.-.#####", "reqd": 1},
			{"fieldname": "title", "fieldtype": "Data", "label": "Title", "read_only": 1, "in_list_view": 1},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic", "reqd": 1, "in_standard_filter": 1},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{
				"fieldname": "queue_status",
				"fieldtype": "Select",
				"label": "Queue Status",
				"options": "Booked\nWaiting\nInside\nDone\nCancelled\nNo-show",
				"default": "Booked",
				"reqd": 1,
				"in_list_view": 1,
				"in_standard_filter": 1,
			},
			{"fieldname": "is_walk_in", "fieldtype": "Check", "label": "Walk-in", "default": "0", "in_standard_filter": 1},
			{"fieldname": "section_patient", "fieldtype": "Section Break", "label": "Patient"},
			{"fieldname": "patient", "fieldtype": "Link", "label": "Patient", "options": "Patient", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1},
			{"fieldname": "patient_name", "fieldtype": "Data", "label": "Patient Name", "fetch_from": "patient.patient_name", "read_only": 1, "in_list_view": 1},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "patient_mobile", "fieldtype": "Data", "label": "Patient Mobile", "fetch_from": "patient.mobile", "read_only": 1, "in_list_view": 1},
			{"fieldname": "section_schedule", "fieldtype": "Section Break", "label": "Schedule"},
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor", "options": "Doctor", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1},
			{"fieldname": "appointment_date", "fieldtype": "Date", "label": "Date", "reqd": 1, "in_list_view": 1, "in_standard_filter": 1, "default": "Today"},
			{"fieldname": "appointment_time", "fieldtype": "Time", "label": "Time", "in_list_view": 1},
			{"fieldname": "column_break_3", "fieldtype": "Column Break"},
			{"fieldname": "consultation_type", "fieldtype": "Link", "label": "Consultation Type", "options": "Consultation Type", "reqd": 1},
			{
				"fieldname": "consultation_price",
				"fieldtype": "Currency",
				"label": "Consultation Price (EGP)",
				"reqd": 1,
				"options": "EGP",
				"description": "Snapshot at booking time; later price changes do not alter this value.",
			},
			{"fieldname": "queue_number", "fieldtype": "Int", "label": "Queue Number", "read_only": 1},
			{"fieldname": "section_timing", "fieldtype": "Section Break", "label": "Visit Timing"},
			{"fieldname": "arrival_time", "fieldtype": "Datetime", "label": "Arrival Time", "read_only": 1},
			{"fieldname": "called_in_time", "fieldtype": "Datetime", "label": "Called In Time", "read_only": 1},
			{"fieldname": "column_break_4", "fieldtype": "Column Break"},
			{"fieldname": "completed_time", "fieldtype": "Datetime", "label": "Completed Time", "read_only": 1},
			{"fieldname": "section_notes", "fieldtype": "Section Break", "label": "Notes"},
			{"fieldname": "notes", "fieldtype": "Small Text", "label": "Reception Notes"},
		],
		field_order=[
			"naming_series",
			"title",
			"clinic",
			"column_break_1",
			"queue_status",
			"is_walk_in",
			"section_patient",
			"patient",
			"patient_name",
			"column_break_2",
			"patient_mobile",
			"section_schedule",
			"doctor",
			"appointment_date",
			"appointment_time",
			"column_break_3",
			"consultation_type",
			"consultation_price",
			"queue_number",
			"section_timing",
			"arrival_time",
			"called_in_time",
			"column_break_4",
			"completed_time",
			"section_notes",
			"notes",
		],
	),
)
write(
	DT / "appointment" / "appointment.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import get_datetime, now_datetime, today


class Appointment(Document):
	def validate(self):
		self.set_title()
		self.set_price_from_type_if_missing()
		self.assign_queue_number()
		if self.is_walk_in and not self.appointment_date:
			self.appointment_date = today()
		if self.is_walk_in and self.queue_status == "Booked":
			# Walk-ins enter waiting immediately unless reception chose another status.
			self.queue_status = "Waiting"
			if not self.arrival_time:
				self.arrival_time = now_datetime()

	def before_insert(self):
		if self.is_walk_in and self.queue_status in (None, "", "Booked"):
			self.queue_status = "Waiting"
			self.arrival_time = self.arrival_time or now_datetime()

	def on_update(self):
		self.publish_queue_update()

	def after_insert(self):
		self.publish_queue_update()

	def set_title(self):
		doctor_name = frappe.db.get_value("Doctor", self.doctor, "doctor_name") if self.doctor else ""
		self.title = f"{self.patient_name or self.patient} / {doctor_name or self.doctor}"

	def set_price_from_type_if_missing(self):
		if self.consultation_type and self.consultation_price in (None, ""):
			self.consultation_price = frappe.db.get_value(
				"Consultation Type", self.consultation_type, "default_price"
			)

	def assign_queue_number(self):
		if self.queue_number:
			return
		if not (self.doctor and self.appointment_date):
			return
		last = frappe.db.sql(
			"""
			select max(queue_number) from `tabAppointment`
			where doctor=%s and appointment_date=%s and name!=%s
			""",
			(self.doctor, self.appointment_date, self.name or ""),
		)
		self.queue_number = (last[0][0] or 0) + 1

	def publish_queue_update(self):
		frappe.publish_realtime(
			"nobatgy_queue_update",
			{
				"appointment": self.name,
				"doctor": self.doctor,
				"clinic": self.clinic,
				"queue_status": self.queue_status,
				"appointment_date": str(self.appointment_date),
			},
			after_commit=True,
		)
''',
)
write(
	DT / "appointment" / "appointment.js",
	'''
frappe.ui.form.on('Appointment', {
	refresh(frm) {
		if (frm.doc.consultation_type && !frm.doc.consultation_price) {
			frm.trigger('consultation_type');
		}
	},
	consultation_type(frm) {
		if (!frm.doc.consultation_type) return;
		frappe.db.get_value('Consultation Type', frm.doc.consultation_type, 'default_price').then((r) => {
			if (r.message && r.message.default_price != null) {
				frm.set_value('consultation_price', r.message.default_price);
			}
		});
	},
});
''',
)


# ---------------------------------------------------------------------------
# Clinical Note (draft vs approved — independent of queue)
# ---------------------------------------------------------------------------
dump(
	DT / "clinical_note" / "clinical_note.json",
	doctype(
		"Clinical Note",
		autoname="naming_series:",
		naming_rule="By \"Naming Series\" field",
		title_field="title",
		search_fields="patient_name,doctor,note_status",
		permissions=base_perms("Nobatgy Clinic Admin", "Nobatgy Doctor", read_roles=["Nobatgy Receptionist"]),
		fields=[
			{"fieldname": "naming_series", "fieldtype": "Select", "label": "Series", "options": "NOTE-.YYYY.-.#####", "default": "NOTE-.YYYY.-.#####", "reqd": 1},
			{"fieldname": "title", "fieldtype": "Data", "label": "Title", "read_only": 1},
			{
				"fieldname": "note_status",
				"fieldtype": "Select",
				"label": "Note Status",
				"options": "Draft\nApproved",
				"default": "Draft",
				"reqd": 1,
				"in_list_view": 1,
				"in_standard_filter": 1,
				"description": "Independent from appointment queue status.",
			},
			{"fieldname": "column_break_1", "fieldtype": "Column Break"},
			{"fieldname": "appointment", "fieldtype": "Link", "label": "Appointment", "options": "Appointment", "in_standard_filter": 1},
			{"fieldname": "clinic", "fieldtype": "Link", "label": "Clinic", "options": "Clinic", "reqd": 1},
			{"fieldname": "section_people", "fieldtype": "Section Break", "label": "Patient & Doctor"},
			{"fieldname": "patient", "fieldtype": "Link", "label": "Patient", "options": "Patient", "reqd": 1, "in_list_view": 1},
			{"fieldname": "patient_name", "fieldtype": "Data", "label": "Patient Name", "fetch_from": "patient.patient_name", "read_only": 1, "in_list_view": 1},
			{"fieldname": "column_break_2", "fieldtype": "Column Break"},
			{"fieldname": "doctor", "fieldtype": "Link", "label": "Doctor", "options": "Doctor", "reqd": 1, "in_list_view": 1},
			{"fieldname": "consultation_date", "fieldtype": "Date", "label": "Consultation Date", "default": "Today", "reqd": 1},
			{"fieldname": "section_clinical", "fieldtype": "Section Break", "label": "Clinical Documentation"},
			{"fieldname": "chief_complaint", "fieldtype": "Text", "label": "Chief Complaint"},
			{"fieldname": "examination", "fieldtype": "Text", "label": "Examination Findings"},
			{"fieldname": "diagnosis", "fieldtype": "Text", "label": "Diagnosis"},
			{"fieldname": "medical_opinion", "fieldtype": "Text Editor", "label": "Medical Opinion"},
			{"fieldname": "treatment_plan", "fieldtype": "Text", "label": "Treatment Plan"},
			{"fieldname": "additional_notes", "fieldtype": "Text", "label": "Additional Notes"},
			{"fieldname": "section_ai", "fieldtype": "Section Break", "label": "Voice / AI (Phase 2)"},
			{"fieldname": "raw_transcription", "fieldtype": "Long Text", "label": "Raw Transcription", "read_only": 1},
			{"fieldname": "handwriting_image", "fieldtype": "Attach Image", "label": "Handwriting Image"},
			{"fieldname": "section_followup", "fieldtype": "Section Break", "label": "Follow-up"},
			{"fieldname": "follow_up_date", "fieldtype": "Date", "label": "Follow-up Date"},
			{"fieldname": "approved_on", "fieldtype": "Datetime", "label": "Approved On", "read_only": 1},
			{"fieldname": "approved_by", "fieldtype": "Link", "label": "Approved By", "options": "User", "read_only": 1},
		],
		field_order=[
			"naming_series",
			"title",
			"note_status",
			"column_break_1",
			"appointment",
			"clinic",
			"section_people",
			"patient",
			"patient_name",
			"column_break_2",
			"doctor",
			"consultation_date",
			"section_clinical",
			"chief_complaint",
			"examination",
			"diagnosis",
			"medical_opinion",
			"treatment_plan",
			"additional_notes",
			"section_ai",
			"raw_transcription",
			"handwriting_image",
			"section_followup",
			"follow_up_date",
			"approved_on",
			"approved_by",
		],
	),
)
write(
	DT / "clinical_note" / "clinical_note.py",
	'''
# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


class ClinicalNote(Document):
	def validate(self):
		self.title = f"{self.patient_name or self.patient} — {self.consultation_date}"
		if self.note_status == "Approved":
			if not self.approved_on:
				self.approved_on = now_datetime()
			if not self.approved_by:
				self.approved_by = frappe.session.user
		else:
			self.approved_on = None
			self.approved_by = None
''',
)
write(
	DT / "clinical_note" / "clinical_note.js",
	'''
frappe.ui.form.on('Clinical Note', {
	refresh(frm) {
		if (!frm.is_new() && frm.doc.note_status === 'Draft') {
			frm.add_custom_button(__('Approve Note'), () => {
				frm.set_value('note_status', 'Approved');
				frm.save();
			}).addClass('btn-primary');
		}
	},
});
''',
)


# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------
for page_name, title, roles in [
	("reception_dashboard", "Reception Dashboard", ["Nobatgy Receptionist", "Nobatgy Clinic Admin", "System Manager"]),
	("doctor_dashboard", "Doctor Dashboard", ["Nobatgy Doctor", "Nobatgy Clinic Admin", "System Manager"]),
]:
	dump(
		PAGE / page_name / f"{page_name}.json",
		{
			"content": None,
			"creation": "2026-10-17 00:00:00.000000",
			"docstatus": 0,
			"doctype": "Page",
			"modified": "2026-10-17 00:00:00.000000",
			"modified_by": "Administrator",
			"module": "Nobatgy",
			"name": page_name,
			"owner": "Administrator",
			"page_name": page_name,
			"roles": [{"role": r} for r in roles],
			"script": None,
			"standard": "Yes",
			"style": None,
			"system_page": 0,
			"title": title,
		},
	)

write(
	PAGE / "reception_dashboard" / "reception_dashboard.js",
	'''
frappe.pages['reception_dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Reception Dashboard'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-reception">
			<div class="flex justify-between align-center" style="gap: 12px; margin-bottom: 16px; flex-wrap: wrap;">
				<div class="flex" style="gap: 8px; flex-wrap: wrap;">
					<div class="frappe-control" data-fieldname="doctor_filter"></div>
					<div class="frappe-control" data-fieldname="status_filter"></div>
					<div class="frappe-control" data-fieldname="search"></div>
				</div>
				<div class="flex" style="gap: 8px;">
					<button class="btn btn-default btn-sm" id="nobatgy-refresh">${__('Refresh')}</button>
					<button class="btn btn-primary btn-sm" id="nobatgy-walkin">${__('Walk-in')}</button>
					<button class="btn btn-default btn-sm" id="nobatgy-book">${__('Book Appointment')}</button>
				</div>
			</div>
			<div id="nobatgy-columns" class="row"></div>
		</div>
	`);

	const state = {
		doctor: null,
		status: null,
		search: '',
		rows: [],
	};

	const doctor_field = frappe.ui.form.make_control({
		df: { fieldtype: 'Link', options: 'Doctor', label: __('Doctor'), fieldname: 'doctor_filter' },
		parent: page.main.find('[data-fieldname="doctor_filter"]'),
		render_input: true,
	});
	doctor_field.refresh();
	doctor_field.$input.on('change', () => {
		state.doctor = doctor_field.get_value();
		load();
	});

	const status_field = frappe.ui.form.make_control({
		df: {
			fieldtype: 'Select',
			label: __('Status'),
			fieldname: 'status_filter',
			options: '\\nBooked\\nWaiting\\nInside\\nDone\\nCancelled\\nNo-show',
		},
		parent: page.main.find('[data-fieldname="status_filter"]'),
		render_input: true,
	});
	status_field.refresh();
	status_field.$input.on('change', () => {
		state.status = status_field.get_value();
		render();
	});

	const search_field = frappe.ui.form.make_control({
		df: { fieldtype: 'Data', label: __('Search name / phone'), fieldname: 'search' },
		parent: page.main.find('[data-fieldname="search"]'),
		render_input: true,
	});
	search_field.refresh();
	search_field.$input.on('input', frappe.utils.debounce(() => {
		state.search = (search_field.get_value() || '').toLowerCase();
		render();
	}, 250));

	page.main.find('#nobatgy-refresh').on('click', load);
	page.main.find('#nobatgy-book').on('click', () => frappe.new_doc('Appointment'));
	page.main.find('#nobatgy-walkin').on('click', () => {
		frappe.new_doc('Appointment', { is_walk_in: 1, queue_status: 'Waiting' });
	});

	frappe.realtime.on('nobatgy_queue_update', () => load());

	const columns = [
		{ key: 'Booked', title: __('Booked / Not Arrived') },
		{ key: 'Waiting', title: __('Waiting') },
		{ key: 'Inside', title: __('Inside') },
		{ key: 'Done', title: __('Completed') },
		{ key: 'Cancelled', title: __('Cancelled / No-show'), include: ['Cancelled', 'No-show'] },
	];

	function load() {
		frappe.call({
			method: 'nobatgy.api.queue.get_reception_board',
			args: { doctor: state.doctor || undefined },
			freeze: true,
			callback(r) {
				state.rows = r.message || [];
				render();
			},
		});
	}

	function filtered_rows(status_keys) {
		return state.rows.filter((row) => {
			if (!status_keys.includes(row.queue_status)) return false;
			if (state.status && row.queue_status !== state.status && !(state.status === 'Cancelled' && ['Cancelled', 'No-show'].includes(row.queue_status))) {
				if (state.status === 'Cancelled') {
					if (!['Cancelled', 'No-show'].includes(row.queue_status)) return false;
				} else if (row.queue_status !== state.status) {
					return false;
				}
			}
			if (state.search) {
				const hay = `${row.patient_name || ''} ${row.patient_mobile || ''}`.toLowerCase();
				if (!hay.includes(state.search)) return false;
			}
			return true;
		});
	}

	function action_buttons(row) {
		const buttons = [];
		if (row.queue_status === 'Booked') {
			buttons.push(btn('Arrived → Waiting', 'Waiting', row.name));
			buttons.push(btn('No-show', 'No-show', row.name));
			buttons.push(btn('Cancel', 'Cancelled', row.name));
		}
		if (row.queue_status === 'Waiting') {
			buttons.push(btn('Call Inside', 'Inside', row.name, true));
			buttons.push(btn('No-show', 'No-show', row.name));
		}
		if (row.queue_status === 'Inside') {
			buttons.push(btn('Mark Done', 'Done', row.name, true));
		}
		return buttons.join(' ');
	}

	function btn(label, status, name, primary) {
		const cls = primary ? 'btn-primary' : 'btn-default';
		return `<button class="btn btn-xs ${cls} nobatgy-set-status" data-name="${name}" data-status="${status}">${__(label)}</button>`;
	}

	function render() {
		const html = columns
			.map((col) => {
				const keys = col.include || [col.key];
				const rows = filtered_rows(keys);
				const cards = rows
					.map(
						(row) => `
					<div class="frappe-card" style="padding: 10px; margin-bottom: 8px;">
						<div class="bold">${frappe.utils.escape_html(row.patient_name || '')}</div>
						<div class="text-muted small">${frappe.utils.escape_html(row.patient_mobile || '')}</div>
						<div class="small">${__('Dr.')} ${frappe.utils.escape_html(row.doctor_name || '')}</div>
						<div class="small">${row.appointment_time || ''} · ${frappe.utils.escape_html(row.consultation_type || '')} · ${format_currency(row.consultation_price)} EGP</div>
						<div class="small text-muted">#${row.queue_number || '-'} · ${row.queue_status}</div>
						<div style="margin-top: 8px; display:flex; gap:4px; flex-wrap:wrap;">${action_buttons(row)}</div>
					</div>`
					)
					.join('');
				return `
				<div class="col-md-2 col-sm-6" style="min-width: 200px; flex: 1;">
					<div class="bold" style="margin-bottom: 8px;">${col.title} (${rows.length})</div>
					${cards || `<div class="text-muted small">${__('None')}</div>`}
				</div>`;
			})
			.join('');
		page.main.find('#nobatgy-columns').html(html);
		page.main.find('.nobatgy-set-status').on('click', function () {
			const name = $(this).data('name');
			const status = $(this).data('status');
			frappe.call({
				method: 'nobatgy.api.queue.set_queue_status',
				args: { appointment: name, queue_status: status },
				freeze: true,
				callback: load,
			});
		});
	}

	function format_currency(v) {
		return v == null ? '-' : Number(v).toFixed(2);
	}

	load();
};
''',
)

write(
	PAGE / "doctor_dashboard" / "doctor_dashboard.js",
	'''
frappe.pages['doctor_dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Doctor Dashboard'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-doctor">
			<div class="alert alert-info">${__('Reception controls the queue. Open the current Inside patient below — no Start/Finish required.')}</div>
			<div id="nobatgy-current" class="frappe-card" style="padding: 16px; margin-bottom: 16px;"></div>
			<div class="row">
				<div class="col-md-6">
					<h5>${__('Waiting')}</h5>
					<div id="nobatgy-waiting"></div>
				</div>
				<div class="col-md-6">
					<h5>${__('Recent Notes')}</h5>
					<div id="nobatgy-notes"></div>
				</div>
			</div>
		</div>
	`);

	frappe.realtime.on('nobatgy_queue_update', () => load());

	function load() {
		frappe.call({
			method: 'nobatgy.api.queue.get_doctor_board',
			freeze: true,
			callback(r) {
				const data = r.message || {};
				render_current(data.current);
				render_list('#nobatgy-waiting', data.waiting || [], false);
				render_notes(data.recent_notes || []);
			},
		});
	}

	function render_current(row) {
		const el = page.main.find('#nobatgy-current');
		if (!row) {
			el.html(`<div class="text-muted">${__('No patient currently Inside. Waiting for reception.')}</div>`);
			return;
		}
		el.html(`
			<div class="flex justify-between" style="gap: 12px; flex-wrap: wrap;">
				<div>
					<div class="text-muted small">${__('Current Patient')}</div>
					<div class="h4">${frappe.utils.escape_html(row.patient_name || '')}</div>
					<div>${frappe.utils.escape_html(row.patient_mobile || '')}</div>
					<div class="text-muted small">${row.consultation_type || ''} · ${row.consultation_price || ''} EGP · #${row.queue_number || '-'}</div>
				</div>
				<div style="display:flex; gap:8px; align-items:flex-start;">
					<button class="btn btn-primary btn-sm" id="open-note">${__('Open / Create Note')}</button>
					<button class="btn btn-default btn-sm" id="open-patient">${__('Patient Record')}</button>
				</div>
			</div>
		`);
		el.find('#open-patient').on('click', () => frappe.set_route('Form', 'Patient', row.patient));
		el.find('#open-note').on('click', () => {
			frappe.call({
				method: 'nobatgy.api.clinical.get_or_create_note_for_appointment',
				args: { appointment: row.name },
				freeze: true,
				callback(r2) {
					if (r2.message) frappe.set_route('Form', 'Clinical Note', r2.message);
				},
			});
		});
	}

	function render_list(selector, rows) {
		const html =
			rows
				.map(
					(row) => `
			<div class="frappe-card" style="padding: 10px; margin-bottom: 8px;">
				<strong>${frappe.utils.escape_html(row.patient_name || '')}</strong>
				<div class="small text-muted">#${row.queue_number || '-'} · ${row.appointment_time || ''}</div>
			</div>`
				)
				.join('') || `<div class="text-muted small">${__('None')}</div>`;
		page.main.find(selector).html(html);
	}

	function render_notes(rows) {
		const html =
			rows
				.map(
					(row) => `
			<div class="frappe-card" style="padding: 10px; margin-bottom: 8px; cursor:pointer;" data-name="${row.name}">
				<strong>${frappe.utils.escape_html(row.patient_name || '')}</strong>
				<span class="indicator-pill ${row.note_status === 'Approved' ? 'green' : 'orange'}">${row.note_status}</span>
				<div class="small text-muted">${row.consultation_date || ''}</div>
			</div>`
				)
				.join('') || `<div class="text-muted small">${__('None')}</div>`;
		const box = page.main.find('#nobatgy-notes');
		box.html(html);
		box.find('[data-name]').on('click', function () {
			frappe.set_route('Form', 'Clinical Note', $(this).data('name'));
		});
	}

	load();
};
''',
)


# ---------------------------------------------------------------------------
# Workspace
# ---------------------------------------------------------------------------
dump(
	WS / "nobatgy" / "nobatgy.json",
	{
		"charts": [],
		"content": '[{"id":"hdr","type":"header","data":{"text":"<span class=\\"h4\\">Nobatgy Clinic</span>","col":12}},{"id":"sc1","type":"shortcut","data":{"shortcut_name":"Reception Dashboard","col":3}},{"id":"sc2","type":"shortcut","data":{"shortcut_name":"Doctor Dashboard","col":3}},{"id":"sc3","type":"shortcut","data":{"shortcut_name":"Appointments","col":3}},{"id":"sc4","type":"shortcut","data":{"shortcut_name":"Patients","col":3}}]',
		"creation": "2026-10-17 00:00:00.000000",
		"custom_blocks": [],
		"docstatus": 0,
		"doctype": "Workspace",
		"for_user": "",
		"hide_custom": 0,
		"icon": "healthcare",
		"idx": 0,
		"is_hidden": 0,
		"label": "Nobatgy",
		"links": [
			{"hidden": 0, "is_query_report": 0, "label": "Operations", "link_count": 4, "link_type": "DocType", "onboard": 0, "type": "Card Break"},
			{"hidden": 0, "is_query_report": 0, "label": "Appointment", "link_count": 0, "link_to": "Appointment", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Patient", "link_count": 0, "link_to": "Patient", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Clinical Note", "link_count": 0, "link_to": "Clinical Note", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Family Account", "link_count": 0, "link_to": "Family Account", "link_type": "DocType", "onboard": 0, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Setup", "link_count": 4, "link_type": "DocType", "onboard": 0, "type": "Card Break"},
			{"hidden": 0, "is_query_report": 0, "label": "Clinic", "link_count": 0, "link_to": "Clinic", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Doctor", "link_count": 0, "link_to": "Doctor", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Consultation Type", "link_count": 0, "link_to": "Consultation Type", "link_type": "DocType", "onboard": 1, "type": "Link"},
			{"hidden": 0, "is_query_report": 0, "label": "Clinic Settings", "link_count": 0, "link_to": "Clinic Settings", "link_type": "DocType", "onboard": 0, "type": "Link"},
		],
		"modified": "2026-10-17 00:00:00.000000",
		"modified_by": "Administrator",
		"module": "Nobatgy",
		"name": "Nobatgy",
		"number_cards": [],
		"owner": "Administrator",
		"parent_page": "",
		"public": 1,
		"quick_lists": [],
		"roles": [],
		"sequence_id": 1.0,
		"shortcuts": [
			{
				"color": "Blue",
				"doc_view": "",
				"label": "Reception Dashboard",
				"link_to": "reception_dashboard",
				"type": "Page",
			},
			{
				"color": "Green",
				"doc_view": "",
				"label": "Doctor Dashboard",
				"link_to": "doctor_dashboard",
				"type": "Page",
			},
			{
				"color": "Orange",
				"doc_view": "List",
				"label": "Appointments",
				"link_to": "Appointment",
				"type": "DocType",
			},
			{
				"color": "Gray",
				"doc_view": "List",
				"label": "Patients",
				"link_to": "Patient",
				"type": "DocType",
			},
		],
		"title": "Nobatgy",
	},
)

print("Phase 1 DocTypes, pages, and workspace written.")
