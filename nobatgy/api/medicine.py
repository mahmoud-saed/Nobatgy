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
			"clinic",
			"default_route",
			"default_dose",
			"default_frequency",
			"default_duration",
			"default_timing",
			"default_instructions",
		],
		limit_page_length=limit,
		order_by="brand_name asc",
	)
	_attach_last_used(rows)
	return rows


def _attach_last_used(rows: list[dict]) -> None:
	"""Prefill hint: how this doctor (or else this clinic) last prescribed each medicine."""
	if not rows:
		return
	clinic = tenancy.get_active_clinic()
	doctor = _current_doctor()
	item = frappe.qb.DocType("Prescription Item")
	rx = frappe.qb.DocType("Prescription")
	query = (
		frappe.qb.from_(item)
		.join(rx)
		.on(rx.name == item.parent)
		.select(
			item.medicine,
			item.route,
			item.dose,
			item.frequency,
			item.duration,
			item.timing,
			item.instructions,
			rx.doctor,
		)
		.where(item.parenttype == "Prescription")
		.where(rx.clinic == clinic)
		.where(item.medicine.isin([r.name for r in rows]))
		.orderby(rx.modified, order=frappe.qb.desc)
		.limit(400)
	)
	mine: dict[str, dict] = {}
	anyone: dict[str, dict] = {}
	for r in query.run(as_dict=True):
		payload = {k: r[k] for k in ("route", "dose", "frequency", "duration", "timing", "instructions")}
		anyone.setdefault(r.medicine, payload)
		if doctor and r.doctor == doctor:
			mine.setdefault(r.medicine, payload)
	for row in rows:
		row["last_used"] = mine.get(row.name) or anyone.get(row.name)
		row["is_private"] = bool(row.get("clinic"))


MEDICINE_EDIT_FIELDS = (
	"brand_name",
	"brand_name_ar",
	"generic_name",
	"strength",
	"dosage_form",
	"manufacturer",
	"category",
	"alternative_names",
	"is_active",
	"default_route",
	"default_dose",
	"default_frequency",
	"default_duration",
	"default_timing",
	"default_instructions",
)


@frappe.whitelist(methods=["POST"])
def save_medicine(values: dict | str, name: str | None = None) -> dict:
	"""Create / edit a clinic-private medicine (doctors & admins). Shared catalogue is read-only."""
	clinic = tenancy.require_clinic_role("Doctor")
	values = frappe.parse_json(values) if isinstance(values, str) else (values or {})
	if name:
		owner = frappe.db.get_value("Medicine", name, "clinic")
		if owner != clinic:
			frappe.throw(_("Medicines from the national catalogue cannot be edited."), frappe.PermissionError)
		doc = frappe.get_doc("Medicine", name)
	else:
		doc = frappe.new_doc("Medicine")
		doc.clinic = clinic
		doc.data_source = "manual"
		doc.is_active = 1
	for key in MEDICINE_EDIT_FIELDS:
		if key in values:
			doc.set(key, values[key])
	doc.brand_name = (doc.brand_name or "").strip()
	if not doc.brand_name:
		frappe.throw(_("Medicine name is required"))
	if doc.is_new():
		dup = frappe.db.get_value(
			"Medicine",
			{"brand_name": doc.brand_name, "strength": doc.strength or "", "clinic": ["in", [clinic, ""]]},
			"name",
		)
		if dup:
			frappe.throw(_("{0} {1} already exists in the catalogue").format(doc.brand_name, doc.strength or ""))
	doc.save(ignore_permissions=True)
	return doc.as_dict()


@frappe.whitelist()
def list_medicines(
	scope: str = "clinic", query: str | None = None, start: int = 0, page_length: int = 50
) -> dict:
	"""Medicines page: `clinic` = this clinic's own medicines, `catalogue` = shared national list."""
	clinic = tenancy.require_clinic()
	page_length = min(int(page_length or 50), 200)
	or_filters = None
	q = (query or "").strip()
	if q:
		or_filters = [
			["brand_name", "like", f"%{q}%"],
			["brand_name_ar", "like", f"%{q}%"],
			["generic_name", "like", f"%{q}%"],
			["category", "like", f"%{q}%"],
		]
	fields = ["name", "brand_name", "brand_name_ar", "generic_name", "strength", "dosage_form", "manufacturer", "category", "is_active", "clinic", *MEDICINE_EDIT_FIELDS[9:]]
	if scope == "clinic":
		rows = frappe.get_all("Medicine", filters={"clinic": clinic}, or_filters=or_filters, fields=fields, order_by="brand_name asc", start=int(start or 0), page_length=page_length)
		total = frappe.db.count("Medicine", {"clinic": clinic})
	else:
		cond = "ifnull(clinic,'')=''"
		args: list = []
		if q:
			cond += " and (brand_name like %s or brand_name_ar like %s or generic_name like %s or category like %s)"
			args = [f"%{q}%"] * 4
		rows = frappe.db.sql(
			f"select {', '.join(fields)} from `tabMedicine` where {cond} order by brand_name asc limit %s offset %s",  # nosec - fields are constants
			(*args, page_length, int(start or 0)),
			as_dict=True,
		)
		total = frappe.db.sql(f"select count(*) from `tabMedicine` where {cond}", tuple(args))[0][0]  # nosec
	return {"rows": rows, "total": total}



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
