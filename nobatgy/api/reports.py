# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Clinic dashboard + financial reports (always scoped to the active clinic)."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

import frappe
from frappe import _
from frappe.utils import add_days, cint, date_diff, flt, getdate, time_diff_in_seconds, today

from nobatgy import tenancy

MAX_RANGE_DAYS = 400


def _range(from_date: str | None, to_date: str | None, default_days: int = 29) -> tuple[str, str]:
	end = getdate(to_date or today())
	start = getdate(from_date) if from_date else getdate(add_days(end, -default_days))
	if start > end:
		start, end = end, start
	if date_diff(end, start) > MAX_RANGE_DAYS:
		frappe.throw(_("Please choose a range shorter than {0} days.").format(MAX_RANGE_DAYS))
	return str(start), str(end)


def _require_reports_access() -> str:
	return tenancy.require_clinic_role("Accountant", "Receptionist")


def _appointments(clinic: str, start: str, end: str, doctor: str | None = None) -> list[dict]:
	filters: dict[str, Any] = {"clinic": clinic, "appointment_date": ["between", [start, end]]}
	if doctor:
		filters["doctor"] = doctor
	return frappe.get_all(
		"Appointment",
		filters=filters,
		fields=[
			"name",
			"appointment_date",
			"doctor",
			"patient",
			"consultation_type",
			"consultation_type_name",
			"consultation_price",
			"discount_amount",
			"amount_due",
			"amount_paid",
			"payment_status",
			"payment_method",
			"queue_status",
			"is_walk_in",
			"arrival_time",
			"called_in_time",
			"completed_time",
		],
		limit_page_length=0,
	)


def _doctor_names(clinic: str) -> dict[str, str]:
	return {
		d.name: d.doctor_name
		for d in frappe.get_all("Doctor", filters={"clinic": clinic}, fields=["name", "doctor_name"])
	}


def _service_names(clinic: str) -> dict[str, dict]:
	return {
		s.name: s
		for s in frappe.get_all(
			"Consultation Type",
			filters={"clinic": clinic},
			fields=["name", "type_name", "type_name_ar"],
		)
	}


def _expenses(clinic: str, start: str, end: str) -> list[dict]:
	return frappe.get_all(
		"Clinic Expense",
		filters={"clinic": clinic, "expense_date": ["between", [start, end]]},
		fields=["name", "expense_date", "category", "amount", "payment_method", "description"],
		order_by="expense_date desc, creation desc",
		limit_page_length=0,
	)


def _wait_minutes(row) -> float | None:
	if row.arrival_time and row.called_in_time:
		seconds = time_diff_in_seconds(row.called_in_time, row.arrival_time)
		if 0 <= seconds < 12 * 3600:
			return seconds / 60.0
	return None


def _visit_minutes(row) -> float | None:
	if row.called_in_time and row.completed_time:
		seconds = time_diff_in_seconds(row.completed_time, row.called_in_time)
		if 0 <= seconds < 6 * 3600:
			return seconds / 60.0
	return None


def _avg(values: list[float]) -> float | None:
	return round(sum(values) / len(values), 1) if values else None


@frappe.whitelist()
def get_dashboard(from_date: str | None = None, to_date: str | None = None) -> dict[str, Any]:
	"""KPIs + trends for the clinic owner / front desk."""
	clinic = tenancy.require_clinic()
	role = tenancy.get_clinic_role()
	show_money = role in ("Owner", "Admin", "Accountant", "Receptionist")
	start, end = _range(from_date, to_date)
	on_date = today()

	rows = _appointments(clinic, start, end)
	today_rows = [r for r in rows if str(r.appointment_date) == on_date]
	if not (start <= on_date <= end):
		today_rows = _appointments(clinic, on_date, on_date)

	def status_counts(items):
		counts: dict[str, int] = defaultdict(int)
		for r in items:
			counts[r.queue_status or ""] += 1
		return counts

	tc = status_counts(today_rows)
	today_summary = {
		"total": sum(n for s, n in tc.items() if s != "Cancelled"),
		"booked": tc.get("Booked", 0),
		"waiting": tc.get("Waiting", 0),
		"inside": tc.get("Inside", 0),
		"done": tc.get("Done", 0),
		"no_show": tc.get("No-show", 0),
		"cancelled": tc.get("Cancelled", 0),
		"walk_ins": sum(1 for r in today_rows if r.is_walk_in),
		"collected": round(sum(flt(r.amount_paid) for r in today_rows), 2) if show_money else None,
		"outstanding": round(
			sum(
				flt(r.amount_due) - flt(r.amount_paid)
				for r in today_rows
				if r.queue_status not in ("Cancelled", "No-show")
			),
			2,
		)
		if show_money
		else None,
		"avg_wait_minutes": _avg([w for r in today_rows if (w := _wait_minutes(r)) is not None]),
	}

	active = [r for r in rows if r.queue_status != "Cancelled"]
	closed = [r for r in rows if r.queue_status in ("Done", "No-show")]
	no_shows = sum(1 for r in rows if r.queue_status == "No-show")

	series: dict[str, dict[str, float]] = {}
	cursor = getdate(start)
	while cursor <= getdate(end):
		series[str(cursor)] = {"visits": 0, "revenue": 0.0, "new_patients": 0}
		cursor = getdate(add_days(cursor, 1))
	for r in active:
		bucket = series.get(str(r.appointment_date))
		if bucket is not None:
			bucket["visits"] += 1
			bucket["revenue"] += flt(r.amount_paid)

	new_patients = frappe.get_all(
		"Patient",
		filters={"clinic": clinic, "creation": ["between", [f"{start} 00:00:00", f"{end} 23:59:59"]]},
		fields=["creation"],
		limit_page_length=0,
	)
	for p in new_patients:
		bucket = series.get(str(getdate(p.creation)))
		if bucket is not None:
			bucket["new_patients"] += 1

	doctor_names = _doctor_names(clinic)
	services = _service_names(clinic)
	by_doctor: dict[str, dict[str, Any]] = {}
	by_service: dict[str, dict[str, Any]] = {}
	by_method: dict[str, float] = defaultdict(float)
	for r in active:
		d = by_doctor.setdefault(
			r.doctor or "", {"doctor": r.doctor, "doctor_name": doctor_names.get(r.doctor, r.doctor), "visits": 0, "revenue": 0.0}
		)
		d["visits"] += 1
		d["revenue"] += flt(r.amount_paid)
		svc = services.get(r.consultation_type) or {}
		s = by_service.setdefault(
			r.consultation_type or "",
			{
				"service": r.consultation_type,
				"service_name": svc.get("type_name") or r.consultation_type_name or r.consultation_type,
				"service_name_ar": svc.get("type_name_ar"),
				"visits": 0,
				"revenue": 0.0,
			},
		)
		s["visits"] += 1
		s["revenue"] += flt(r.amount_paid)
		if flt(r.amount_paid):
			by_method[r.payment_method or "Cash"] += flt(r.amount_paid)

	revenue = sum(flt(r.amount_paid) for r in active)
	expenses = sum(flt(e.amount) for e in _expenses(clinic, start, end)) if show_money else None

	return {
		"clinic": clinic,
		"range": {"from": start, "to": end},
		"today": today_summary,
		"totals": {
			"visits": len(active),
			"completed": sum(1 for r in rows if r.queue_status == "Done"),
			"unique_patients": len({r.patient for r in active if r.patient}),
			"new_patients": len(new_patients),
			"no_show_rate": round(100.0 * no_shows / len(closed), 1) if closed else 0,
			"revenue": round(revenue, 2) if show_money else None,
			"expenses": round(expenses, 2) if expenses is not None else None,
			"net": round(revenue - (expenses or 0), 2) if show_money else None,
			"avg_ticket": round(revenue / len([r for r in active if flt(r.amount_paid)]), 2)
			if show_money and any(flt(r.amount_paid) for r in active)
			else 0,
			"avg_wait_minutes": _avg([w for r in rows if (w := _wait_minutes(r)) is not None]),
			"avg_visit_minutes": _avg([v for r in rows if (v := _visit_minutes(r)) is not None]),
		},
		"series": [{"date": d, **v} for d, v in series.items()],
		"by_doctor": sorted(by_doctor.values(), key=lambda x: -x["visits"]),
		"by_service": sorted(by_service.values(), key=lambda x: -x["visits"])[:8],
		"by_payment_method": [{"method": k, "amount": round(v, 2)} for k, v in by_method.items()]
		if show_money
		else [],
		"show_money": show_money,
	}


@frappe.whitelist()
def get_financial_report(
	from_date: str | None = None,
	to_date: str | None = None,
	doctor: str | None = None,
) -> dict[str, Any]:
	"""Daily revenue / discounts / collections / expenses with per-doctor and per-method splits."""
	clinic = _require_reports_access()
	start, end = _range(from_date, to_date, default_days=6)
	if doctor:
		tenancy.assert_same_clinic("Doctor", doctor, clinic)

	rows = [r for r in _appointments(clinic, start, end, doctor) if r.queue_status not in ("Cancelled",)]
	expenses = [] if doctor else _expenses(clinic, start, end)
	doctor_names = _doctor_names(clinic)

	days: dict[str, dict[str, float]] = {}
	for r in rows:
		key = str(r.appointment_date)
		d = days.setdefault(
			key, {"visits": 0, "gross": 0.0, "discounts": 0.0, "collected": 0.0, "outstanding": 0.0, "expenses": 0.0}
		)
		d["visits"] += 1
		d["gross"] += flt(r.consultation_price)
		d["discounts"] += flt(r.discount_amount)
		d["collected"] += flt(r.amount_paid)
		if r.queue_status != "No-show":
			d["outstanding"] += max(0.0, flt(r.amount_due) - flt(r.amount_paid))
	for e in expenses:
		key = str(e.expense_date)
		d = days.setdefault(
			key, {"visits": 0, "gross": 0.0, "discounts": 0.0, "collected": 0.0, "outstanding": 0.0, "expenses": 0.0}
		)
		d["expenses"] += flt(e.amount)

	daily = []
	for key in sorted(days.keys(), reverse=True):
		d = days[key]
		daily.append({"date": key, **{k: round(v, 2) for k, v in d.items()}, "net": round(d["collected"] - d["expenses"], 2)})

	by_doctor: dict[str, dict[str, Any]] = {}
	by_method: dict[str, float] = defaultdict(float)
	for r in rows:
		entry = by_doctor.setdefault(
			r.doctor or "",
			{"doctor": r.doctor, "doctor_name": doctor_names.get(r.doctor, r.doctor), "visits": 0, "collected": 0.0, "discounts": 0.0},
		)
		entry["visits"] += 1
		entry["collected"] += flt(r.amount_paid)
		entry["discounts"] += flt(r.discount_amount)
		if flt(r.amount_paid):
			by_method[r.payment_method or "Cash"] += flt(r.amount_paid)

	expense_by_category: dict[str, float] = defaultdict(float)
	for e in expenses:
		expense_by_category[e.category] += flt(e.amount)

	totals = {
		k: round(sum(d[k] for d in daily), 2)
		for k in ("visits", "gross", "discounts", "collected", "outstanding", "expenses", "net")
	}
	totals["visits"] = cint(totals["visits"])

	return {
		"range": {"from": start, "to": end},
		"totals": totals,
		"daily": daily,
		"by_doctor": sorted(by_doctor.values(), key=lambda x: -x["collected"]),
		"by_payment_method": [{"method": k, "amount": round(v, 2)} for k, v in by_method.items()],
		"expenses": expenses[:200],
		"expense_by_category": [{"category": k, "amount": round(v, 2)} for k, v in expense_by_category.items()],
	}


@frappe.whitelist()
def get_unpaid_visits(limit: int = 100) -> list[dict[str, Any]]:
	"""Visits with outstanding balances (for collection follow-up)."""
	clinic = _require_reports_access()
	rows = frappe.get_all(
		"Appointment",
		filters={
			"clinic": clinic,
			"payment_status": ["in", ["Unpaid", "Partial"]],
			"queue_status": ["in", ["Done", "Inside", "Waiting"]],
		},
		fields=[
			"name",
			"appointment_date",
			"patient",
			"patient_name",
			"patient_mobile",
			"doctor",
			"amount_due",
			"amount_paid",
			"payment_status",
			"queue_status",
		],
		order_by="appointment_date desc",
		limit_page_length=min(cint(limit) or 100, 500),
	)
	names = _doctor_names(clinic)
	for r in rows:
		r["doctor_name"] = names.get(r.doctor, r.doctor)
		r["balance"] = round(flt(r.amount_due) - flt(r.amount_paid), 2)
	return rows
