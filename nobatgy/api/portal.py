# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Session context + patient portal helpers for the React SPA."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.utils import today


STAFF_ROLES = {
	"System Manager",
	"Nobatgy Clinic Admin",
	"Nobatgy Receptionist",
	"Nobatgy Doctor",
}


def _roles() -> list[str]:
	return list(frappe.get_roles(frappe.session.user))


def _linked_doctor() -> str | None:
	return frappe.db.get_value("Doctor", {"user": frappe.session.user}, "name")


def _linked_patient() -> dict[str, Any] | None:
	user = frappe.session.user
	if not user or user == "Guest":
		return None
	email = frappe.db.get_value("User", user, "email") or user
	name = frappe.db.get_value("Patient", {"email": email}, "name")
	if not name and email != user:
		name = frappe.db.get_value("Patient", {"email": user}, "name")
	if not name:
		return None
	row = frappe.db.get_value(
		"Patient",
		name,
		["name", "patient_name", "mobile", "clinic", "email"],
		as_dict=True,
	)
	return row


@frappe.whitelist()
def get_session_context() -> dict[str, Any]:
	"""Roles + linked doctor/patient + default home path for SPA shell."""
	roles = set(_roles())
	doctor = _linked_doctor()
	patient = _linked_patient()
	is_admin = bool(roles.intersection({"System Manager", "Nobatgy Clinic Admin"}))
	is_reception = "Nobatgy Receptionist" in roles or is_admin
	is_doctor = "Nobatgy Doctor" in roles or is_admin
	is_patient = "Nobatgy Patient" in roles and not is_reception and not is_doctor and not is_admin

	if is_patient:
		home = "/my"
		persona = "patient"
	elif is_reception and not is_doctor:
		home = "/reception"
		persona = "reception"
	elif is_doctor and not is_reception:
		home = "/doctor"
		persona = "doctor"
	elif is_admin:
		home = "/"
		persona = "admin"
	elif is_reception:
		home = "/reception"
		persona = "reception"
	elif is_doctor:
		home = "/doctor"
		persona = "doctor"
	else:
		home = "/"
		persona = "staff"

	return {
		"user": frappe.session.user,
		"roles": sorted(roles),
		"persona": persona,
		"home": home,
		"is_admin": is_admin,
		"is_reception": is_reception,
		"is_doctor": is_doctor,
		"is_patient": is_patient,
		"doctor": doctor,
		"patient": patient,
	}


@frappe.whitelist()
def get_my_visits(on_date: str | None = None) -> dict[str, Any]:
	"""Patient portal: today's (or selected) appointments for the linked patient."""
	patient = _linked_patient()
	if not patient:
		frappe.throw(_("No patient profile linked to your account"), frappe.PermissionError)

	on_date = on_date or today()
	rows = frappe.get_all(
		"Appointment",
		filters={"patient": patient["name"], "appointment_date": on_date},
		fields=[
			"name",
			"appointment_date",
			"appointment_time",
			"doctor",
			"queue_status",
			"queue_number",
			"consultation_type",
			"payment_status",
			"clinic",
		],
		order_by="appointment_time asc, creation asc",
		limit_page_length=50,
		ignore_permissions=True,
	)
	doctor_ids = list({r.doctor for r in rows if r.doctor})
	names = {
		d.name: d.doctor_name
		for d in frappe.get_all(
			"Doctor",
			filters={"name": ["in", doctor_ids]} if doctor_ids else {"name": ["in", [""]]},
			fields=["name", "doctor_name"],
		)
	}
	for row in rows:
		row["doctor_name"] = names.get(row.doctor)

	# Optional queue URL for waiting/inside/booked
	from nobatgy.patient_services.queue_link import ensure_queue_link_for_appointment, public_queue_url

	for row in rows:
		if row.queue_status in ("Booked", "Waiting", "Inside"):
			token = ensure_queue_link_for_appointment(row.name)
			row["queue_url"] = public_queue_url(token) if token else None
		else:
			row["queue_url"] = None

	return {"patient": patient, "date": on_date, "appointments": rows}
