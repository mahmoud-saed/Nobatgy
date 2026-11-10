# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Phase 5 full smoke (Groups A–D). Run via::

	bench --site nobatgy.localhost execute nobatgy.patient_services.smoke_phase5.run
"""

from __future__ import annotations

import frappe

from nobatgy.api import family as family_api
from nobatgy.patient_services import family as family_svc
from nobatgy.patient_services import smoke_phase5_ab


def run() -> dict:
	frappe.set_user("Administrator")
	frappe.local.request = None

	results = smoke_phase5_ab.run()
	results.update(_run_family())
	results["final"] = "Phase 5 smoke passed (A–D)"
	return results


def _run_family() -> dict[str, str]:
	results: dict[str, str] = {}

	patients = frappe.get_all(
		"Patient",
		fields=["name", "patient_name", "mobile", "clinic", "family_account"],
		order_by="creation asc",
		limit_page_length=10,
	)
	assert len(patients) >= 1, "Need at least one patient"

	# Prefer two distinct patients without family links; create a child if needed.
	p1 = next((p for p in patients if not p.family_account), patients[0])
	if p1.family_account:
		family_svc.remove_patient_from_family(p1.family_account, p1.name)
		p1.family_account = None

	p2 = next((p for p in patients if p.name != p1.name and not p.family_account), None)
	if not p2:
		p2_doc = frappe.get_doc(
			{
				"doctype": "Patient",
				"first_name": "Smoke",
				"last_name": "Child",
				"mobile": p1.mobile or "01000000099",
				"clinic": p1.clinic,
				"sex": "Male",
				"whatsapp_consent": 0,
			}
		).insert(ignore_permissions=True)
		frappe.db.commit()
		p2 = frappe._dict(name=p2_doc.name, mobile=p2_doc.mobile, clinic=p2_doc.clinic)
	elif p2.family_account:
		family_svc.remove_patient_from_family(p2.family_account, p2.name)

	created = family_api.create_family_for_patient(
		patient=p1.name,
		family_title="Smoke Family",
		primary_mobile=p1.mobile or "01000000099",
		relationship="Self",
		clinic=p1.clinic,
	)
	family_name = created["family"]
	assert frappe.db.get_value("Patient", p1.name, "family_account") == family_name
	results["t12_create_sync"] = "ok"

	family_api.add_to_family(family_name, p2.name, "Son")
	assert frappe.db.get_value("Patient", p2.name, "family_account") == family_name
	results["t13_add_member"] = "ok"

	members = family_api.get_family_members(p1.name)
	assert len(members) >= 2
	assert all("patient_name" in m and "relationship" in m for m in members)
	# No clinical fields leaked
	forbidden = {"diagnosis", "attach", "clinical_note", "prescription", "national_id", "dob"}
	for m in members:
		assert not forbidden.intersection(m.keys())
	results["t14_members_api"] = "ok"

	# Dual membership blocked
	other = family_api.create_family_for_patient(
		patient=frappe.get_doc(
			{
				"doctype": "Patient",
				"first_name": "Smoke",
				"last_name": "Lone",
				"mobile": "01000000088",
				"clinic": p1.clinic,
				"sex": "Female",
				"whatsapp_consent": 0,
			}
		)
		.insert(ignore_permissions=True)
		.name,
		family_title="Other Smoke Family",
		primary_mobile="01000000088",
		relationship="Self",
		clinic=p1.clinic,
	)
	raised = False
	try:
		family_api.add_to_family(other["family"], p1.name, "Other")
	except Exception:
		raised = True
	assert raised, "Expected dual-membership block"
	results["t12_block_dual"] = "ok"

	family_api.remove_from_family(family_name, p2.name)
	assert not frappe.db.get_value("Patient", p2.name, "family_account")
	results["t13_remove_clears_link"] = "ok"

	results["t16_family"] = "ok"
	return results
