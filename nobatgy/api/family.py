# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Family Account Desk APIs (FR-30) — contact/relationship only, no clinical data."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _

from nobatgy import tenancy
from nobatgy.patient_services import family as family_svc


def _require_staff() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Receptionist", "Nobatgy Doctor"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	tenancy.require_clinic()


@frappe.whitelist()
def get_family_members(patient: str) -> list[dict[str, Any]]:
	"""Return family peers for a patient (names + relationship only)."""
	_require_staff()
	tenancy.assert_same_clinic("Patient", patient)
	return family_svc.list_family_members(patient)


@frappe.whitelist()
def add_to_family(family: str, patient: str, relationship: str | None = None) -> dict[str, Any]:
	_require_staff()
	tenancy.assert_same_clinic("Family Account", family)
	tenancy.assert_same_clinic("Patient", patient)
	return family_svc.add_patient_to_family(family, patient, relationship or "Other")


@frappe.whitelist()
def remove_from_family(family: str, patient: str) -> dict[str, Any]:
	_require_staff()
	tenancy.assert_same_clinic("Family Account", family)
	tenancy.assert_same_clinic("Patient", patient)
	return family_svc.remove_patient_from_family(family, patient)


@frappe.whitelist()
def create_family_for_patient(
	patient: str,
	family_title: str | None = None,
	primary_mobile: str | None = None,
	relationship: str | None = None,
	clinic: str | None = None,
) -> dict[str, Any]:
	_require_staff()
	active = tenancy.require_clinic()
	tenancy.assert_same_clinic("Patient", patient, active)
	return family_svc.create_family_for_patient(
		patient,
		family_title=family_title,
		primary_mobile=primary_mobile,
		relationship=relationship or "Self",
		clinic=active,
	)


@frappe.whitelist(methods=["POST"])
def add_family_member(
	patient: str,
	relationship: str | None = None,
	member: str | None = None,
	new_member: dict | str | None = None,
) -> dict[str, Any]:
	"""One-step family add from a patient profile.

	- Creates the family account for `patient` if it has none.
	- Adds an existing patient (`member`, picked from search) or creates a new person from
	  `new_member` = {first_name, last_name, sex, dob, mobile?}. A new member without a mobile
	  shares the head patient's number (allowed inside one family).
	"""
	_require_staff()
	clinic = tenancy.require_clinic()
	tenancy.assert_same_clinic("Patient", patient, clinic)
	relationship = relationship or "Other"

	family = frappe.db.get_value("Patient", patient, "family_account")
	if not family:
		family = family_svc.create_family_for_patient(patient, relationship="Self", clinic=clinic)["family"]

	if member:
		tenancy.assert_same_clinic("Patient", member, clinic)
		if member == patient:
			frappe.throw(_("A patient cannot be added to their own family twice."))
		other_family = frappe.db.get_value("Patient", member, "family_account")
		if other_family and other_family != family:
			frappe.throw(
				_("{0} already belongs to another family. Remove them from it first.").format(
					frappe.db.get_value("Patient", member, "patient_name") or member
				)
			)
		target = member
	else:
		payload = frappe.parse_json(new_member) if isinstance(new_member, str) else (new_member or {})
		first = (payload.get("first_name") or "").strip()
		if not first:
			frappe.throw(_("First name is required"))
		head_mobile = frappe.db.get_value("Patient", patient, "mobile")
		doc = frappe.get_doc(
			{
				"doctype": "Patient",
				"clinic": clinic,
				"first_name": first,
				"last_name": (payload.get("last_name") or "").strip()
				or frappe.db.get_value("Patient", patient, "last_name"),
				"sex": payload.get("sex") or None,
				"dob": payload.get("dob") or None,
				"mobile": (payload.get("mobile") or "").strip() or head_mobile,
				"family_account": family,
				"whatsapp_consent": frappe.db.get_value("Patient", patient, "whatsapp_consent") or 0,
				"preferred_language": frappe.db.get_value("Patient", patient, "preferred_language"),
			}
		)
		doc.insert()
		target = doc.name

	family_svc.add_patient_to_family(family, target, relationship)
	return {
		"family": family,
		"patient": target,
		"members": family_svc.list_family_members(patient),
	}
