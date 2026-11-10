# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Reception-controlled queue APIs (FR-01, FR-03, FR-06)."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import now_datetime, today

QUEUE_STATUSES = ("Booked", "Waiting", "Inside", "Done", "Cancelled", "No-show")
ALLOWED_TRANSITIONS = {
	"Booked": {"Waiting", "Cancelled", "No-show"},
	"Waiting": {"Inside", "Cancelled", "No-show", "Booked"},
	"Inside": {"Done", "Waiting", "Cancelled"},
	# Undo paths for reception mistakes / quick corrections.
	"Done": {"Inside"},
	"Cancelled": {"Booked"},
	"No-show": {"Waiting", "Booked"},
}


def _require_reception() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection({"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin"}):
		frappe.throw(_("Only reception staff can change the patient queue"), frappe.PermissionError)


def _doctor_for_user() -> str | None:
	return frappe.db.get_value("Doctor", {"user": frappe.session.user, "status": "Active"}, "name")


@frappe.whitelist()
def get_reception_board(doctor: str | None = None, on_date: str | None = None) -> list[dict]:
	"""Daily reception dashboard rows for the given date (default today)."""
	on_date = on_date or today()
	filters: dict = {"appointment_date": on_date}
	if doctor:
		filters["doctor"] = doctor

	rows = frappe.get_all(
		"Appointment",
		filters=filters,
		fields=[
			"name",
			"patient",
			"patient_name",
			"patient_mobile",
			"doctor",
			"appointment_date",
			"appointment_time",
			"consultation_type",
			"consultation_price",
			"queue_status",
			"arrival_time",
			"queue_number",
			"is_walk_in",
			"clinic",
		],
		order_by="appointment_time asc, queue_number asc, creation asc",
		limit_page_length=500,
	)

	doctor_ids = list({r.doctor for r in rows if r.doctor})
	doctor_names = {
		d.name: d.doctor_name
		for d in frappe.get_all(
			"Doctor",
			filters={"name": ["in", doctor_ids]} if doctor_ids else {"name": ["in", [""]]},
			fields=["name", "doctor_name"],
		)
	}
	for row in rows:
		row["doctor_name"] = doctor_names.get(row.doctor)
	return rows


@frappe.whitelist()
def set_queue_status(appointment: str, queue_status: str) -> dict:
	"""Move an appointment through reception-controlled queue states."""
	_require_reception()
	if queue_status not in QUEUE_STATUSES:
		frappe.throw(_("Invalid queue status: {0}").format(queue_status))

	doc = frappe.get_doc("Appointment", appointment)
	current = doc.queue_status
	allowed = ALLOWED_TRANSITIONS.get(current, set())
	if queue_status != current and queue_status not in allowed:
		frappe.throw(_("Cannot move from {0} to {1}").format(current, queue_status))

	if queue_status == "Inside":
		_ensure_single_inside(doc)

	doc.queue_status = queue_status
	now = now_datetime()
	if queue_status == "Waiting" and not doc.arrival_time:
		doc.arrival_time = now
	if queue_status == "Inside":
		doc.called_in_time = now
		# Undo Done → Inside
		doc.completed_time = None
	if queue_status == "Done":
		doc.completed_time = now
	if queue_status == "Booked":
		# Undo arrival / no-show / cancel back to not-arrived
		doc.arrival_time = None
		doc.called_in_time = None
		doc.completed_time = None
	if queue_status == "Waiting" and current in ("Inside", "No-show", "Done"):
		doc.called_in_time = None
		doc.completed_time = None

	doc.save()

	if queue_status == "Waiting":
		from nobatgy.patient_services.queue_link import on_appointment_waiting

		on_appointment_waiting(doc.name)

	if queue_status == "No-show":
		from nobatgy.messaging.hooks import on_appointment_no_show

		on_appointment_no_show(doc.name)

	return {"name": doc.name, "queue_status": doc.queue_status}


def _ensure_single_inside(doc) -> None:
	allow_multiple = frappe.db.get_single_value("Clinic Settings", "allow_multiple_inside")
	if allow_multiple:
		return

	existing = frappe.get_all(
		"Appointment",
		filters={
			"doctor": doc.doctor,
			"appointment_date": doc.appointment_date,
			"queue_status": "Inside",
			"name": ["!=", doc.name],
		},
		pluck="name",
		limit_page_length=1,
	)
	if existing:
		frappe.throw(
			_(
				"Doctor already has patient {0} Inside. Finish that visit first, or enable multiple Inside in Clinic Settings."
			).format(existing[0])
		)


@frappe.whitelist()
def get_doctor_board() -> dict:
	"""Current Inside patient + waiting list for the logged-in doctor."""
	doctor = _doctor_for_user()
	roles = set(frappe.get_roles())
	if not doctor and not roles.intersection({"System Manager", "Nobatgy Clinic Admin"}):
		frappe.throw(_("No Doctor profile linked to your user"), frappe.PermissionError)

	filters_base: dict = {"appointment_date": today()}
	if doctor:
		filters_base["doctor"] = doctor

	current = frappe.get_all(
		"Appointment",
		filters={**filters_base, "queue_status": "Inside"},
		fields=[
			"name",
			"patient",
			"patient_name",
			"patient_mobile",
			"consultation_type",
			"consultation_price",
			"queue_number",
			"doctor",
			"clinic",
		],
		limit_page_length=1,
	)

	waiting = frappe.get_all(
		"Appointment",
		filters={**filters_base, "queue_status": "Waiting"},
		fields=["name", "patient", "patient_name", "queue_number", "appointment_time"],
		order_by="queue_number asc, creation asc",
		limit_page_length=50,
	)

	note_filters: dict = {}
	if doctor:
		note_filters["doctor"] = doctor
	recent_notes = frappe.get_all(
		"Clinical Note",
		filters=note_filters,
		fields=["name", "patient_name", "note_status", "consultation_date"],
		order_by="modified desc",
		limit_page_length=10,
	)

	return {
		"doctor": doctor,
		"current": current[0] if current else None,
		"waiting": waiting,
		"recent_notes": recent_notes,
	}
