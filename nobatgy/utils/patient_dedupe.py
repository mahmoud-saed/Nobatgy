# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient duplicate detection (FR-04).

Rules:
- National ID is unique when provided (hard block).
- Same mobile + same full name is treated as a duplicate (hard block).
- Phone numbers (primary + additional) are unique across Active patients by default.
- Clinic Settings.allow_shared_mobile may allow the same number for different names
  only when patients share the same Family Account (or neither has a family yet).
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


def shared_mobile_allowed() -> bool:
	value = frappe.db.get_single_value("Clinic Settings", "allow_shared_mobile")
	# Unique phones are the default when the setting is unset.
	return bool(int(value or 0))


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

	if not matches["mobile"]:
		return

	blocked = _blocked_shared_mobile_matches(doc, matches["mobile"])
	if blocked:
		frappe.throw(
			_("Phone number already used by patient {0} ({1}). Phones must be unique unless shared within the same family (Clinic Settings).").format(
				blocked[0].name,
				blocked[0].patient_name,
			),
			title=_("Duplicate Phone"),
		)

	# Soft notice when family-style share is allowed.
	if doc.is_new() and matches["mobile"]:
		labels = ", ".join(f"{r.patient_name} ({r.name})" for r in matches["mobile"][:5])
		frappe.msgprint(
			_("Other family patients already use this mobile: {0}.").format(labels),
			indicator="orange",
			alert=True,
			title=_("Shared Family Mobile"),
		)


def _blocked_shared_mobile_matches(doc, mobile_matches: list[dict[str, Any]]) -> list[dict[str, Any]]:
	"""Return mobile matches that violate uniqueness / family-share rules."""
	if not shared_mobile_allowed():
		return list(mobile_matches)

	doc_family = getattr(doc, "family_account", None) or None
	blocked: list[dict[str, Any]] = []
	for row in mobile_matches:
		other_family = row.get("family_account")
		# Different families may never share a phone.
		if doc_family and other_family and doc_family != other_family:
			blocked.append(row)
			continue
		# Shared mobile only within an existing family link.
		if doc_family and other_family and doc_family == other_family:
			continue
		if not doc_family and not other_family:
			# Both unlinked — allow with warning (reception can then put them in one family).
			continue
		# One linked, one not: allow so reception can add the new patient into that family.
		if (doc_family and not other_family) or (other_family and not doc_family):
			continue
		blocked.append(row)
	return blocked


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
	family_account: str | None = None,
) -> dict[str, Any]:
	"""Staff-facing summary for Desk / reception checks."""
	matches = find_potential_duplicates(
		patient_name=patient_name,
		mobile=mobile,
		national_id=national_id,
		exclude=exclude,
	)
	allow_shared = shared_mobile_allowed()
	blocking = bool(matches["national_id"] or matches["exact"])
	if matches["mobile"]:
		proxy = frappe._dict(family_account=family_account, name=exclude)
		if _blocked_shared_mobile_matches(proxy, matches["mobile"]):
			blocking = True

	return {
		"blocking": blocking,
		"allow_shared_mobile": int(allow_shared),
		"matches": matches,
	}
