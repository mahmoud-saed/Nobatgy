# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Medicine search, favorites, and prescription template helpers."""

from __future__ import annotations

import frappe
from frappe import _

from nobatgy import tenancy


@frappe.whitelist()
def search_medicines(
	query: str | None = None,
	category: str | None = None,
	dosage_form: str | None = None,
	favorites_only: int | bool = 0,
	doctor: str | None = None,
	limit: int = 20,
) -> list[dict]:
	"""Case-insensitive partial search across brand, generic, and aliases."""
	tenancy.require_clinic()
	limit = min(int(limit or 20), 50)
	filters: dict = {"is_active": 1}
	if category:
		filters["category"] = ["like", f"%{category}%"]
	if dosage_form:
		filters["dosage_form"] = ["like", f"%{dosage_form}%"]

	or_filters = None
	query = (query or "").strip()
	if query:
		or_filters = [
			["brand_name", "like", f"%{query}%"],
			["brand_name_ar", "like", f"%{query}%"],
			["generic_name", "like", f"%{query}%"],
			["alternative_names", "like", f"%{query}%"],
		]

	favorite_ids: list[str] = []
	if favorites_only:
		doctor = doctor or _current_doctor()
		if not doctor:
			return []
		tenancy.assert_same_clinic("Doctor", doctor)
		favorite_ids = frappe.get_all(
			"Doctor Favorite Medicine",
			filters={"doctor": doctor},
			pluck="medicine",
		)
		if not favorite_ids:
			return []
		filters["name"] = ["in", favorite_ids]

	# get_list applies tenancy permission conditions: shared catalogue + this clinic's private items.
	rows = frappe.get_list(
		"Medicine",
		filters=filters,
		or_filters=or_filters,
		fields=[
			"name",
			"brand_name",
			"brand_name_ar",
			"generic_name",
			"strength",
			"dosage_form",
			"manufacturer",
			"category",
			"data_source",
		],
		limit_page_length=limit,
		order_by="brand_name asc",
	)
	return rows


@frappe.whitelist()
def toggle_favorite(medicine: str, doctor: str | None = None) -> dict:
	clinic = tenancy.require_clinic()
	doctor = doctor or _current_doctor()
	if not doctor:
		frappe.throw(_("No Doctor profile linked to your user"))
	if not medicine:
		frappe.throw(_("Medicine is required"))
	tenancy.assert_same_clinic("Doctor", doctor, clinic)
	med_clinic = frappe.db.get_value("Medicine", medicine, "clinic")
	if med_clinic and med_clinic != clinic:
		frappe.throw(_("Medicine not found"), frappe.DoesNotExistError)

	existing = frappe.db.exists(
		"Doctor Favorite Medicine", {"doctor": doctor, "medicine": medicine, "clinic": clinic}
	)
	if existing:
		frappe.delete_doc("Doctor Favorite Medicine", existing, ignore_permissions=True)
		return {"favorited": False}

	frappe.get_doc(
		{"doctype": "Doctor Favorite Medicine", "doctor": doctor, "medicine": medicine, "clinic": clinic}
	).insert(ignore_permissions=True)
	return {"favorited": True}


@frappe.whitelist()
def apply_prescription_template(template: str, prescription: str) -> str:
	"""Copy template items into a Draft prescription (editable afterward)."""
	if not template or not prescription:
		frappe.throw(_("Template and Prescription are required"))

	rx = tenancy.get_tenant_doc("Prescription", prescription)
	if rx.prescription_status == "Approved":
		frappe.throw(_("Cannot apply a template to an approved prescription"))

	tpl = tenancy.get_tenant_doc("Prescription Template", template)
	rx.set("items", [])
	for row in tpl.items:
		rx.append(
			"items",
			{
				"medicine": row.medicine,
				"medicine_name": row.medicine_name,
				"route": row.route or "Oral",
				"dose": row.dose,
				"frequency": row.frequency,
				"duration": row.duration,
				"timing": row.timing,
				"instructions": row.instructions,
			},
		)
	rx.save()
	return rx.name


def _current_doctor() -> str | None:
	return tenancy.current_doctor()
