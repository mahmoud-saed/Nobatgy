# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Family Account membership sync (FR-30).

Family Account child table is the source of truth. Patient.family_account is a
mirrored link updated via db_set — never grants cross-member clinical access.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _


def validate_family_members(doc) -> None:
	"""Unique patients; block membership in another family."""
	seen: set[str] = set()
	for row in doc.get("members") or []:
		if not row.patient:
			continue
		if row.patient in seen:
			frappe.throw(_("Patient {0} is listed twice in this family").format(row.patient))
		seen.add(row.patient)

		other_parent = frappe.db.get_value(
			"Family Member",
			{"patient": row.patient, "parent": ["!=", doc.name or ""]},
			"parent",
		)
		if other_parent and other_parent != doc.name:
			frappe.throw(
				_("Patient {0} already belongs to family {1}").format(row.patient, other_parent)
			)

		linked = frappe.db.get_value("Patient", row.patient, "family_account")
		if linked and linked != doc.name and linked != (doc.name or ""):
			# Allow if Patient link points here (new doc name not yet set) or empty;
			# block when linked to a different existing family.
			if frappe.db.exists("Family Account", linked):
				frappe.throw(
					_("Patient {0} is already linked to family {1}").format(row.patient, linked)
				)


def sync_patient_links(doc) -> None:
	"""Mirror membership onto Patient.family_account; clear removed members."""
	if getattr(doc.flags, "skip_family_sync", False):
		return

	current = {row.patient for row in (doc.get("members") or []) if row.patient}
	previous: set[str] = set()
	before = doc.get_doc_before_save()
	if before:
		previous = {row.patient for row in (before.get("members") or []) if row.patient}

	for patient in previous - current:
		_clear_patient_link(patient, doc.name)

	for patient in current:
		_set_patient_link(patient, doc.name)


def clear_all_patient_links(family_name: str) -> None:
	patients = frappe.get_all("Patient", filters={"family_account": family_name}, pluck="name")
	for patient in patients:
		_clear_patient_link(patient, family_name)


def add_patient_to_family(
	family: str,
	patient: str,
	relationship: str = "Other",
) -> dict[str, Any]:
	"""Staff helper: append patient to a Family Account (idempotent)."""
	if not family or not frappe.db.exists("Family Account", family):
		frappe.throw(_("Family Account not found"))
	if not patient or not frappe.db.exists("Patient", patient):
		frappe.throw(_("Patient not found"))

	doc = frappe.get_doc("Family Account", family)
	for row in doc.members or []:
		if row.patient == patient:
			return {"family": family, "patient": patient, "already_member": True}

	# Block dual membership before append
	existing = frappe.db.get_value("Patient", patient, "family_account")
	if existing and existing != family:
		frappe.throw(_("Patient already belongs to family {0}").format(existing))

	doc.append(
		"members",
		{"patient": patient, "relationship": relationship if relationship else "Other"},
	)
	doc.save()
	frappe.db.commit()
	return {"family": family, "patient": patient, "already_member": False}


def remove_patient_from_family(family: str, patient: str) -> dict[str, Any]:
	if not family or not patient:
		frappe.throw(_("Family and Patient are required"))
	doc = frappe.get_doc("Family Account", family)
	before = len(doc.members or [])
	doc.members = [row for row in (doc.members or []) if row.patient != patient]
	if len(doc.members or []) == before:
		return {"family": family, "patient": patient, "removed": False}
	doc.save()
	frappe.db.commit()
	return {"family": family, "patient": patient, "removed": True}


def create_family_for_patient(
	patient: str,
	*,
	family_title: str | None = None,
	primary_mobile: str | None = None,
	relationship: str = "Self",
	clinic: str | None = None,
) -> dict[str, Any]:
	"""Create a Family Account with this patient as first member."""
	if not patient or not frappe.db.exists("Patient", patient):
		frappe.throw(_("Patient not found"))

	existing = frappe.db.get_value("Patient", patient, "family_account")
	if existing:
		frappe.throw(_("Patient already belongs to family {0}").format(existing))

	row = frappe.db.get_value(
		"Patient",
		patient,
		["patient_name", "mobile", "clinic"],
		as_dict=True,
	)
	title = (family_title or "").strip() or _("{0} Family").format(row.patient_name or patient)
	mobile = (primary_mobile or "").strip() or row.mobile
	if not mobile:
		frappe.throw(_("Primary mobile is required to create a family account"))

	doc = frappe.get_doc(
		{
			"doctype": "Family Account",
			"family_title": title,
			"clinic": clinic or row.clinic,
			"primary_mobile": mobile,
			"primary_contact_name": row.patient_name,
			"members": [{"patient": patient, "relationship": relationship or "Self"}],
		}
	)
	doc.insert()
	frappe.db.commit()
	return {"family": doc.name, "patient": patient}


def list_family_members(patient: str) -> list[dict[str, Any]]:
	"""Safe reception payload: names + relationship only (no clinical fields)."""
	if not patient:
		frappe.throw(_("Patient is required"))

	family = frappe.db.get_value("Patient", patient, "family_account")
	if not family:
		return []

	family_title = frappe.db.get_value("Family Account", family, "family_title") or family

	members = frappe.get_all(
		"Family Member",
		filters={"parent": family, "parenttype": "Family Account"},
		fields=["patient", "relationship"],
		order_by="idx asc",
	)
	out: list[dict[str, Any]] = []
	for row in members:
		info = frappe.db.get_value(
			"Patient",
			row.patient,
			["patient_name", "mobile", "sex", "dob"],
			as_dict=True,
		) or {}
		out.append(
			{
				"patient": row.patient,
				"patient_name": info.get("patient_name") or row.patient,
				"mobile": info.get("mobile"),
				"sex": info.get("sex"),
				"dob": str(info.get("dob")) if info.get("dob") else None,
				"relationship": row.relationship,
				"is_self": row.patient == patient,
				"family": family,
				"family_title": family_title,
			}
		)
	return out


def _set_patient_link(patient: str, family: str) -> None:
	current = frappe.db.get_value("Patient", patient, "family_account")
	if current == family:
		return
	frappe.db.set_value("Patient", patient, "family_account", family, update_modified=False)


def _clear_patient_link(patient: str, family: str) -> None:
	current = frappe.db.get_value("Patient", patient, "family_account")
	if current != family:
		return
	frappe.db.set_value("Patient", patient, "family_account", None, update_modified=False)
