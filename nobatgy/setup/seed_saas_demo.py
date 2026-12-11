# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Multi-tenant demo: two isolated clinics in one site.

Run:
  bench --site nobatgy.localhost execute nobatgy.setup.seed_saas_demo.run

Clinic A (Demo Clinic):   owner@nobatgy.local (Owner), doctor@…, reception@…
Clinic B (Pediatrics):    yasmin@nobatgy.local (Owner + doctor), kids.reception@nobatgy.local
Password for all: nobatgy123
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe.utils import add_days, add_to_date, now_datetime, today
from frappe.utils.password import update_password

from nobatgy import tenancy
from nobatgy.setup import seed_demo

PASSWORD = seed_demo.DEMO_PASSWORD


def _user(email: str, first: str, last: str) -> str:
	if not frappe.db.exists("User", email):
		frappe.get_doc(
			{
				"doctype": "User",
				"email": email,
				"first_name": first,
				"last_name": last,
				"enabled": 1,
				"user_type": "Website User",
				"send_welcome_email": 0,
			}
		).insert(ignore_permissions=True)
	update_password(email, PASSWORD)
	return email


def _member(clinic: str, user: str, role: str, doctor: str | None = None) -> None:
	name = frappe.db.get_value("Clinic Member", {"clinic": clinic, "user": user}, "name")
	if name:
		frappe.db.set_value("Clinic Member", name, {"role": role, "status": "Active", "doctor": doctor})
		return
	frappe.get_doc(
		{"doctype": "Clinic Member", "clinic": clinic, "user": user, "role": role, "doctor": doctor}
	).insert(ignore_permissions=True)


def run() -> dict[str, Any]:
	frappe.set_user("Administrator")
	base = seed_demo.run()
	clinic_a = base["clinic"]

	frappe.db.set_value(
		"Clinic",
		clinic_a,
		{
			"clinic_name_ar": "عيادة نوبتجي التجريبية",
			"specialty": "Internal Medicine",
			"phone": "01000000001",
			"governorate": "Cairo",
			"city": "Nasr City",
			"address": "12 Abbas El Akkad St.",
			"subscription_status": "Active",
			"plan": "Professional",
		},
	)
	owner_a = _user("owner@nobatgy.local", "Ahmed", "Mansour")
	_member(clinic_a, owner_a, "Owner")
	frappe.db.set_value("Clinic", clinic_a, "clinic_owner", owner_a)
	_member(clinic_a, base["accounts"]["reception"], "Receptionist")
	_member(clinic_a, base["accounts"]["doctor"], "Doctor", base["doctor"])

	# ---- Clinic B ----------------------------------------------------------------
	from nobatgy.api.saas import provision_clinic

	owner_b = _user("yasmin@nobatgy.local", "Yasmin", "Fathy")
	clinic_b = frappe.db.get_value("Clinic", {"clinic_owner": owner_b}, "name")
	if not clinic_b:
		res = provision_clinic(
			user=owner_b,
			owner_name="د. ياسمين فتحي",
			clinic_name="Dr. Yasmin Kids Clinic",
			clinic_name_ar="عيادة د. ياسمين لطب الأطفال",
			specialty="Pediatrics",
			mobile="01000000002",
			governorate="Giza",
			is_doctor=True,
			language="Arabic",
		)
		clinic_b = res["clinic"]
	frappe.db.set_value("Clinic", clinic_b, {"city": "Dokki", "address": "5 Tahrir St."})
	doctor_b = frappe.db.get_value("Doctor", {"clinic": clinic_b, "user": owner_b}, "name")

	reception_b = _user("kids.reception@nobatgy.local", "Mariam", "Ali")
	_member(clinic_b, reception_b, "Receptionist")

	service_b = frappe.db.get_value("Consultation Type", {"clinic": clinic_b, "type_name": "Consultation"}, "name")
	patients_b = []
	frappe.flags.nobatgy_skip_tenant_guard = True
	try:
		for first, last, mobile, sex, dob in (
			("Adam", "Khaled", "01099990002", "Male", "2019-03-11"),  # same mobile as a Clinic A patient
			("Laila", "Mostafa", "01188880001", "Female", "2021-07-02"),
			("Youssef", "Tamer", "01288880002", "Male", "2017-12-20"),
		):
			name = frappe.db.get_value("Patient", {"clinic": clinic_b, "mobile": mobile, "first_name": first}, "name")
			if not name:
				doc = frappe.get_doc(
					{
						"doctype": "Patient",
						"clinic": clinic_b,
						"first_name": first,
						"last_name": last,
						"mobile": mobile,
						"sex": sex,
						"dob": dob,
						"whatsapp_consent": 1,
						"preferred_language": "Arabic",
					}
				)
				doc.flags.ignore_duplicate_patient = True
				doc.insert(ignore_permissions=True)
				name = doc.name
			patients_b.append(name)

		if not frappe.db.exists("Appointment", {"clinic": clinic_b, "appointment_date": today()}):
			now = now_datetime()
			for idx, (patient, status, time, paid) in enumerate(
				(
					(patients_b[0], "Waiting", "17:00:00", "Paid"),
					(patients_b[1], "Booked", "17:30:00", "Unpaid"),
					(patients_b[2], "Done", "16:00:00", "Paid"),
				)
			):
				appt = frappe.get_doc(
					{
						"doctype": "Appointment",
						"clinic": clinic_b,
						"patient": patient,
						"doctor": doctor_b,
						"consultation_type": service_b,
						"appointment_date": today(),
						"appointment_time": time,
						"payment_status": paid,
					}
				)
				appt.insert(ignore_permissions=True)
				updates: dict[str, Any] = {"queue_status": status}
				if status in ("Waiting", "Done"):
					updates["arrival_time"] = add_to_date(now, minutes=-30 - idx * 10)
				if status == "Done":
					updates["called_in_time"] = add_to_date(now, minutes=-20)
					updates["completed_time"] = add_to_date(now, minutes=-5)
				frappe.db.set_value("Appointment", appt.name, updates, update_modified=False)

		# A few historical paid visits + expenses so dashboards have trends.
		for clinic, doctor, service, patients in (
			(clinic_b, doctor_b, service_b, patients_b),
		):
			if frappe.db.count("Appointment", {"clinic": clinic}) > 10:
				continue
			for day in range(1, 21):
				for j, patient in enumerate(patients[: 1 + day % 3]):
					appt = frappe.get_doc(
						{
							"doctype": "Appointment",
							"clinic": clinic,
							"patient": patient,
							"doctor": doctor,
							"consultation_type": service,
							"appointment_date": add_days(today(), -day),
							"appointment_time": f"{17 + j}:00:00",
							"payment_status": "Paid",
						}
					)
					appt.insert(ignore_permissions=True)
					frappe.db.set_value("Appointment", appt.name, "queue_status", "Done", update_modified=False)

		for clinic in (clinic_a, clinic_b):
			if frappe.db.count("Clinic Expense", {"clinic": clinic}):
				continue
			for days_ago, category, amount, desc in (
				(2, "Medical Supplies", 1200, "Gloves, syringes, tongue depressors"),
				(5, "Utilities", 850, "Electricity bill"),
				(9, "Salaries", 6000, "Assistant salary"),
			):
				frappe.get_doc(
					{
						"doctype": "Clinic Expense",
						"clinic": clinic,
						"expense_date": add_days(today(), -days_ago),
						"category": category,
						"amount": amount,
						"description": desc,
					}
				).insert(ignore_permissions=True)
	finally:
		frappe.flags.nobatgy_skip_tenant_guard = False

	for user in (owner_a, owner_b, reception_b, base["accounts"]["reception"], base["accounts"]["doctor"]):
		tenancy.clear_request_cache()
		tenancy.sync_user_roles(user)

	frappe.db.commit()
	return {
		"password": PASSWORD,
		"clinic_a": {"clinic": clinic_a, "users": [owner_a, base["accounts"]["doctor"], base["accounts"]["reception"]]},
		"clinic_b": {"clinic": clinic_b, "users": [owner_b, reception_b]},
	}
