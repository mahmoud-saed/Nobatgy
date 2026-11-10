# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Phase 5 Groups A+B smoke checks. Run via::

	bench --site nobatgy.localhost execute nobatgy.patient_services.smoke_phase5_ab.run
"""

from __future__ import annotations

import frappe
from frappe.utils import today

from nobatgy.api.queue import set_queue_status
from nobatgy.api.timeline import get_patient_timeline
from nobatgy.patient_services import queue_link, queue_status, upload_link


def run() -> dict:
	frappe.set_user("Administrator")
	frappe.local.request = None
	results: dict[str, str] = {}

	patient = frappe.db.get_value("Patient", {}, ["name", "clinic", "patient_name"], as_dict=True)
	doctor = frappe.db.get_value("Doctor", {}, "name")
	clinic = frappe.db.get_value("Clinic", {}, "name")
	ctype = frappe.db.get_value("Consultation Type", {}, ["name", "default_price"], as_dict=True)
	assert patient and doctor and clinic and ctype, "Missing Phase 1 fixtures"

	# Clear leftover Inside slots from prior smoke runs so single-inside rule does not block.
	for leftover in frappe.get_all(
		"Appointment",
		filters={"doctor": doctor, "appointment_date": today(), "queue_status": "Inside"},
		pluck="name",
	):
		frappe.db.set_value("Appointment", leftover, "queue_status", "Done", update_modified=False)
	frappe.db.commit()

	# --- T01–T05 queue ---
	appt = _new_appointment(patient.name, doctor, clinic, ctype, "15:30:00")
	token = frappe.db.get_value(
		"Queue View Link",
		{"appointment": appt.name, "revoked": 0},
		"token",
	)
	assert token, "Queue View Link not created on appointment insert"
	results["t01_link_on_insert"] = "ok"

	url = queue_link.public_queue_url(token)
	assert "/nobatgy_queue?token=" in url and token in url, url
	results["t02_public_url"] = "ok"

	# Second patient same doctor/day — privacy: status must not leak names
	other = frappe.db.get_value("Patient", {"name": ["!=", patient.name]}, "name")
	if not other:
		other = patient.name
	appt_b = _new_appointment(other, doctor, clinic, ctype, "15:45:00")
	set_queue_status(appt.name, "Waiting")
	set_queue_status(appt_b.name, "Waiting")

	status_a = queue_status.get_queue_status(token)
	assert status_a["status"] == "Waiting"
	assert status_a["ahead"] >= 0
	assert "patient" not in status_a
	# doctor_label is initials only (no peer PII)
	assert status_a["doctor_label"]
	assert patient.patient_name not in str(status_a.values())
	results["t03_guest_status_privacy"] = "ok"

	opened_before = frappe.db.get_value("Queue View Link", {"token": token}, "opened_count") or 0
	queue_status.get_queue_status(token)  # poll — must not bump
	opened_after = frappe.db.get_value("Queue View Link", {"token": token}, "opened_count") or 0
	assert opened_after == opened_before, (opened_before, opened_after)
	results["t04_poll_no_open_bump"] = "ok"

	set_queue_status(appt.name, "Inside")
	status_inside = queue_status.get_queue_status(token)
	assert status_inside["status"] == "Inside"
	assert status_inside["position"] == 1
	results["t05_inside_position"] = "ok"

	# --- T06–T11 investigations ---
	assert frappe.db.exists("DocType", "Patient Investigation")
	assert frappe.db.exists("DocType", "Investigation Upload Link")
	results["t06_doctypes"] = "ok"

	link = upload_link.create_upload_link(patient.name, clinic)
	assert link["token"] and link["url"] and "/nobatgy_upload?token=" in link["url"]
	results["t07_upload_link"] = "ok"

	# Guest-style submit (simulate multipart via request.files)
	from io import BytesIO

	from werkzeug.datastructures import FileStorage
	from werkzeug.test import EnvironBuilder
	from werkzeug.wrappers import Request

	# Minimal valid 1x1 PNG (avoids pypdf validation on fake PDF bytes).
	png_1x1 = (
		b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
		b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
		b"\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
	)
	fake = FileStorage(
		stream=BytesIO(png_1x1),
		filename="cbc_smoke.png",
		content_type="image/png",
	)
	builder = EnvironBuilder(
		path="/api/method/nobatgy.patient_services.upload_link.submit_investigation_upload",
		method="POST",
		base_url="http://nobatgy.localhost",
	)
	env = builder.get_environ()
	req = Request(env)
	req.files = {"file": fake}
	frappe.local.request = req
	frappe.set_user("Guest")
	try:
		uploaded = upload_link.submit_investigation_upload(
			token=link["token"],
			category="Laboratory",
			title="CBC Smoke",
		)
	finally:
		frappe.set_user("Administrator")
		frappe.local.request = None

	assert uploaded["name"]
	inv = frappe.get_doc("Patient Investigation", uploaded["name"])
	assert inv.source == "Patient Upload"
	assert inv.patient == patient.name
	assert inv.attach
	assert inv.category == "Laboratory"
	results["t08_guest_upload"] = "ok"

	clinic_inv = frappe.get_doc(
		{
			"doctype": "Patient Investigation",
			"title": "X-Ray Chest",
			"category": "Radiology",
			"patient": patient.name,
			"clinic": clinic,
			"source": "Clinic",
			"attach": "/files/smoke-xray.txt",
		}
	).insert(ignore_permissions=True)
	results["t09_clinic_investigation"] = "ok"

	timeline = get_patient_timeline(patient.name)
	inv_rows = [e for e in timeline if e["doctype"] == "Patient Investigation"]
	names = {e["name"] for e in inv_rows}
	assert inv.name in names and clinic_inv.name in names
	assert any(e.get("file_url") for e in inv_rows if e["name"] == inv.name)
	results["t10_timeline"] = "ok"

	link2 = upload_link.create_upload_link(patient.name, clinic)
	rev = upload_link.revoke_upload_links(patient.name)
	assert rev["revoked"] >= 1
	assert upload_link.validate_upload_token(link2["token"]) is None
	results["t11_revoke"] = "ok"

	results["final"] = "Phase 5 A+B smoke passed"
	return results


def _new_appointment(patient, doctor, clinic, ctype, time, on_date=None):
	doc = frappe.get_doc(
		{
			"doctype": "Appointment",
			"clinic": clinic,
			"patient": patient,
			"doctor": doctor,
			"appointment_date": on_date or today(),
			"appointment_time": time,
			"consultation_type": ctype.name,
			"consultation_price": ctype.default_price or 100,
			"queue_status": "Booked",
			"is_walk_in": 0,
		}
	).insert(ignore_permissions=True)
	frappe.db.commit()
	return doc
