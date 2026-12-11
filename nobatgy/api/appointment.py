# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Appointment update / conflict helpers for reception."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import cint, get_timedelta

from nobatgy import tenancy

DEFAULT_DURATION_MINUTES = 30
INACTIVE_QUEUE = ("Cancelled", "No-show")


def _require_reception() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection({"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin"}):
		frappe.throw(_("Only reception staff can update appointments"), frappe.PermissionError)
	tenancy.require_clinic()


def _duration_minutes(consultation_type: str | None) -> int:
	if not consultation_type:
		return DEFAULT_DURATION_MINUTES
	mins = frappe.db.get_value("Consultation Type", consultation_type, "duration_minutes")
	return cint(mins) or DEFAULT_DURATION_MINUTES


def _time_to_minutes(value) -> int | None:
	td = get_timedelta(value)
	if td is None:
		return None
	return int(td.total_seconds() // 60)


@frappe.whitelist()
def check_appointment_conflicts(
	doctor: str,
	appointment_date: str,
	appointment_time: str,
	consultation_type: str | None = None,
	exclude_appointment: str | None = None,
) -> list[dict]:
	"""Return same-doctor/date appointments whose time windows overlap."""
	if not doctor or not appointment_date or appointment_time in (None, ""):
		return []
	clinic = tenancy.require_clinic()
	tenancy.assert_same_clinic("Doctor", doctor, clinic)

	start = _time_to_minutes(appointment_time)
	if start is None:
		return []
	end = start + _duration_minutes(consultation_type)

	filters: dict = {
		"clinic": clinic,
		"doctor": doctor,
		"appointment_date": appointment_date,
		"queue_status": ["not in", list(INACTIVE_QUEUE)],
	}
	if exclude_appointment:
		filters["name"] = ["!=", exclude_appointment]

	rows = frappe.get_all(
		"Appointment",
		filters=filters,
		fields=[
			"name",
			"patient",
			"patient_name",
			"appointment_time",
			"consultation_type",
			"consultation_type_name",
			"queue_status",
			"queue_number",
		],
		order_by="appointment_time asc",
		limit_page_length=200,
	)

	conflicts: list[dict] = []
	for row in rows:
		other_start = _time_to_minutes(row.appointment_time)
		if other_start is None:
			continue
		other_end = other_start + _duration_minutes(row.consultation_type)
		if start < other_end and end > other_start:
			conflicts.append(row)
	return conflicts


@frappe.whitelist()
def update_appointment(
	appointment: str,
	doctor: str | None = None,
	appointment_date: str | None = None,
	appointment_time: str | None = None,
	consultation_type: str | None = None,
	consultation_price: float | None = None,
	notes: str | None = None,
	notify_patient: int | str | None = 0,
	force: int | str | None = 0,
) -> dict:
	"""Reception edit/reschedule. Returns conflicts unless force=1."""
	_require_reception()
	doc = tenancy.get_tenant_doc("Appointment", appointment)

	old_doctor = doc.doctor
	old_date = str(doc.appointment_date) if doc.appointment_date else None
	old_time = str(doc.appointment_time) if doc.appointment_time else None
	old_type = doc.consultation_type

	if doctor is not None:
		doc.doctor = doctor
	if appointment_date is not None:
		doc.appointment_date = appointment_date
	if appointment_time is not None:
		doc.appointment_time = appointment_time
	if notes is not None:
		doc.notes = notes

	type_changed = consultation_type is not None and consultation_type != old_type
	if consultation_type is not None:
		doc.consultation_type = consultation_type

	if consultation_price is not None:
		doc.consultation_price = consultation_price
	elif type_changed:
		doc.consultation_price = frappe.db.get_value(
			"Consultation Type", doc.consultation_type, "default_price"
		)

	schedule_changed = (
		doc.doctor != old_doctor
		or str(doc.appointment_date) != old_date
		or str(doc.appointment_time) != old_time
		or type_changed
	)

	conflicts: list[dict] = []
	if schedule_changed:
		conflicts = check_appointment_conflicts(
			doctor=doc.doctor,
			appointment_date=str(doc.appointment_date),
			appointment_time=str(doc.appointment_time),
			consultation_type=doc.consultation_type,
			exclude_appointment=doc.name,
		)
		if conflicts and not cint(force):
			return {"saved": False, "name": doc.name, "conflicts": conflicts}

	doc.save()

	notified = False
	if schedule_changed and cint(notify_patient):
		from nobatgy.messaging.hooks import notify_booking_confirmation

		notify_booking_confirmation(doc)
		notified = True

	return {
		"saved": True,
		"name": doc.name,
		"conflicts": conflicts,
		"notified": notified,
		"doctor": doc.doctor,
		"appointment_date": str(doc.appointment_date) if doc.appointment_date else None,
		"appointment_time": str(doc.appointment_time) if doc.appointment_time else None,
		"consultation_type": doc.consultation_type,
		"consultation_price": doc.consultation_price,
		"notes": doc.notes,
		"queue_status": doc.queue_status,
	}


INTAKE_FIELDS = (
	"chief_complaint",
	"intake_notes",
	"bp_systolic",
	"bp_diastolic",
	"pulse",
	"respiratory_rate",
	"temperature",
	"spo2",
	"blood_sugar",
	"weight",
	"height",
)


@frappe.whitelist(methods=["POST"])
def save_intake(appointment: str, values: dict | str) -> dict:
	"""Reception / nurse (or the doctor) records the chief complaint and vitals before the consultation."""
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin", "Nobatgy Doctor"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	doc = tenancy.get_tenant_doc("Appointment", appointment)
	values = frappe.parse_json(values) if isinstance(values, str) else (values or {})
	for key in INTAKE_FIELDS:
		if key in values:
			value = values[key]
			doc.set(key, None if value in ("", None) else value)
	_validate_vitals(doc)
	doc.save()

	# Keep a draft note's complaint in step so timelines / opinions show it.
	note = frappe.db.get_value("Clinical Note", {"appointment": doc.name, "note_status": "Draft"}, "name")
	if note and "chief_complaint" in values:
		frappe.db.set_value("Clinical Note", note, "chief_complaint", doc.chief_complaint)
	return intake_payload(doc)


def _validate_vitals(doc) -> None:
	ranges = {
		"bp_systolic": (50, 260),
		"bp_diastolic": (30, 160),
		"pulse": (20, 250),
		"respiratory_rate": (5, 80),
		"temperature": (30, 45),
		"spo2": (50, 100),
		"blood_sugar": (20, 900),
		"weight": (0.5, 400),
		"height": (30, 250),
	}
	for field, (lo, hi) in ranges.items():
		value = doc.get(field)
		if value in (None, "", 0):
			continue
		if not lo <= float(value) <= hi:
			frappe.throw(_("{0} looks wrong: {1}").format(_(doc.meta.get_label(field)), value))


def intake_payload(doc) -> dict:
	out = {f: doc.get(f) for f in INTAKE_FIELDS}
	out.update(
		{
			"bmi": doc.get("bmi"),
			"intake_by": doc.get("intake_by"),
			"intake_by_name": frappe.db.get_value("User", doc.intake_by, "full_name") if doc.get("intake_by") else None,
			"intake_on": str(doc.intake_on) if doc.get("intake_on") else None,
			"notes": doc.get("notes"),
		}
	)
	return out
