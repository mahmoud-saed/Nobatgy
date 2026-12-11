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
	name = frappe.db.get_value("Doctor", {"user": user, "clinic": clinic}, "name")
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
			"sex": "Male",
			"blood_group": "O+",
			"marital_status": "Married",
			"governorate": "Cairo",
			"preferred_language": "Arabic",
			"history": "Seasonal allergic rhinitis; no chronic meds.",
			"has_insurance": 1,
			"insurance_provider": "MetLife Egypt",
			"insurance_policy_number": "ML-44021",
			"insurance_member_id": "OMF-1990",
			"insurance_notes": "Copay 20% on labs.",
			"insurance_coverage_type": "Percent",
			"insurance_coverage_percent": 80,
		},
		{
			"key": "waiting",
			"first_name": "Mona",
			"last_name": "Said",
			"mobile": "01099990002",
			"email": "mona.said@example.com",
			"dob": "1985-11-03",
			"sex": "Female",
			"blood_group": "A+",
			"marital_status": "Married",
			"governorate": "Giza",
			"preferred_language": "Arabic",
			"history": "Gestational diabetes history (resolved). Prefers morning appointments.",
			"has_insurance": 1,
			"insurance_provider": "AXA Egypt",
			"insurance_policy_number": "AX-88210",
			"insurance_member_id": "MS-1985",
			"insurance_coverage_type": "Percent",
			"insurance_coverage_percent": 70,
		},
		{
			"key": "inside",
			"first_name": "Karim",
			"last_name": "Adel",
			"mobile": "01099990003",
			"email": "karim.adel@example.com",
			"dob": "1978-02-20",
			"sex": "Male",
			"blood_group": "B+",
			"marital_status": "Married",
			"governorate": "Cairo",
			"preferred_language": "Arabic",
			"history": "Hypertension on amlodipine 5mg; occasional migraine. NKDA.",
			"has_insurance": 0,
		},
		{
			"key": "booked",
			"first_name": "Hana",
			"last_name": "Youssef",
			"mobile": "01099990004",
			"email": "hana.youssef@example.com",
			"dob": "1995-08-14",
			"sex": "Female",
			"blood_group": "AB+",
			"marital_status": "Single",
			"governorate": "Alexandria",
			"preferred_language": "English",
			"history": "No known chronic conditions. Last check-up 2025.",
			"has_insurance": 1,
			"insurance_provider": "Allianz",
			"insurance_policy_number": "AL-11990",
			"insurance_member_id": "HY-1995",
			"insurance_coverage_type": "Fixed Amount",
			"insurance_coverage_amount": 200,
		},
		{
			"key": "done",
			"first_name": "Yara",
			"last_name": "Nabil",
			"mobile": "01099990005",
			"email": "yara.nabil@example.com",
			"dob": "2001-01-30",
			"sex": "Female",
			"blood_group": "O-",
			"marital_status": "Single",
			"governorate": "Cairo",
			"preferred_language": "Arabic",
			"history": "Asthma — inhaler PRN. Avoid NSAIDs.",
			"has_insurance": 0,
		},
	]
	out: dict[str, str] = {}
	for spec in specs:
		existing = None
		if spec["email"]:
			existing = frappe.db.get_value("Patient", {"email": spec["email"], "clinic": clinic}, "name")
		if not existing:
			existing = frappe.db.get_value("Patient", {"mobile": spec["mobile"], "clinic": clinic}, "name")
		payload = {
			"first_name": spec["first_name"],
			"last_name": spec["last_name"],
			"mobile": spec["mobile"],
			"email": spec["email"],
			"clinic": clinic,
			"sex": spec["sex"],
			"status": "Active",
			"whatsapp_consent": 1,
			"dob": spec.get("dob"),
			"blood_group": spec.get("blood_group"),
			"marital_status": spec.get("marital_status"),
			"governorate": spec.get("governorate"),
			"preferred_language": spec.get("preferred_language") or "Arabic",
			"medical_history_summary": spec.get("history"),
			"has_insurance": 1 if spec.get("has_insurance") else 0,
			"insurance_provider": spec.get("insurance_provider"),
			"insurance_policy_number": spec.get("insurance_policy_number"),
			"insurance_member_id": spec.get("insurance_member_id"),
			"insurance_notes": spec.get("insurance_notes"),
			"insurance_coverage_type": spec.get("insurance_coverage_type") or "Percent",
			"insurance_coverage_percent": spec.get("insurance_coverage_percent") or 0,
			"insurance_coverage_amount": spec.get("insurance_coverage_amount") or 0,
		}
		if existing:
			doc = frappe.get_doc("Patient", existing)
			doc.update(payload)
			if not doc.phones:
				doc.append(
					"phones",
					{"phone": spec["mobile"], "phone_type": "Mobile", "is_primary": 1},
				)
			doc.save(ignore_permissions=True)
			out[spec["key"]] = doc.name
			continue

		doc = frappe.get_doc(
			{
				"doctype": "Patient",
				**payload,
				"phones": [{"phone": spec["mobile"], "phone_type": "Mobile", "is_primary": 1}],
			}
		)
		doc.insert(ignore_permissions=True)
		out[spec["key"]] = doc.name

	# Enrich sparse walk-in style patients (e.g. PAT-0010 / asdfsa) so profile UI is testable
	_enrich_sparse_patients(clinic)
	_scrub_placeholder_copy()
	return out


def _realistic_history(first_name: str | None) -> str:
	raw = (first_name or "").strip()
	# Avoid echoing walk-in gibberish into clinical text
	name = raw[:1].upper() + raw[1:] if raw.isalpha() and len(raw) >= 2 else "Patient"
	return (
		f"{name} reports no chronic illnesses. No known drug allergies (NKDA). "
		"Last routine check-up within the past year. Prefers Arabic communication."
	)


def _scrub_placeholder_copy() -> None:
	"""Replace leftover seed/placeholder wording so local data feels like a live clinic."""
	for row in frappe.get_all(
		"Patient Investigation",
		fields=["name", "title", "notes"],
		limit_page_length=200,
	):
		updates: dict[str, Any] = {}
		title = row.title or ""
		notes = row.notes or ""
		if "(demo)" in title.lower():
			updates["title"] = title.replace(" (demo)", "").replace("(demo)", "").strip()
		if any(p in notes for p in ("Seeded for", "manual test", "SPA ")):
			updates["notes"] = "Clinic file on record."
		if updates:
			frappe.db.set_value("Patient Investigation", row.name, updates, update_modified=False)

	for row in frappe.get_all("Prescription", fields=["name", "notes"], limit_page_length=200):
		notes = row.notes or ""
		if any(p in notes for p in ("Demo draft", "Seeded for")):
			frappe.db.set_value(
				"Prescription",
				row.name,
				"notes",
				"Awaiting medicines from consultation.",
				update_modified=False,
			)

	for row in frappe.get_all("Clinical Note", fields=["name", "diagnosis"], limit_page_length=200):
		diagnosis = row.diagnosis or ""
		if "(demo)" in diagnosis.lower():
			frappe.db.set_value(
				"Clinical Note",
				row.name,
				"diagnosis",
				diagnosis.replace(" (demo)", "").replace("(demo)", "").strip(),
				update_modified=False,
			)

	for row in frappe.get_all("Family Account", fields=["name", "family_title"], limit_page_length=50):
		title = row.family_title or ""
		if "(demo)" in title.lower():
			frappe.db.set_value(
				"Family Account",
				row.name,
				"family_title",
				title.replace(" (demo)", "").replace("(demo)", "").strip(),
				update_modified=False,
			)


def _enrich_sparse_patients(clinic: str) -> None:
	"""Fill empty demographics on walk-in style patients with realistic clinic data."""
	rows = frappe.get_all(
		"Patient",
		filters={"status": "Active", "clinic": clinic},
		fields=[
			"name",
			"first_name",
			"sex",
			"dob",
			"email",
			"medical_history_summary",
			"mobile",
			"clinic",
			"insurance_notes",
			"insurance_provider",
			"insurance_policy_number",
			"insurance_member_id",
			"blood_group",
			"marital_status",
			"governorate",
			"preferred_language",
			"has_insurance",
		],
		limit_page_length=100,
	)
	placeholder_history = (
		"Demo backfill",
		"Created for SPA",
		"Seeded for local",
		"SPA profile testing",
	)
	placeholder_notes = ("Seeded for local", "local UI testing")

	for row in rows:
		# Skip fully seeded demo mobiles
		if str(row.mobile or "").startswith("0109999"):
			continue

		history = row.medical_history_summary or ""
		notes = row.insurance_notes or ""
		needs_history = (not history) or any(p in history for p in placeholder_history)
		needs_notes = (not notes) or any(p in notes for p in placeholder_notes)
		needs = (
			not row.sex
			or not row.dob
			or not row.email
			or needs_history
			or needs_notes
			or not row.clinic
			or not row.blood_group
		)
		if not needs:
			continue

		slug = (row.first_name or "patient").lower().replace(" ", ".")
		updates: dict[str, Any] = {
			"whatsapp_consent": 1,
			"blood_group": row.blood_group or "A+",
			"marital_status": row.marital_status or "Single",
			"governorate": row.governorate or "Cairo",
			"preferred_language": row.preferred_language or "Arabic",
		}
		if not row.sex:
			# Heuristic: common Arabic male first names
			male_names = {"mohamed", "mohammed", "ahmed", "omar", "karim", "ali", "hassan", "youssef"}
			updates["sex"] = "Male" if slug.split(".")[0] in male_names else "Female"
		if not row.dob:
			updates["dob"] = "1992-06-18"
		if not row.email or "@demo.nobatgy.local" in (row.email or "") or row.email.endswith(".local"):
			updates["email"] = f"{slug}@gmail.com"
		if needs_history:
			updates["medical_history_summary"] = _realistic_history(row.first_name)
		if not row.clinic:
			updates["clinic"] = clinic
		if not row.has_insurance:
			updates["has_insurance"] = 1
		updates["insurance_provider"] = row.insurance_provider or "Misr Insurance"
		updates["insurance_policy_number"] = row.insurance_policy_number or f"MI-{row.name[-4:]}"
		updates["insurance_member_id"] = row.insurance_member_id or row.name
		updates["insurance_coverage_type"] = "Percent"
		updates["insurance_coverage_percent"] = 80
		updates["insurance_coverage_amount"] = 0
		if needs_notes:
			updates["insurance_notes"] = "Outpatient coverage. 20% copay on investigations."

		frappe.db.set_value("Patient", row.name, updates, update_modified=True)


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
				"notes": f"Today’s visit · {status}",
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
				"diagnosis": "Tension-type headache",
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
				"notes": "Awaiting medicines from consultation.",
			}
		)
		rx.insert(ignore_permissions=True)

	_seed_demo_investigations(clinic, patients["inside"])
	_seed_demo_family(patients)

	return created


def _seed_demo_investigations(clinic: str, patient: str) -> None:
	"""A couple of files so Investigations / Timeline tabs aren't empty."""
	specs = [
		("Complete blood count", "Laboratory", "Clinic", "Routine pre-visit labs."),
		("Chest X-ray", "Radiology", "Patient Upload", "Patient brought prior film."),
	]
	for title, category, source, notes in specs:
		if frappe.db.exists("Patient Investigation", {"patient": patient, "title": title}):
			continue
		# Also skip legacy demo titles
		legacy = f"{title} (demo)" if "(demo)" not in title else None
		if legacy and frappe.db.exists("Patient Investigation", {"patient": patient, "title": legacy}):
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
				"notes": notes,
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
				family_title="Adel Family",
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
