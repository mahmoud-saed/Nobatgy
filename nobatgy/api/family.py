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
