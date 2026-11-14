# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Seed demo users + today's clinic flow data for local SPA testing.

Run:
  bench --site nobatgy.localhost execute nobatgy.setup.seed_demo.run
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe.utils import add_to_date, get_datetime, now_datetime, today

DEMO_PASSWORD = "nobatgy123"

USERS = {
	"reception": {
		"email": "reception@nobatgy.local",
		"first_name": "Nour",
		"last_name": "Reception",
		"roles": ["Nobatgy Receptionist"],
		"user_type": "System User",
	},
	"doctor": {
		"email": "doctor@nobatgy.local",
		"first_name": "Sara",
		"last_name": "Hassan",
		"roles": ["Nobatgy Doctor"],
		"user_type": "System User",
	},
	"patient": {
		"email": "patient@nobatgy.local",
		"first_name": "Omar",
		"last_name": "Patient",
		"roles": ["Nobatgy Patient"],
		"user_type": "Website User",
	},
}


def run() -> dict[str, Any]:
	frappe.set_user("Administrator")
	clinic = _ensure_clinic()
	ctype = _ensure_consultation_type()
	_ensure_settings(clinic)
	users = {key: _ensure_user(**cfg) for key, cfg in USERS.items()}
	doctor = _ensure_doctor(clinic, users["doctor"])
	patients = _ensure_patients(clinic, users["patient"])
	board = _seed_today_board(clinic, doctor, ctype, patients)
	frappe.db.commit()
	return {
		"ok": True,
		"login_password": DEMO_PASSWORD,
		"accounts": {
			"reception": users["reception"],
			"doctor": users["doctor"],
			"patient": users["patient"],
		},
		"clinic": clinic,
		"doctor": doctor,
		"patients": patients,
		"today_appointments": board,
		"spa": "/frontend",
	}


def _ensure_clinic() -> str:
	name = frappe.db.get_value("Clinic", {"clinic_name": "Demo Clinic"}, "name") or frappe.db.exists(
		"Clinic", "Demo Clinic"
	)
	if name:
		return name
	doc = frappe.get_doc(
		{
			"doctype": "Clinic",
			"clinic_name": "Demo Clinic",
			"is_active": 1,
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


def _ensure_consultation_type() -> str:
	name = frappe.db.exists("Consultation Type", "General Consultation")
	if name:
		return name
	doc = frappe.get_doc(
		{
			"doctype": "Consultation Type",
			"type_name": "General Consultation",
			"default_price": 300,
			"is_active": 1,
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


def _ensure_settings(clinic: str) -> None:
	cs = frappe.get_single("Clinic Settings")
	cs.default_clinic = clinic
	cs.doctor_can_call_next = 1
	cs.reception_queue_alert_sound = 1
	cs.allow_multiple_inside = 0
	cs.save(ignore_permissions=True)


def _ensure_user(*, email: str, first_name: str, last_name: str, roles: list[str], user_type: str) -> str:
	if frappe.db.exists("User", email):
		user = frappe.get_doc("User", email)
		user.enabled = 1
		user.user_type = user_type
		user.send_welcome_email = 0
		user.save(ignore_permissions=True)
	else:
		user = frappe.get_doc(
			{
				"doctype": "User",
				"email": email,
				"first_name": first_name,
				"last_name": last_name,
				"enabled": 1,
				"user_type": user_type,
				"send_welcome_email": 0,
				"new_password": DEMO_PASSWORD,
			}
		)
		user.insert(ignore_permissions=True)

	# Reset password every seed so local demos stay predictable
	user.new_password = DEMO_PASSWORD
	user.save(ignore_permissions=True)

	existing = {r.role for r in user.roles}
	for role in roles:
		if role not in existing:
			user.append_roles(role)
	# Website users often need this for portal pages
	if user_type == "Website User" and "All" not in {r.role for r in user.roles}:
		pass
	user.save(ignore_permissions=True)
	return user.name


def _ensure_doctor(clinic: str, user: str) -> str:
	name = frappe.db.get_value("Doctor", {"user": user}, "name")
	if not name:
		name = frappe.db.get_value("Doctor", {"doctor_name": "Dr. Sara Hassan"}, "name")
	if name:
		doc = frappe.get_doc("Doctor", name)
		doc.user = user
		doc.email = user
		doc.clinic = clinic
		doc.status = "Active"
		doc.save(ignore_permissions=True)
		return doc.name

	doc = frappe.get_doc(
		{
			"doctype": "Doctor",
			"doctor_name": "Dr. Sara Hassan",
			"specialty": "Internal Medicine",
			"status": "Active",
			"clinic": clinic,
			"user": user,
			"email": user,
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


def _ensure_patients(clinic: str, patient_user: str) -> dict[str, str]:
	"""Create / refresh demo patients including the logged-in portal patient."""
	specs = [
		{
			"key": "portal",
			"first_name": "Omar",
			"last_name": "Farouk",
			"mobile": "01099990001",
			"email": patient_user,
			"dob": "1990-05-12",
			"history": "Seasonal allergic rhinitis; no chronic meds.",
		},
		{
			"key": "waiting",
			"first_name": "Mona",
			"last_name": "Said",
			"mobile": "01099990002",
			"email": None,
			"dob": "1985-11-03",
			"history": "Gestational diabetes history (resolved).",
		},
		{
			"key": "inside",
			"first_name": "Karim",
			"last_name": "Adel",
			"mobile": "01099990003",
			"email": None,
			"dob": "1978-02-20",
			"history": "Hypertension on amlodipine 5mg; occasional migraine.",
		},
		{
			"key": "booked",
			"first_name": "Hana",
			"last_name": "Youssef",
			"mobile": "01099990004",
			"email": None,
			"dob": "1995-08-14",
			"history": None,
		},
		{
			"key": "done",
			"first_name": "Yara",
			"last_name": "Nabil",
			"mobile": "01099990005",
			"email": None,
			"dob": "2001-01-30",
			"history": "Asthma — inhaler PRN.",
		},
	]
	out: dict[str, str] = {}
	for spec in specs:
		existing = None
		if spec["email"]:
			existing = frappe.db.get_value("Patient", {"email": spec["email"]}, "name")
		if not existing:
			existing = frappe.db.get_value("Patient", {"mobile": spec["mobile"]}, "name")
		payload = {
			"first_name": spec["first_name"],
			"last_name": spec["last_name"],
			"mobile": spec["mobile"],
			"email": spec["email"],
			"clinic": clinic,
			"sex": "Male" if spec["key"] in ("portal", "inside") else "Female",
			"status": "Active",
			"whatsapp_consent": 1,
			"dob": spec.get("dob"),
			"medical_history_summary": spec.get("history"),
		}
		if existing:
			doc = frappe.get_doc("Patient", existing)
			doc.update(payload)
			doc.save(ignore_permissions=True)
			out[spec["key"]] = doc.name
			continue

		doc = frappe.get_doc({"doctype": "Patient", **payload})
		doc.insert(ignore_permissions=True)
		out[spec["key"]] = doc.name
	return out


def _seed_today_board(clinic: str, doctor: str, ctype: str, patients: dict[str, str]) -> list[dict[str, str]]:
	"""Reset a clean demo board for today (does not delete historical smoke rows)."""
	# Cancel leftover noisy smoke appointments for today so boards are readable
	noise = frappe.get_all(
		"Appointment",
		filters={"appointment_date": today(), "doctor": doctor},
		fields=["name", "patient", "queue_status"],
		limit_page_length=200,
	)
	demo_patients = set(patients.values())
	for row in noise:
		if row.patient in demo_patients:
			continue
		# Soft-close unrelated smoke clutter on the board
		if row.queue_status not in ("Cancelled", "Done"):
			frappe.db.set_value("Appointment", row.name, "queue_status", "Cancelled", update_modified=False)

	plan = [
		("portal", "Waiting", "09:00:00", "Unpaid", 1),
		("waiting", "Waiting", "09:20:00", "Paid", 1),
		("inside", "Inside", "09:40:00", "Paid", 0),
		("booked", "Booked", "10:30:00", "Unpaid", 0),
		("done", "Done", "08:30:00", "Paid", 0),
		("portal", "Booked", "11:00:00", "Unpaid", 0),
	]

	created: list[dict[str, str]] = []
	# Remove previous demo appointments for these patients today to avoid duplicates on re-seed
	old = frappe.get_all(
		"Appointment",
		filters={"appointment_date": today(), "patient": ["in", list(demo_patients)]},
		pluck="name",
	)
	for name in old:
		for link in frappe.get_all("Queue View Link", filters={"appointment": name}, pluck="name"):
			frappe.delete_doc("Queue View Link", link, ignore_permissions=True, force=True)
		for note in frappe.get_all("Clinical Note", filters={"appointment": name}, pluck="name"):
			frappe.delete_doc("Clinical Note", note, ignore_permissions=True, force=True)
		for rx in frappe.get_all("Prescription", filters={"appointment": name}, pluck="name"):
			frappe.delete_doc("Prescription", rx, ignore_permissions=True, force=True)
		frappe.delete_doc("Appointment", name, ignore_permissions=True, force=True)

	now = now_datetime()
	for key, status, time, payment, walk_in in plan:
		doc = frappe.get_doc(
			{
				"doctype": "Appointment",
				"clinic": clinic,
				"patient": patients[key],
				"doctor": doctor,
				"consultation_type": ctype,
				"consultation_price": 300,
				"appointment_date": today(),
				"appointment_time": time,
				"queue_status": "Booked",
				"payment_status": payment,
				"is_walk_in": walk_in,
				"notes": f"Demo seed · {status}",
			}
		)
		doc.insert(ignore_permissions=True)
		# Apply target status via db after insert so link hooks still run
		updates: dict[str, Any] = {"queue_status": status}
		if status == "Waiting":
			updates["arrival_time"] = now
		if status == "Inside":
			updates["arrival_time"] = add_to_date(now, minutes=-25)
			updates["called_in_time"] = add_to_date(now, minutes=-5)
		if status == "Done":
			updates["arrival_time"] = add_to_date(now, minutes=-80)
			updates["called_in_time"] = add_to_date(now, minutes=-60)
			updates["completed_time"] = add_to_date(now, minutes=-30)
			updates["paid_on"] = now
		frappe.db.set_value("Appointment", doc.name, updates, update_modified=False)
		created.append({"name": doc.name, "patient": patients[key], "queue_status": status})

	# Clinical note + draft Rx for the Inside patient (doctor flow)
	inside_appt = next(a for a in created if a["queue_status"] == "Inside")
	existing_note = frappe.db.get_value("Clinical Note", {"appointment": inside_appt["name"]}, "name")
	if not existing_note:
		note = frappe.get_doc(
			{
				"doctype": "Clinical Note",
				"patient": inside_appt["patient"],
				"doctor": doctor,
				"clinic": clinic,
				"appointment": inside_appt["name"],
				"consultation_date": today(),
				"note_status": "Draft",
				"chief_complaint": "Headache for 2 days",
				"examination": "Alert, afebrile",
				"diagnosis": "Tension headache (demo)",
				"treatment_plan": "Rest, hydration, follow-up if worsens",
			}
		)
		note.insert(ignore_permissions=True)

	existing_rx = frappe.db.get_value("Prescription", {"appointment": inside_appt["name"]}, "name")
	if not existing_rx:
		# Empty Draft is allowed for consultation shell get-or-create flows
		rx = frappe.get_doc(
			{
				"doctype": "Prescription",
				"patient": inside_appt["patient"],
				"doctor": doctor,
				"clinic": clinic,
				"appointment": inside_appt["name"],
				"prescription_date": today(),
				"prescription_status": "Draft",
				"notes": "Demo draft — add medicines from the board",
			}
		)
		rx.insert(ignore_permissions=True)

	_seed_demo_investigations(clinic, patients["inside"])
	_seed_demo_family(patients)

	return created


def _seed_demo_investigations(clinic: str, patient: str) -> None:
	"""A couple of files so Investigations / Timeline tabs aren't empty."""
	specs = [
		("CBC (demo)", "Laboratory", "Clinic"),
		("Chest X-Ray (demo)", "Radiology", "Patient Upload"),
	]
	for title, category, source in specs:
		if frappe.db.exists("Patient Investigation", {"patient": patient, "title": title}):
			continue
		frappe.get_doc(
			{
				"doctype": "Patient Investigation",
				"title": title,
				"category": category,
				"patient": patient,
				"clinic": clinic,
				"source": source,
				"uploaded_on": now_datetime(),
				"uploaded_by": frappe.session.user,
				"notes": "Seeded for doctor workspace manual test",
				"attach": "/files/smoke-xray.txt" if category == "Radiology" else "/private/files/cbc_smoke.png",
			}
		).insert(ignore_permissions=True)


def _seed_demo_family(patients: dict[str, str]) -> None:
	"""Link inside patient with waiting patient as family (names-only overview)."""
	from nobatgy.patient_services import family as family_svc

	inside = patients.get("inside")
	waiting = patients.get("waiting")
	if not inside or not waiting:
		return

	family = frappe.db.get_value("Patient", inside, "family_account")
	if not family:
		try:
			res = family_svc.create_family_for_patient(
				inside,
				family_title="Adel Family (demo)",
				relationship="Self",
			)
			family = res.get("family")
		except Exception:
			family = frappe.db.get_value("Patient", inside, "family_account")

	if family and waiting:
		try:
			family_svc.add_patient_to_family(family, waiting, relationship="Spouse")
		except Exception:
			pass
