# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Doctor Phase A smoke checks. Run via::

	bench --site nobatgy.localhost execute nobatgy.api.smoke_doctor.run
"""

from __future__ import annotations

import frappe
from frappe.utils import today

from nobatgy.api.clinical import (
	get_consultation_context,
	get_visit_completion_status,
	list_patient_investigations,
)
from nobatgy.api.queue import get_doctor_board


def run() -> dict:
	"""Assert board/context/investigations/completion + patient role denial."""
	frappe.set_user("Administrator")
	results: dict[str, str] = {}

	# Prefer today's Inside appointment; fall back to any usable visit.
	inside = frappe.db.get_value(
		"Appointment",
		{"appointment_date": today(), "queue_status": "Inside"},
		"name",
		order_by="modified desc",
	)
	appt_name = inside or frappe.db.get_value(
		"Appointment",
		{"queue_status": ["not in", ["Cancelled", "No-show"]]},
		"name",
		order_by="modified desc",
	)
	assert appt_name, "No appointment fixture found"
	doc = frappe.get_doc("Appointment", appt_name)
	patient = doc.patient

	# --- A1/A5 board: completed + summary ---
	board = get_doctor_board()
	assert "completed" in board and isinstance(board["completed"], list), board
	assert "waiting" in board and "recent_notes" in board, board
	summary = board.get("summary") or {}
	for key in ("scheduled", "waiting", "inside", "done", "remaining"):
		assert key in summary, f"summary missing {key}: {summary}"
		assert isinstance(summary[key], int), summary
	assert summary["remaining"] >= 0
	assert summary["scheduled"] >= summary["done"]
	results["board"] = "ok"

	# --- A2 context (prefer Inside when available) ---
	ctx = get_consultation_context(appt_name)
	assert ctx["appointment"]["name"] == appt_name, ctx
	assert ctx["patient"]["name"] == patient, ctx
	assert "clinical_note" in ctx and "prescriptions" in ctx
	assert "investigation_count" in ctx and "family" in ctx
	for key in ("chief_complaint", "diagnosis", "raw_transcription", "handwriting_image"):
		note = ctx.get("clinical_note") or {}
		assert key not in note
	results["context"] = f"ok ({doc.queue_status})"

	# --- A3 investigations ---
	invs = list_patient_investigations(patient=patient, limit=10)
	assert isinstance(invs, list), invs
	if invs:
		row = invs[0]
		for key in ("title", "category", "source", "uploaded_on", "attach", "file_url", "notes"):
			assert key in row, f"investigation missing {key}"
		assert "review_status" not in row and "reviewed_by" not in row
	results["investigations"] = f"ok ({len(invs)})"

	# --- A4 completion status ---
	status = get_visit_completion_status(appt_name)
	assert status["appointment"] == appt_name, status
	assert "queue_status" in status
	assert isinstance(status["draft_notes"], list)
	assert isinstance(status["draft_prescriptions"], list)
	assert status["has_drafts"] == bool(status["draft_notes"] or status["draft_prescriptions"])
	results["completion"] = "ok"

	# --- Patient role denied on doctor APIs ---
	patient_user = frappe.db.get_value(
		"Has Role", {"role": "Nobatgy Patient", "parenttype": "User"}, "parent"
	)
	if patient_user and patient_user not in ("Administrator", "Guest"):
		frappe.set_user(patient_user)
		denied = 0
		for label, fn in (
			("board", lambda: get_doctor_board()),
			("context", lambda: get_consultation_context(appt_name)),
			("investigations", lambda: list_patient_investigations(patient=patient)),
			("completion", lambda: get_visit_completion_status(appt_name)),
		):
			try:
				fn()
			except frappe.PermissionError:
				denied += 1
			except Exception as exc:
				if "Permission" in type(exc).__name__ or "permitted" in str(exc).lower() or "Only" in str(exc):
					denied += 1
				else:
					frappe.set_user("Administrator")
					raise AssertionError(f"{label} unexpected error for patient: {exc}") from exc
		frappe.set_user("Administrator")
		assert denied == 4, f"Patient should be denied all doctor APIs (denied={denied})"
		results["permission"] = f"ok (denied for {patient_user})"
	else:
		results["permission"] = "skipped (no patient user)"

	frappe.set_user("Administrator")
	results["appointment"] = appt_name
	results["patient"] = patient
	return results
