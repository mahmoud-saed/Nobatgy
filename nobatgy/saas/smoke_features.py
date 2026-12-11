# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Smoke test for family / medicines / insurance / timeline features.

  bench --site nobatgy.localhost execute nobatgy.saas.smoke_features.run
Everything is rolled back at the end.
"""

from __future__ import annotations

import frappe
from frappe.utils import today

from nobatgy import tenancy


def _as(user: str) -> None:
	frappe.set_user(user)
	tenancy.clear_request_cache()


def run() -> dict:
	results: list[tuple[str, bool, str]] = []

	def check(label: str, ok: bool, detail: str = "") -> None:
		results.append((label, bool(ok), detail))

	# Services call frappe.db.commit(); neutralise it so the final rollback undoes everything.
	real_commit = frappe.db.commit
	frappe.db.commit = lambda *a, **k: None
	try:
		_as("reception@nobatgy.local")
		clinic = tenancy.get_active_clinic()
		from nobatgy.api import family, insurance, medicine, patient as patient_api, timeline

		head = frappe.get_doc(
			{"doctype": "Patient", "first_name": "Samir", "last_name": "Fawzy", "mobile": "01055501234", "sex": "Male"}
		).insert()
		check("patient created in active clinic", head.clinic == clinic)

		# ---- family: new person sharing the mobile
		res = family.add_family_member(
			head.name, "Son", new_member={"first_name": "Youssef", "sex": "Male", "dob": "2018-05-01"}
		)
		kid = res["patient"]
		kid_doc = frappe.get_doc("Patient", kid)
		check("family auto-created", bool(res["family"]))
		check("new member shares mobile + last name", kid_doc.mobile == head.mobile and kid_doc.last_name == "Fawzy", kid_doc.mobile)
		check("member listed with relationship", any(m["patient"] == kid and m["relationship"] == "Son" for m in res["members"]))

		# ---- family: existing patient
		wife = frappe.get_doc(
			{"doctype": "Patient", "first_name": "Rania", "last_name": "Adel", "mobile": "01055509876", "sex": "Female"}
		).insert()
		res2 = family.add_family_member(head.name, "Spouse", member=wife.name)
		check("existing patient added", any(m["patient"] == wife.name for m in res2["members"]))

		# shared mobile outside a family is still blocked
		try:
			frappe.get_doc({"doctype": "Patient", "first_name": "Stranger", "mobile": "01055501234"}).insert()
			check("shared mobile outside family blocked", False)
		except frappe.ValidationError:
			frappe.clear_messages()
			check("shared mobile outside family blocked", True)

		# ---- insurance billing
		company = frappe.get_doc(
			{"doctype": "Insurance Company", "company_name": "Smoke Health", "coverage_type": "Percent", "coverage_percent": 70}
		).insert()
		check("insurance company stamped to clinic", company.clinic == clinic)
		head.reload()
		head.has_insurance = 1
		head.insurance_company = company.name
		head.save()
		check("patient provider name fetched", head.insurance_provider == "Smoke Health", head.insurance_provider)

		doctor = frappe.db.get_value("Doctor", {"clinic": clinic}, "name")
		service = frappe.db.get_value("Consultation Type", {"clinic": clinic}, "name")
		appt = frappe.get_doc(
			{
				"doctype": "Appointment",
				"patient": head.name,
				"doctor": doctor,
				"consultation_type": service,
				"consultation_price": 400,
				"appointment_date": today(),
			}
		).insert()
		check("visit picks up company + Insurance method", appt.insurance_company == company.name and appt.payment_method == "Insurance", appt.payment_method)
		check("insurer share 70% of 400 = 280", abs(appt.insurance_covered - 280) < 0.01, str(appt.insurance_covered))
		check("patient owes 120", abs(appt.amount_due - 120) < 0.01, str(appt.amount_due))
		appt.payment_status = "Paid"
		appt.save()
		check("paid = patient share", abs(appt.amount_paid - 120) < 0.01, str(appt.amount_paid))

		rep = insurance.get_company_report(company.name)
		check("company report covered 280", abs(rep["totals"]["covered"] - 280) < 0.01, str(rep["totals"]))
		check("company report lists patient", any(p["patient"] == head.name for p in rep["patients"]))
		lst = insurance.list_companies()
		check("company list stats", any(c["name"] == company.name and c["visits"] == 1 for c in lst["companies"]))

		# ---- intake by reception
		from nobatgy.api import appointment as appt_api, clinical

		intake = appt_api.save_intake(
			appt.name,
			{"chief_complaint": "صداع وسخونية", "bp_systolic": 150, "bp_diastolic": 95, "pulse": 88, "temperature": 38.2, "weight": 80, "height": 175},
		)
		check("intake saved with BMI", intake["chief_complaint"] == "صداع وسخونية" and abs((intake["bmi"] or 0) - 26.1) < 0.1, str(intake["bmi"]))
		check("intake records who/when", intake["intake_by"] == "reception@nobatgy.local" and intake["intake_on"])
		try:
			appt_api.save_intake(appt.name, {"temperature": 60})
			check("impossible vitals rejected", False)
		except frappe.ValidationError:
			frappe.clear_messages()
			check("impossible vitals rejected", True)

		# ---- medicines (doctor)
		_as("doctor@nobatgy.local")
		med = medicine.save_medicine(
			{"brand_name": "Smokeprofen", "strength": "400 mg", "dosage_form": "Tablet", "default_dose": "1 tab", "default_frequency": "Twice daily", "default_duration": "5 days"}
		)
		check("medicine private to clinic", med["clinic"] == clinic)
		hits = medicine.search_medicines("Smokeprofen")
		check("search returns defaults", bool(hits) and hits[0]["default_dose"] == "1 tab")
		cat = frappe.db.get_value("Medicine", {"clinic": ["is", "not set"]}, "name")
		try:
			medicine.save_medicine({"brand_name": "Hack"}, name=cat)
			check("catalogue medicine not editable", False)
		except frappe.PermissionError:
			frappe.clear_messages()
			check("catalogue medicine not editable", True)
		page = medicine.list_medicines("clinic")
		check("clinic medicines list", any(r["name"] == med["name"] for r in page["rows"]))

		# ---- doctor: note gets complaint, prescription with tests, print payload
		ctx = clinical.get_consultation_context(appt.name)
		check("consultation context has intake", ctx["intake"]["bp_systolic"] == 150)
		note_name = clinical.get_or_create_note_for_appointment(appt.name)
		check("note copies chief complaint", frappe.db.get_value("Clinical Note", note_name, "chief_complaint") == "صداع وسخونية")
		rx_name = clinical.get_or_create_prescription_for_appointment(appt.name)
		rx = frappe.get_doc("Prescription", rx_name)
		rx.append("items", {"medicine": med["name"], "medicine_name": "Smokeprofen 400 mg", "dose": "1 tab", "frequency": "Twice daily", "duration": "5 days"})
		rx.append("investigations", {"investigation_type": "Laboratory", "test_name": "CBC", "urgent": 1})
		rx.append("investigations", {"investigation_type": "Radiology", "test_name": "Chest X-ray"})
		rx.append("investigations", {"investigation_type": "Laboratory", "test_name": "  "})
		rx.save()
		check("blank test rows dropped", len(rx.investigations) == 2, str(len(rx.investigations)))
		pr = clinical.get_prescription_print(rx_name)
		check("print payload complete", pr["clinic"]["clinic_name"] and pr["doctor"] and len(pr["items"]) == 1 and len(pr["investigations"]) == 2)

		# ---- timeline
		tl = timeline.get_patient_timeline(head.name)
		visit = next((e for e in tl if e["kind"] == "visit"), None)
		check("timeline visit enriched", bool(visit) and visit["details"]["insurance_covered"] == 280 and visit["doctor_name"], str(visit and visit["details"]))

		summary = patient_api.get_patient_reception_summary(head.name)
		check("summary stats present", "stats" in summary and summary["recent_appointments"][0].get("doctor_name"))

		# ---- isolation for new doctypes
		_as("kids.reception@nobatgy.local")
		try:
			insurance.get_company_report(company.name)
			check("other clinic cannot read company report", False)
		except (frappe.PermissionError, frappe.DoesNotExistError):
			frappe.clear_messages()
			check("other clinic cannot read company report", True)
		try:
			family.add_family_member(head.name, "Son", new_member={"first_name": "X"})
			check("other clinic cannot add family", False)
		except (frappe.PermissionError, frappe.DoesNotExistError):
			frappe.clear_messages()
			check("other clinic cannot add family", True)
		check("other clinic cannot see medicine", not medicine.search_medicines("Smokeprofen"))
		for label, fn in (
			("other clinic cannot save intake", lambda: appt_api.save_intake(appt.name, {"pulse": 70})),
			("other clinic cannot print rx", lambda: clinical.get_prescription_print(rx_name)),
		):
			try:
				fn()
				check(label, False)
			except (frappe.PermissionError, frappe.DoesNotExistError):
				frappe.clear_messages()
				check(label, True)
		check("other clinic company list empty", not any(c["name"] == company.name for c in insurance.list_companies()["companies"]))
	finally:
		frappe.db.rollback()
		frappe.db.commit = real_commit
		frappe.set_user("Administrator")

	for label, ok, detail in results:
		print(f"{'PASS' if ok else 'FAIL'} {label} {detail if not ok else ''}")
	passed = sum(1 for r in results if r[1])
	print(f"\n{passed}/{len(results)} passed")
	return {"passed": passed, "failed": len(results) - passed}
