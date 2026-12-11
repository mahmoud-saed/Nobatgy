# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Insurance companies register + per-company activity reports (scoped to the active clinic)."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

import frappe
from frappe import _
from frappe.utils import add_months, flt, get_first_day, getdate, today

from nobatgy import tenancy

COMPANY_FIELDS = [
	"name",
	"company_name",
	"company_name_ar",
	"company_type",
	"code",
	"is_active",
	"color",
	"coverage_type",
	"coverage_percent",
	"coverage_amount",
	"requires_approval",
	"claim_cycle_days",
	"max_visit_amount",
	"contact_person",
	"phone",
	"email",
	"address",
	"contract_start",
	"contract_end",
	"notes",
]

VISIT_STATUSES = ("Booked", "Waiting", "Inside", "Done")


def _require_access() -> str:
	return tenancy.require_clinic_role("Receptionist", "Nurse", "Accountant", "Doctor")


def _visit_rows(clinic: str, start: str, end: str, company: str | None = None) -> list[dict]:
	filters: dict[str, Any] = {
		"clinic": clinic,
		"insurance_company": ["is", "set"],
		"appointment_date": ["between", [start, end]],
		"queue_status": ["in", list(VISIT_STATUSES)],
	}
	if company:
		filters["insurance_company"] = company
	return frappe.get_all(
		"Appointment",
		filters=filters,
		fields=[
			"name",
			"appointment_date",
			"patient",
			"patient_name",
			"doctor",
			"insurance_company",
			"consultation_type_name",
			"consultation_price",
			"discount_amount",
			"insurance_covered",
			"amount_due",
			"amount_paid",
			"payment_status",
			"queue_status",
			"approval_number",
		],
		order_by="appointment_date desc, appointment_time desc",
		limit_page_length=0,
	)


@frappe.whitelist()
def list_companies(
	include_inactive: int | str | None = 1, from_date: str | None = None, to_date: str | None = None
) -> dict[str, Any]:
	"""Companies + activity in the period (default: current month)."""
	clinic = _require_access()
	start = str(getdate(from_date)) if from_date else str(get_first_day(today()))
	end = str(getdate(to_date)) if to_date else today()

	filters: dict[str, Any] = {"clinic": clinic}
	if not int(include_inactive or 0):
		filters["is_active"] = 1
	companies = frappe.get_all("Insurance Company", filters=filters, fields=COMPANY_FIELDS, order_by="company_name asc")

	stats: dict[str, dict[str, float]] = defaultdict(lambda: {"visits": 0, "gross": 0.0, "covered": 0.0, "patient_paid": 0.0})
	for r in _visit_rows(clinic, start, end):
		s = stats[r.insurance_company]
		s["visits"] += 1
		s["gross"] += flt(r.consultation_price) - flt(r.discount_amount)
		s["covered"] += flt(r.insurance_covered)
		s["patient_paid"] += flt(r.amount_paid)

	patient_counts = {
		row.insurance_company: row.n
		for row in frappe.db.sql(
			"""select insurance_company, count(*) n from `tabPatient`
			where clinic=%s and has_insurance=1 and ifnull(insurance_company,'')!=''
			group by insurance_company""",
			(clinic,),
			as_dict=True,
		)
	}

	for c in companies:
		s = stats.get(c.name) or {"visits": 0, "gross": 0.0, "covered": 0.0, "patient_paid": 0.0}
		c.update({k: round(v, 2) if isinstance(v, float) else v for k, v in s.items()})
		c["patients"] = patient_counts.get(c.name, 0)
		for k in ("contract_start", "contract_end"):
			if c.get(k):
				c[k] = str(c[k])

	totals = {
		"companies": len([c for c in companies if c.is_active]),
		"patients": sum(patient_counts.values()),
		"visits": sum(c["visits"] for c in companies),
		"covered": round(sum(c["covered"] for c in companies), 2),
		"patient_paid": round(sum(c["patient_paid"] for c in companies), 2),
	}
	return {"range": {"from": start, "to": end}, "companies": companies, "totals": totals}


@frappe.whitelist()
def get_company_report(company: str, from_date: str | None = None, to_date: str | None = None) -> dict[str, Any]:
	"""Everything about one company: totals, monthly trend, patients, and visits for claims."""
	clinic = _require_access()
	tenancy.assert_same_clinic("Insurance Company", company, clinic)
	info = frappe.db.get_value("Insurance Company", company, COMPANY_FIELDS, as_dict=True)
	for k in ("contract_start", "contract_end"):
		if info.get(k):
			info[k] = str(info[k])

	end = str(getdate(to_date)) if to_date else today()
	start = str(getdate(from_date)) if from_date else str(get_first_day(add_months(end, -11)))
	rows = _visit_rows(clinic, start, end, company)

	doctor_names = {
		d.name: d.doctor_name
		for d in frappe.get_all("Doctor", filters={"clinic": clinic}, fields=["name", "doctor_name"])
	}

	months: dict[str, dict[str, float]] = {}
	cursor = get_first_day(start)
	while cursor <= getdate(end):
		months[str(cursor)[:7]] = {"visits": 0, "gross": 0.0, "covered": 0.0, "patient_paid": 0.0}
		cursor = add_months(cursor, 1)

	patients: dict[str, dict[str, Any]] = {}
	for r in rows:
		key = str(r.appointment_date)[:7]
		m = months.setdefault(key, {"visits": 0, "gross": 0.0, "covered": 0.0, "patient_paid": 0.0})
		gross = flt(r.consultation_price) - flt(r.discount_amount)
		m["visits"] += 1
		m["gross"] += gross
		m["covered"] += flt(r.insurance_covered)
		m["patient_paid"] += flt(r.amount_paid)

		p = patients.setdefault(
			r.patient,
			{"patient": r.patient, "patient_name": r.patient_name, "visits": 0, "covered": 0.0, "last_visit": None},
		)
		p["visits"] += 1
		p["covered"] += flt(r.insurance_covered)
		if not p["last_visit"] or str(r.appointment_date) > p["last_visit"]:
			p["last_visit"] = str(r.appointment_date)
		r["doctor_name"] = doctor_names.get(r.doctor, r.doctor)
		r["appointment_date"] = str(r.appointment_date)

	# Insured patients with no visits in range still belong to the company list.
	for row in frappe.get_all(
		"Patient",
		filters={"clinic": clinic, "insurance_company": company, "has_insurance": 1},
		fields=["name", "patient_name", "mobile", "insurance_policy_number", "insurance_member_id"],
		limit_page_length=0,
	):
		p = patients.setdefault(
			row.name, {"patient": row.name, "patient_name": row.patient_name, "visits": 0, "covered": 0.0, "last_visit": None}
		)
		p.update({"mobile": row.mobile, "policy": row.insurance_policy_number, "member_id": row.insurance_member_id})

	totals = {
		"visits": len(rows),
		"patients": len(patients),
		"gross": round(sum(flt(r.consultation_price) - flt(r.discount_amount) for r in rows), 2),
		"covered": round(sum(flt(r.insurance_covered) for r in rows), 2),
		"patient_paid": round(sum(flt(r.amount_paid) for r in rows), 2),
		"this_month_covered": round(
			sum(flt(r.insurance_covered) for r in rows if r["appointment_date"][:7] == today()[:7]), 2
		),
	}
	totals["avg_covered_per_visit"] = round(totals["covered"] / totals["visits"], 2) if totals["visits"] else 0

	return {
		"company": info,
		"range": {"from": start, "to": end},
		"totals": totals,
		"monthly": [{"month": k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in sorted(months.items())],
		"patients": sorted(patients.values(), key=lambda x: (-x["visits"], x["patient_name"] or "")),
		"visits": rows[:500],
	}


@frappe.whitelist()
def active_companies() -> list[dict[str, Any]]:
	"""Lightweight list for pickers (booking, patient profile, payment)."""
	clinic = tenancy.require_clinic()
	return frappe.get_all(
		"Insurance Company",
		filters={"clinic": clinic, "is_active": 1},
		fields=["name", "company_name", "company_name_ar", "coverage_type", "coverage_percent", "coverage_amount", "requires_approval", "color"],
		order_by="company_name asc",
	)
