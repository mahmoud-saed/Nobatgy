# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Patient search, dedupe, and reception summary helpers."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.utils import cint, today

from nobatgy import tenancy
from nobatgy.patient_services import family as family_svc
from nobatgy.utils.patient_dedupe import duplicates_payload
from nobatgy.utils.phone import normalize_egyptian_mobile

STAFF_ROLES = frozenset(
	{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Receptionist", "Nobatgy Doctor"}
)


def _require_staff() -> None:
	if not set(frappe.get_roles()).intersection(STAFF_ROLES):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	tenancy.require_clinic()


@frappe.whitelist()
def search_patients(query: str | None = None, limit: int = 20) -> list[dict]:
	"""Suggest existing patients by phone, name, or ID before creating a new one.

	Shared family phones may return multiple patients — never auto-merge.
	"""
	_require_staff()
	clinic = tenancy.require_clinic()
	query = (query or "").strip()
	if not query:
		return []

	limit = min(int(limit or 20), 50)
	normalized = normalize_egyptian_mobile(query)
	filters_or = [
		["patient_name", "like", f"%{query}%"],
		["mobile", "like", f"%{query}%"],
		["name", "like", f"%{query}%"],
	]
	if normalized:
		filters_or.append(["mobile_normalized", "=", normalized])

	seen: set[str] = set()
	results: list[dict] = []
	fields = ["name", "patient_name", "mobile", "mobile_normalized", "dob", "sex"]

	def _add(rows):
		for row in rows:
			if row.name in seen:
				continue
			seen.add(row.name)
			results.append(row)
			if len(results) >= limit:
				return True
		return False

	for filt in filters_or:
		rows = frappe.get_all(
			"Patient",
			filters=[filt, ["status", "=", "Active"], ["clinic", "=", clinic]],
			fields=fields,
			limit_page_length=limit,
			order_by="modified desc",
		)
		if _add(rows):
			return results

	# Also match additional phone rows (secondary numbers).
	if normalized:
		parents = frappe.get_all(
			"Patient Phone",
			filters={"phone_normalized": normalized, "parenttype": "Patient"},
			pluck="parent",
			limit_page_length=200,
		)
		if parents:
			rows = frappe.get_all(
				"Patient",
				filters={"name": ["in", parents], "status": "Active", "clinic": clinic},
				fields=fields,
				limit_page_length=limit,
			)
			if _add(rows):
				return results
	elif query:
		parents = frappe.get_all(
			"Patient Phone",
			filters={"phone": ["like", f"%{query}%"], "parenttype": "Patient"},
			pluck="parent",
			limit_page_length=200,
		)
		if parents:
			rows = frappe.get_all(
				"Patient",
				filters={"name": ["in", parents], "status": "Active", "clinic": clinic},
				fields=fields,
				limit_page_length=limit,
			)
			_add(rows)

	return results


@frappe.whitelist()
def check_duplicates(
	patient_name: str | None = None,
	mobile: str | None = None,
	exclude: str | None = None,
	family_account: str | None = None,
) -> dict[str, Any]:
	"""Desk helper: preview duplicate / shared-mobile matches before save."""
	_require_staff()
	if exclude:
		tenancy.assert_same_clinic("Patient", exclude)
	if family_account:
		tenancy.assert_same_clinic("Family Account", family_account)
	return duplicates_payload(
		patient_name=patient_name,
		mobile=mobile,
		exclude=exclude or None,
		family_account=family_account or None,
	)


@frappe.whitelist()
def create_patient_if_needed(payload: dict | str) -> str:
	"""Create a patient from reception payload, or return existing name if provided."""
	_require_staff()
	clinic = tenancy.require_clinic()
	if isinstance(payload, str):
		payload = frappe.parse_json(payload)

	if payload.get("name"):
		tenancy.assert_same_clinic("Patient", payload["name"], clinic)
		return payload["name"]

	mobile = payload.get("mobile")
	if not mobile:
		frappe.throw(_("Mobile is required"))

	first = payload.get("first_name") or payload.get("patient_name") or _("Patient")
	middle = payload.get("middle_name")
	last = payload.get("last_name")
	full_name = " ".join(p for p in [first, middle, last] if p)

	# Prefer returning an exact existing match instead of failing hard at reception.
	dupes = duplicates_payload(
		patient_name=full_name,
		mobile=mobile,
	)
	exact = (dupes.get("matches") or {}).get("exact") or []
	if exact:
		return exact[0]["name"]

	doc = frappe.get_doc(
		{
			"doctype": "Patient",
			"first_name": first,
			"middle_name": middle,
			"last_name": last,
			"mobile": mobile,
			"sex": payload.get("sex"),
			"dob": payload.get("dob"),
			"clinic": clinic,
			"email": payload.get("email"),
			"whatsapp_consent": payload.get("whatsapp_consent", 1),
		}
	)
	doc.insert()
	return doc.name


@frappe.whitelist()
def get_patient_reception_summary(patient: str, limit: int = 5) -> dict[str, Any]:
	"""Compact reception side-panel payload — no clinical notes or investigations."""
	_require_staff()
	clinic = tenancy.require_clinic()
	if not patient:
		frappe.throw(_("Patient not found"))
	tenancy.assert_same_clinic("Patient", patient, clinic)

	limit = min(max(cint(limit) or 5, 1), 20)
	contact = frappe.db.get_value(
		"Patient",
		patient,
		[
			"name",
			"patient_name",
			"mobile",
			"email",
			"sex",
			"dob",
			"status",
			"clinic",
			"whatsapp_consent",
			"family_account",
			"has_insurance",
			"insurance_provider",
			"insurance_company",
			"insurance_coverage_type",
			"insurance_coverage_percent",
			"insurance_coverage_amount",
		],
		as_dict=True,
	)

	appt_fields = [
		"name",
		"appointment_date",
		"appointment_time",
		"doctor",
		"consultation_type",
		"consultation_type_name",
		"queue_status",
		"payment_status",
		"amount_due",
		"amount_paid",
		"insurance_covered",
		"payment_method",
		"is_walk_in",
	]
	on_date = today()
	recent = frappe.get_all(
		"Appointment",
		filters={"clinic": clinic, "patient": patient, "appointment_date": ["<=", on_date]},
		fields=appt_fields,
		order_by="appointment_date desc, appointment_time desc",
		limit_page_length=limit,
	)
	upcoming = frappe.get_all(
		"Appointment",
		filters={
			"clinic": clinic,
			"patient": patient,
			"appointment_date": [">", on_date],
			"queue_status": ["not in", ["Cancelled", "No-show"]],
		},
		fields=appt_fields,
		order_by="appointment_date asc, appointment_time asc",
		limit_page_length=limit,
	)

	outstanding = frappe.db.count(
		"Appointment",
		{
			"clinic": clinic,
			"patient": patient,
			"payment_status": ["in", ["Unpaid", "Partial"]],
			"queue_status": ["not in", ["Cancelled"]],
		},
	)

	doctor_names = {
		d.name: d.doctor_name
		for d in frappe.get_all("Doctor", filters={"clinic": clinic}, fields=["name", "doctor_name"])
	}
	for row in recent + upcoming:
		row["doctor_name"] = doctor_names.get(row.doctor, row.doctor)

	stats = frappe.db.sql(
		"""select
			sum(case when queue_status='Done' then 1 else 0 end) as total_visits,
			max(case when queue_status='Done' then appointment_date end) as last_visit,
			min(case when appointment_date >= %(today)s and queue_status in ('Booked','Waiting') then appointment_date end) as next_visit,
			sum(case when queue_status not in ('Cancelled','No-show') then greatest(amount_due - amount_paid, 0) else 0 end) as outstanding_amount,
			sum(amount_paid) as total_paid,
			sum(ifnull(insurance_covered, 0)) as insurance_covered,
			min(appointment_date) as first_visit
		from `tabAppointment` where clinic=%(clinic)s and patient=%(patient)s""",
		{"clinic": clinic, "patient": patient, "today": on_date},
		as_dict=True,
	)[0]
	for key in ("last_visit", "next_visit", "first_visit"):
		if stats.get(key):
			stats[key] = str(stats[key])

	return {
		"stats": stats,
		"contact": contact,
		"family": family_svc.list_family_members(patient),
		"recent_appointments": recent,
		"upcoming_appointments": upcoming,
		"outstanding_payments": outstanding,
	}
