# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Reception Phase A smoke checks. Run via::

	bench --site nobatgy.localhost execute nobatgy.api.smoke_reception.run
"""

from __future__ import annotations

import frappe
from frappe.utils import flt

from nobatgy.api.appointment import check_appointment_conflicts, update_appointment
from nobatgy.api.messaging import resend_appointment_message
from nobatgy.api.patient import get_patient_reception_summary
from nobatgy.api.queue import get_reception_board, update_appointment_payment


def run() -> dict:
	"""Assert board/payment/conflict/resend/summary paths. Restores payment fields."""
	frappe.set_user("Administrator")
	results: dict[str, str] = {}

	appt_name = frappe.db.get_value(
		"Appointment",
		{"queue_status": ["not in", ["Cancelled", "No-show"]]},
		"name",
		order_by="modified desc",
	)
	assert appt_name, "No appointment fixture found"
	doc = frappe.get_doc("Appointment", appt_name)
	patient = doc.patient

	# --- A1 board enrichment ---
	rows = get_reception_board(on_date=str(doc.appointment_date))
	row = next((r for r in rows if r.name == appt_name), None)
	assert row, f"Appointment {appt_name} missing from board"
	for key in (
		"notes",
		"patient_confirmation",
		"discount_percent",
		"amount_paid",
		"last_wa_status",
		"last_wa_event",
	):
		assert key in row, f"board missing {key}"
	results["board"] = "ok"

	# --- A2 payment Partial / Paid ---
	original = {
		"payment_status": doc.payment_status,
		"amount_paid": flt(doc.amount_paid),
		"discount_percent": flt(doc.discount_percent),
		"discount_amount": flt(doc.discount_amount),
	}
	due = flt(doc.amount_due) or flt(doc.consultation_price) or 100
	partial_amt = min(50.0, due) if due else 0.0

	partial = update_appointment_payment(appointment=appt_name, amount_paid=partial_amt)
	assert partial["payment_status"] == "Partial", partial
	assert flt(partial["amount_paid"]) == partial_amt, partial

	paid = update_appointment_payment(appointment=appt_name, payment_status="Paid")
	assert paid["payment_status"] == "Paid", paid
	assert flt(paid["amount_paid"]) == flt(paid["amount_due"]), paid
	assert paid["paid_on"], paid

	update_appointment_payment(
		appointment=appt_name,
		payment_status=original["payment_status"],
		amount_paid=original["amount_paid"],
		discount_percent=original["discount_percent"],
		discount_amount=original["discount_amount"],
	)
	results["payment"] = "ok"

	# --- A3 conflicts + force ---
	conflicts_self = check_appointment_conflicts(
		doctor=doc.doctor,
		appointment_date=str(doc.appointment_date),
		appointment_time=str(doc.appointment_time),
		consultation_type=doc.consultation_type,
		exclude_appointment=doc.name,
	)
	assert isinstance(conflicts_self, list), conflicts_self

	peer = frappe.db.get_value(
		"Appointment",
		{
			"doctor": doc.doctor,
			"appointment_date": doc.appointment_date,
			"name": ["!=", doc.name],
			"queue_status": ["not in", ["Cancelled", "No-show"]],
		},
		["name", "appointment_time"],
		as_dict=True,
	)
	if peer:
		blocked = update_appointment(
			appointment=doc.name,
			appointment_time=str(peer.appointment_time),
			force=0,
		)
		assert blocked.get("saved") is False, blocked
		assert blocked.get("conflicts"), blocked

		forced = update_appointment(
			appointment=doc.name,
			appointment_time=str(peer.appointment_time),
			force=1,
		)
		assert forced.get("saved") is True, forced
		update_appointment(
			appointment=doc.name,
			appointment_time=str(doc.appointment_time),
			force=1,
		)
		results["conflict"] = "ok"
	else:
		results["conflict"] = "skipped (no peer slot)"

	# --- A4 resend ---
	resend = resend_appointment_message(appointment=appt_name, event_type="booking_confirmation")
	assert resend.get("log"), resend
	assert "queued" in resend, resend
	results["resend"] = f"ok ({resend.get('status')})"

	# --- A5 summary + permissions ---
	summary = get_patient_reception_summary(patient)
	assert summary.get("contact", {}).get("name") == patient, summary
	assert "family" in summary and "recent_appointments" in summary
	assert "upcoming_appointments" in summary and "outstanding_payments" in summary
	for key in summary["contact"].keys():
		assert key not in {"chief_complaint", "diagnosis", "raw_transcription"}
	results["summary"] = "ok"

	# Patient role denied
	patient_user = frappe.db.get_value(
		"Has Role", {"role": "Nobatgy Patient", "parenttype": "User"}, "parent"
	)
	if patient_user and patient_user not in ("Administrator", "Guest"):
		frappe.set_user(patient_user)
		denied = False
		try:
			get_patient_reception_summary(patient)
		except frappe.PermissionError:
			denied = True
		except Exception as exc:
			denied = "Permission" in type(exc).__name__ or "permitted" in str(exc).lower()
		frappe.set_user("Administrator")
		assert denied, "Patient role should be denied summary access"
		results["summary_permission"] = f"ok (denied for {patient_user})"
	else:
		results["summary_permission"] = "skipped (no patient user)"

	frappe.set_user("Administrator")
	results["appointment"] = appt_name
	results["patient"] = patient
	return results
