# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient duplicate detection (FR-04).

Rules:
- National ID is unique when provided (hard block).
- Same mobile + same full name is treated as a duplicate (hard block).
- Same mobile + different name is allowed when Clinic Settings.allow_shared_mobile
  (family shared phone); otherwise mobile is unique.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _

from nobatgy.utils.phone import normalize_egyptian_mobile


def normalize_national_id(value: str | None) -> str:
	return "".join(ch for ch in str(value or "") if ch.isalnum()).upper()


def normalize_person_name(value: str | None) -> str:
	return " ".join(str(value or "").split()).casefold()


def find_potential_duplicates(
	*,
	patient_name: str | None,
	mobile: str | None = None,
	mobile_normalized: str | None = None,
	national_id: str | None = None,
	exclude: str | None = None,
) -> dict[str, list[dict[str, Any]]]:
	"""Return candidate matches grouped by match kind."""
	nid = normalize_national_id(national_id)
	mobile_key = (mobile_normalized or "").strip() or normalize_egyptian_mobile(mobile) or ""
	name_key = normalize_person_name(patient_name)

	by_national_id: list[dict[str, Any]] = []
	by_exact: list[dict[str, Any]] = []
	by_mobile: list[dict[str, Any]] = []

	if nid:
		params: list[Any] = [nid]
		exclude_sql = ""
		if exclude:
			exclude_sql = " and name != %s"
			params.append(exclude)
		by_national_id = frappe.db.sql(
			f"""
			select name, patient_name, mobile, mobile_normalized, national_id, family_account
			from `tabPatient`
			where status = 'Active'
			  and national_id is not null
			  and national_id != ''
			  and upper(replace(replace(replace(national_id, '-', ''), ' ', ''), '_', '')) = %s
			  {exclude_sql}
			limit 20
			""",
			params,
			as_dict=True,
		)

	if mobile_key:
		for row in _patients_matching_mobile(mobile_key, exclude=exclude):
			if name_key and normalize_person_name(row.patient_name) == name_key:
				by_exact.append(row)
			else:
				by_mobile.append(row)

	return {
		"national_id": by_national_id,
		"exact": by_exact,
		"mobile": by_mobile,
	}


def _patients_matching_mobile(mobile_key: str, *, exclude: str | None = None) -> list[dict[str, Any]]:
	"""Match primary Patient.mobile_normalized and any Patient Phone row."""
	fields = ["name", "patient_name", "mobile", "mobile_normalized", "national_id", "family_account"]
	found: dict[str, dict[str, Any]] = {}

	for row in frappe.get_all(
		"Patient",
		filters={"mobile_normalized": mobile_key, "status": "Active"},
		fields=fields,
		limit_page_length=50,
	):
		if exclude and row.name == exclude:
			continue
		found[row.name] = row

	phone_parents = frappe.get_all(
		"Patient Phone",
		filters={"phone_normalized": mobile_key},
		pluck="parent",
		limit_page_length=50,
	)
	for parent in phone_parents:
		if not parent or parent in found or (exclude and parent == exclude):
			continue
		row = frappe.db.get_value(
			"Patient",
			{"name": parent, "status": "Active"},
			fields,
			as_dict=True,
		)
		if row:
			found[row.name] = row

	return list(found.values())


def validate_no_duplicate_patient(doc) -> None:
	"""Raise when this Patient would duplicate an existing Active record."""
	if getattr(doc.flags, "ignore_duplicate_patient", False):
		return

	exclude = None if doc.is_new() else doc.name
	phone_keys = _doc_phone_keys(doc)
	matches = {
		"national_id": find_potential_duplicates(
			patient_name=doc.patient_name,
			national_id=doc.national_id,
			exclude=exclude,
		)["national_id"],
		"exact": [],
		"mobile": [],
	}
	seen_exact: set[str] = set()
	seen_mobile: set[str] = set()
	for key in phone_keys:
		part = find_potential_duplicates(
			patient_name=doc.patient_name,
			mobile_normalized=key,
			exclude=exclude,
		)
		for row in part["exact"]:
			if row.name not in seen_exact:
				seen_exact.add(row.name)
				matches["exact"].append(row)
		for row in part["mobile"]:
			if row.name not in seen_mobile and row.name not in seen_exact:
				seen_mobile.add(row.name)
				matches["mobile"].append(row)

	if matches["national_id"]:
		frappe.throw(
			_("National ID already used by patient {0} ({1})").format(
				matches["national_id"][0].name,
				matches["national_id"][0].patient_name,
			),
			title=_("Duplicate Patient"),
		)

	if matches["exact"]:
		frappe.throw(
			_("A patient with the same name and mobile already exists: {0} ({1})").format(
				matches["exact"][0].name,
				matches["exact"][0].patient_name,
			),
			title=_("Duplicate Patient"),
		)

	allow_shared = frappe.db.get_single_value("Clinic Settings", "allow_shared_mobile")
	if allow_shared is None:
		allow_shared = 1

	if matches["mobile"] and not int(allow_shared or 0):
		frappe.throw(
			_("Mobile number already used by patient {0} ({1}). Enable shared mobile in Clinic Settings for family phones.").format(
				matches["mobile"][0].name,
				matches["mobile"][0].patient_name,
			),
			title=_("Duplicate Mobile"),
		)

	# Soft notice on create when family-style shared mobile is detected.
	if matches["mobile"] and doc.is_new():
		labels = ", ".join(f"{r.patient_name} ({r.name})" for r in matches["mobile"][:5])
		frappe.msgprint(
			_("Other patients already use this mobile: {0}. Confirm this is a family share, not a duplicate.").format(
				labels
			),
			indicator="orange",
			alert=True,
			title=_("Shared Mobile"),
		)


def _doc_phone_keys(doc) -> list[str]:
	keys: list[str] = []
	primary = (getattr(doc, "mobile_normalized", None) or "").strip() or normalize_egyptian_mobile(
		getattr(doc, "mobile", None)
	)
	if primary:
		keys.append(primary)
	for row in doc.get("phones") or []:
		norm = (getattr(row, "phone_normalized", None) or "").strip() or normalize_egyptian_mobile(
			getattr(row, "phone", None)
		)
		if norm and norm not in keys:
			keys.append(norm)
	return keys


def duplicates_payload(
	*,
	patient_name: str | None = None,
	mobile: str | None = None,
	national_id: str | None = None,
	exclude: str | None = None,
) -> dict[str, Any]:
	"""Staff-facing summary for Desk / reception checks."""
	matches = find_potential_duplicates(
		patient_name=patient_name,
		mobile=mobile,
		national_id=national_id,
		exclude=exclude,
	)
	blocking = bool(matches["national_id"] or matches["exact"])
	allow_shared = frappe.db.get_single_value("Clinic Settings", "allow_shared_mobile")
	if allow_shared is None:
		allow_shared = 1
	if matches["mobile"] and not int(allow_shared or 0):
		blocking = True

	return {
		"blocking": blocking,
		"allow_shared_mobile": int(allow_shared or 0),
		"matches": matches,
	}
