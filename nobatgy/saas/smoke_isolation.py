# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Cross-tenant isolation smoke test (run after seed_saas_demo).

  bench --site nobatgy.localhost execute nobatgy.saas.smoke_isolation.run
"""

from __future__ import annotations

from typing import Any, Callable

import frappe
from frappe.utils import today

from nobatgy import tenancy


def _as(user: str):
	frappe.set_user(user)
	tenancy.clear_request_cache()


def _expect_denied(label: str, fn: Callable, results: list) -> None:
	try:
		fn()
	except (frappe.PermissionError, frappe.DoesNotExistError, frappe.ValidationError) as e:
		results.append((label, "PASS", type(e).__name__))
		frappe.clear_messages()
		return
	results.append((label, "FAIL", "allowed"))


def run() -> dict[str, Any]:
	results: list[tuple[str, str, str]] = []
	clinic_a = "Demo Clinic"
	clinic_b = frappe.db.get_value("Clinic", {"clinic_owner": "yasmin@nobatgy.local"}, "name")
	patient_a = frappe.db.get_value("Patient", {"clinic": clinic_a}, "name")
	patient_b = frappe.db.get_value("Patient", {"clinic": clinic_b}, "name")
	appt_b = frappe.db.get_value("Appointment", {"clinic": clinic_b, "appointment_date": today()}, "name")
	doctor_b = frappe.db.get_value("Doctor", {"clinic": clinic_b}, "name")
	service_b = frappe.db.get_value("Consultation Type", {"clinic": clinic_b}, "name")

	def check(label: str, ok: bool, detail: str = "") -> None:
		results.append((label, "PASS" if ok else "FAIL", detail))

	for user, mine, other, other_patient, other_appt in (
		("reception@nobatgy.local", clinic_a, clinic_b, patient_b, appt_b),
		("kids.reception@nobatgy.local", clinic_b, clinic_a, patient_a, None),
		("owner@nobatgy.local", clinic_a, clinic_b, patient_b, appt_b),
		("doctor@nobatgy.local", clinic_a, clinic_b, patient_b, appt_b),
	):
		_as(user)
		check(f"{user}: active clinic", tenancy.get_active_clinic() == mine, str(tenancy.get_active_clinic()))

		for doctype in ("Patient", "Appointment", "Doctor", "Consultation Type", "Clinic", "Clinic Member", "Clinic Expense"):
			try:
				rows = frappe.get_list(doctype, fields=["name"], limit_page_length=0)
			except frappe.PermissionError:
				check(f"{user}: list {doctype}", True, "no read perm")
				continue
			names = [r.name for r in rows]
			if doctype == "Clinic":
				foreign = [n for n in names if n != mine]
			else:
				foreign = frappe.get_all(doctype, filters={"name": ["in", names or [""]], "clinic": ["!=", mine]}, pluck="name")
			check(f"{user}: list {doctype} only own", not foreign, f"{len(names)} rows, foreign={foreign[:3]}")

		check(
			f"{user}: has_permission foreign patient",
			not frappe.has_permission("Patient", "read", doc=other_patient),
		)

		from frappe.desk.search import search_link

		found = search_link("Patient", "", page_length=200) or []
		found_names = [r.get("value") if isinstance(r, dict) else r[0] for r in found]
		leak = frappe.get_all("Patient", filters={"name": ["in", found_names or [""]], "clinic": ["!=", mine]}, pluck="name")
		check(f"{user}: link search isolated", not leak, f"leak={leak[:3]}")

		from nobatgy.api import patient as patient_api

		if user != "doctor@nobatgy.local":
			hits = patient_api.search_patients("0109999")
			check(
				f"{user}: search_patients isolated",
				all(frappe.db.get_value("Patient", h.name, "clinic") == mine for h in hits),
				f"{len(hits)} hits",
			)
			_expect_denied(
				f"{user}: reception summary foreign patient",
				lambda p=other_patient: patient_api.get_patient_reception_summary(p),
				results,
			)
			from nobatgy.api import queue as queue_api

			board = queue_api.get_reception_board()
			check(f"{user}: reception board isolated", all(r.clinic == mine for r in board), f"{len(board)} rows")
			if other_appt:
				_expect_denied(
					f"{user}: set queue on foreign appointment",
					lambda a=other_appt: queue_api.set_queue_status(a, "Cancelled"),
					results,
				)
				_expect_denied(
					f"{user}: pay foreign appointment",
					lambda a=other_appt: queue_api.update_appointment_payment(a, payment_status="Paid"),
					results,
				)

		from nobatgy.api import timeline

		_expect_denied(
			f"{user}: timeline foreign patient",
			lambda p=other_patient: timeline.get_patient_timeline(p),
			results,
		)

		if user != "doctor@nobatgy.local":
			# Writes into another clinic
			_expect_denied(
				f"{user}: create patient in foreign clinic",
				lambda o=other: frappe.get_doc(
					{"doctype": "Patient", "first_name": "X", "mobile": "01055555555", "clinic": o}
				).insert(),
				results,
			)
			_expect_denied(
				f"{user}: book own patient with foreign doctor",
				lambda: frappe.get_doc(
					{
						"doctype": "Appointment",
						"patient": frappe.db.get_value("Patient", {"clinic": mine}, "name"),
						"doctor": doctor_b if mine != clinic_b else frappe.db.get_value("Doctor", {"clinic": clinic_a}, "name"),
						"consultation_type": service_b if mine != clinic_b else frappe.db.get_value("Consultation Type", {"clinic": clinic_a}, "name"),
						"appointment_date": today(),
					}
				).insert(),
				results,
			)
			_expect_denied(
				f"{user}: edit foreign patient via doc API",
				lambda p=other_patient: (lambda d: (d.set("last_name", "Hacked"), d.save()))(
					frappe.get_doc("Patient", p)
				),
				results,
			)

	# Clinic switching for a user in both clinics
	_as("Administrator")
	from nobatgy.api.saas import add_member

	_as("yasmin@nobatgy.local")
	try:
		add_member(full_name="Nour Reception", email="reception@nobatgy.local", role="Nurse")
	except frappe.ValidationError:
		frappe.clear_messages()
	_as("reception@nobatgy.local")
	before = set(frappe.get_roles())
	tenancy.set_active_clinic(clinic_b)
	_as("reception@nobatgy.local")
	check("switch: active clinic now B", tenancy.get_active_clinic() == clinic_b)
	check("switch: role Nurse in B", tenancy.get_clinic_role() == "Nurse")
	rows = frappe.get_list("Patient", fields=["name", "clinic"], limit_page_length=0)
	check("switch: sees only B patients", all(r.clinic == clinic_b for r in rows), f"{len(rows)} rows")
	tenancy.set_active_clinic(clinic_a)
	_as("reception@nobatgy.local")
	check("switch back: roles restored", set(frappe.get_roles()) == before, str(sorted(set(frappe.get_roles()) ^ before)))

	# Clean up the cross-membership so the demo stays simple
	_as("Administrator")
	member = frappe.db.get_value("Clinic Member", {"clinic": clinic_b, "user": "reception@nobatgy.local"}, "name")
	if member:
		frappe.delete_doc("Clinic Member", member, ignore_permissions=True)
	frappe.db.commit()

	fails = [r for r in results if r[1] == "FAIL"]
	for r in results:
		print(f"{r[1]:4} {r[0]} {r[2]}")
	print(f"\n{len(results) - len(fails)}/{len(results)} passed")
	frappe.db.rollback() if fails else None
	return {"passed": len(results) - len(fails), "failed": len(fails)}
