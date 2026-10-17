# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient search and dedupe helpers (FR-04)."""

from __future__ import annotations

import frappe
from frappe import _

from nobatgy.utils.phone import normalize_egyptian_mobile


@frappe.whitelist()
def search_patients(query: str | None = None, limit: int = 20) -> list[dict]:
	"""Suggest existing patients by phone, name, or ID before creating a new one.

	Shared family phones may return multiple patients — never auto-merge.
	"""
	query = (query or "").strip()
	if not query:
		return []

	limit = min(int(limit or 20), 50)
	normalized = normalize_egyptian_mobile(query)
	filters_or = [
		["patient_name", "like", f"%{query}%"],
		["mobile", "like", f"%{query}%"],
		["name", "like", f"%{query}%"],
		["national_id", "like", f"%{query}%"],
	]
	if normalized:
		filters_or.append(["mobile_normalized", "=", normalized])

	seen: set[str] = set()
	results: list[dict] = []

	for filt in filters_or:
		rows = frappe.get_all(
			"Patient",
			filters=[filt, ["status", "=", "Active"]],
			fields=["name", "patient_name", "mobile", "mobile_normalized", "national_id", "dob", "sex"],
			limit_page_length=limit,
			order_by="modified desc",
		)
		for row in rows:
			if row.name in seen:
				continue
			seen.add(row.name)
			results.append(row)
			if len(results) >= limit:
				return results

	return results


@frappe.whitelist()
def create_patient_if_needed(payload: dict | str) -> str:
	"""Create a patient from reception payload, or return existing name if provided."""
	if isinstance(payload, str):
		payload = frappe.parse_json(payload)

	if payload.get("name"):
		return payload["name"]

	mobile = payload.get("mobile")
	if not mobile:
		frappe.throw(_("Mobile is required"))

	doc = frappe.get_doc(
		{
			"doctype": "Patient",
			"first_name": payload.get("first_name") or payload.get("patient_name") or _("Patient"),
			"middle_name": payload.get("middle_name"),
			"last_name": payload.get("last_name"),
			"mobile": mobile,
			"sex": payload.get("sex"),
			"dob": payload.get("dob"),
			"national_id": payload.get("national_id"),
			"clinic": payload.get("clinic"),
			"email": payload.get("email"),
			"whatsapp_consent": payload.get("whatsapp_consent", 1),
		}
	)
	doc.insert()
	return doc.name
