# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Queue APIs — reception-controlled by default; optional doctor call-next (FR-01, FR-03, FR-06)."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import now_datetime, today

from nobatgy import tenancy

QUEUE_STATUSES = ("Booked", "Waiting", "Inside", "Done", "Cancelled", "No-show")
ALLOWED_TRANSITIONS = {
	"Booked": {"Waiting", "Cancelled", "No-show"},
	"Waiting": {"Inside", "Cancelled", "No-show", "Booked"},
	"Inside": {"Done", "Waiting", "Cancelled"},
	# Undo paths for reception mistakes / quick corrections.
	"Done": {"Inside"},
	"Cancelled": {"Booked"},
	"No-show": {"Waiting", "Booked"},
}

# Doctor may only move Waiting → Inside and Inside → Done / Waiting (send back).
DOCTOR_ALLOWED_TRANSITIONS = {
	"Waiting": {"Inside"},
	"Inside": {"Done", "Waiting"},
}


def _require_reception() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection({"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin"}):
		frappe.throw(_("Only reception staff can change the patient queue"), frappe.PermissionError)
	tenancy.require_clinic()


def _require_staff_member() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin", "Nobatgy Doctor"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	tenancy.require_clinic()


def _doctor_for_user() -> str | None:
	return tenancy.current_doctor()


def doctor_queue_control_enabled() -> bool:
	return tenancy.clinic_flag("doctor_can_call_next")


def _require_doctor_queue_actor(appointment_doctor: str | None = None) -> str | None:
	tenancy.require_clinic()
	if not doctor_queue_control_enabled():
		frappe.throw(
			_("Doctor queue control is disabled in clinic settings"),
			frappe.PermissionError,
		)

	roles = set(frappe.get_roles())
	doctor = _doctor_for_user()
	is_admin = bool(roles.intersection({"System Manager", "Nobatgy Clinic Admin"}))

	if not doctor and not is_admin:
		frappe.throw(_("No Doctor profile linked to your user"), frappe.PermissionError)

	if appointment_doctor and doctor and appointment_doctor != doctor and not is_admin:
		frappe.throw(_("You can only manage patients assigned to you"), frappe.PermissionError)

	return doctor


def _apply_queue_status(doc, queue_status: str) -> None:
	current = doc.queue_status
	allowed = ALLOWED_TRANSITIONS.get(current, set())
	if queue_status != current and queue_status not in allowed:
		frappe.throw(_("Cannot move from {0} to {1}").format(current, queue_status))

	if queue_status == "Inside":
		_ensure_single_inside(doc)
		# Clinic rule (configurable): patient pays at the desk before entering the session
		if tenancy.clinic_flag("require_payment_before_inside", doc.clinic) and (
			doc.payment_status or "Unpaid"
		) != "Paid":
			frappe.throw(_("Collect payment before starting the session"))

	doc.queue_status = queue_status
	now = now_datetime()
	if queue_status == "Waiting" and not doc.arrival_time:
		doc.arrival_time = now
	if queue_status == "Inside":
		doc.called_in_time = now
		doc.completed_time = None
	if queue_status == "Done":
		doc.completed_time = now
	if queue_status == "Booked":
		doc.arrival_time = None
		doc.called_in_time = None
		doc.completed_time = None
	if queue_status == "Waiting" and current in ("Inside", "No-show", "Done"):
		doc.called_in_time = None
		doc.completed_time = None

	doc.save()

	if queue_status == "Waiting":
		from nobatgy.patient_services.queue_link import on_appointment_waiting

		on_appointment_waiting(doc.name)

	if queue_status == "No-show":
		from nobatgy.messaging.hooks import on_appointment_no_show

		on_appointment_no_show(doc.name)


@frappe.whitelist()
def get_reception_board(doctor: str | None = None, on_date: str | None = None) -> list[dict]:
	"""Daily reception dashboard rows for the given date (default today)."""
	_require_staff_member()
	on_date = on_date or today()
	filters: dict = tenancy.tenant_filters({"appointment_date": on_date})
	if doctor:
		filters["doctor"] = doctor

	rows = frappe.get_all(
		"Appointment",
		filters=filters,
		fields=[
			"name",
			"patient",
			"patient_name",
			"patient_mobile",
			"doctor",
			"appointment_date",
			"appointment_time",
			"consultation_type",
			"consultation_type_name",
			"consultation_price",
			"payment_method",
			"payment_status",
			"discount_percent",
			"discount_amount",
			"amount_due",
			"amount_paid",
			"paid_on",
			"notes",
			"patient_confirmation",
			"reminder_sent_on",
			"queue_status",
			"arrival_time",
			"queue_number",
			"is_walk_in",
			"clinic",
			"chief_complaint",
			"intake_on",
			"bp_systolic",
			"bp_diastolic",
			"pulse",
			"temperature",
			"weight",
		],
		order_by="appointment_time asc, queue_number asc, creation asc",
		limit_page_length=500,
	)

	_attach_doctor_names(rows)
	_attach_latest_whatsapp(rows)
	return rows


def _attach_doctor_names(rows: list[dict]) -> None:
	doctor_ids = list({r.doctor for r in rows if r.doctor})
	if not doctor_ids:
		for row in rows:
			row["doctor_name"] = None
		return

	doctor_names = {
		d.name: d.doctor_name
		for d in frappe.get_all(
			"Doctor",
			filters={"name": ["in", doctor_ids]},
			fields=["name", "doctor_name"],
		)
	}
	for row in rows:
		row["doctor_name"] = doctor_names.get(row.doctor)


def _attach_latest_whatsapp(rows: list[dict]) -> None:
	"""Attach latest WhatsApp Message Log status per appointment (one batch query)."""
	for row in rows:
		row["last_wa_status"] = None
		row["last_wa_event"] = None

	names = [r.name for r in rows]
	if not names:
		return

	logs = frappe.get_all(
		"WhatsApp Message Log",
		filters={"appointment": ["in", names]},
		fields=["appointment", "status", "event_type"],
		order_by="creation desc",
		limit_page_length=2000,
	)
	latest: dict[str, dict] = {}
	for log in logs:
		if log.appointment not in latest:
			latest[log.appointment] = log

	for row in rows:
		wa = latest.get(row.name)
		if not wa:
			continue
		row["last_wa_status"] = wa.status
		row["last_wa_event"] = wa.event_type


@frappe.whitelist()
def set_queue_status(appointment: str, queue_status: str) -> dict:
	"""Move an appointment through queue states (reception full control; doctor limited)."""
	if queue_status not in QUEUE_STATUSES:
		frappe.throw(_("Invalid queue status: {0}").format(queue_status))

	doc = tenancy.get_tenant_doc("Appointment", appointment)
	roles = set(frappe.get_roles())
	is_reception = bool(
		roles.intersection({"System Manager", "Nobatgy Receptionist", "Nobatgy Clinic Admin"})
	)
	is_doctor = "Nobatgy Doctor" in roles

	if is_reception:
		pass
	elif is_doctor:
		_require_doctor_queue_actor(doc.doctor)
		allowed = DOCTOR_ALLOWED_TRANSITIONS.get(doc.queue_status, set())
		if queue_status != doc.queue_status and queue_status not in allowed:
			frappe.throw(
				_("Doctors can only move Waiting → Inside, or Inside → Done / Waiting")
			)
	else:
		frappe.throw(_("Only reception or doctor staff can change the patient queue"), frappe.PermissionError)

	_apply_queue_status(doc, queue_status)
	return {"name": doc.name, "queue_status": doc.queue_status}


@frappe.whitelist()
def update_appointment_payment(
	appointment: str,
	payment_status: str | None = None,
	payment_method: str | None = None,
	discount_percent: float | None = None,
	discount_amount: float | None = None,
	amount_paid: float | None = None,
) -> dict:
	"""Reception payment update — status, method, discounts, and amount paid."""
	_require_reception()
	doc = tenancy.get_tenant_doc("Appointment", appointment)

	if payment_method is not None:
		doc.payment_method = payment_method
	if discount_percent is not None:
		doc.discount_percent = discount_percent
	if discount_amount is not None:
		doc.discount_amount = discount_amount
	if amount_paid is not None:
		doc.amount_paid = amount_paid
	if payment_status is not None:
		doc.payment_status = payment_status

	doc.save()
	return {
		"name": doc.name,
		"payment_status": doc.payment_status,
		"payment_method": doc.payment_method,
		"discount_percent": doc.discount_percent,
		"discount_amount": doc.discount_amount,
		"amount_due": doc.amount_due,
		"amount_paid": doc.amount_paid,
		"paid_on": str(doc.paid_on) if doc.paid_on else None,
	}


@frappe.whitelist()
def set_payment_status(appointment: str, payment_status: str) -> dict:
	"""Compat wrapper — prefer update_appointment_payment for rich updates."""
	# Clearing payment on mistake: reset amount_paid so sync does not snap back to Paid
	kwargs: dict = {"appointment": appointment, "payment_status": payment_status}
	if payment_status == "Unpaid":
		kwargs["amount_paid"] = 0
	return update_appointment_payment(**kwargs)


def _ensure_single_inside(doc) -> None:
	if tenancy.clinic_flag("allow_multiple_inside", doc.clinic):
		return

	existing = frappe.get_all(
		"Appointment",
		filters={
			"clinic": doc.clinic,
			"doctor": doc.doctor,
			"appointment_date": doc.appointment_date,
			"queue_status": "Inside",
			"name": ["!=", doc.name],
		},
		pluck="name",
		limit_page_length=1,
	)
	if existing:
		frappe.throw(
			_(
				"Doctor already has patient {0} Inside. Finish that visit first, or enable multiple Inside in clinic settings."
			).format(existing[0])
		)


@frappe.whitelist()
def get_doctor_board() -> dict:
	"""Current Inside patient + waiting + completed today for the logged-in doctor."""
	clinic = tenancy.require_clinic()
	doctor = _doctor_for_user()
	roles = set(frappe.get_roles())
	if not doctor and not roles.intersection({"System Manager", "Nobatgy Clinic Admin"}):
		frappe.throw(_("No Doctor profile linked to your user"), frappe.PermissionError)

	filters_base: dict = {"clinic": clinic, "appointment_date": today()}
	if doctor:
		filters_base["doctor"] = doctor

	queue_row_fields = [
		"name",
		"patient",
		"patient_name",
		"queue_number",
		"appointment_time",
		"consultation_type",
		"consultation_type_name",
		"doctor",
		"clinic",
		"chief_complaint",
		"intake_on",
	]

	current = frappe.get_all(
		"Appointment",
		filters={**filters_base, "queue_status": "Inside"},
		fields=[
			"name",
			"patient",
			"patient_name",
			"patient_mobile",
			"consultation_type",
			"consultation_type_name",
			"consultation_price",
			"payment_status",
			"amount_due",
			"queue_number",
			"appointment_time",
			"doctor",
			"clinic",
		],
		limit_page_length=1,
	)
	# Enrich current with patient demographics for the board card
	if current:
		demo = frappe.db.get_value(
			"Patient",
			current[0].patient,
			["dob", "sex"],
			as_dict=True,
		) or {}
		current[0]["patient_dob"] = demo.get("dob")
		current[0]["patient_sex"] = demo.get("sex")

	waiting = frappe.get_all(
		"Appointment",
		filters={**filters_base, "queue_status": "Waiting"},
		fields=queue_row_fields,
		order_by="queue_number asc, creation asc",
		limit_page_length=50,
	)

	completed = frappe.get_all(
		"Appointment",
		filters={**filters_base, "queue_status": "Done"},
		fields=queue_row_fields + ["completed_time"],
		order_by="completed_time desc, modified desc",
		limit_page_length=20,
	)

	# Thin daily summary — one light get_all of statuses (no separate endpoint).
	status_rows = frappe.get_all(
		"Appointment",
		filters=filters_base,
		fields=["queue_status"],
		limit_page_length=500,
	)
	counts: dict[str, int] = {}
	for row in status_rows:
		status = row.queue_status or ""
		counts[status] = counts.get(status, 0) + 1
	waiting_n = counts.get("Waiting", 0)
	inside_n = counts.get("Inside", 0)
	done_n = counts.get("Done", 0)
	booked_n = counts.get("Booked", 0)
	# Scheduled = active day load (exclude Cancelled).
	scheduled = sum(n for s, n in counts.items() if s != "Cancelled")
	summary = {
		"scheduled": scheduled,
		"waiting": waiting_n,
		"inside": inside_n,
		"done": done_n,
		"remaining": booked_n + waiting_n + inside_n,
	}

	note_filters: dict = {"clinic": clinic}
	if doctor:
		note_filters["doctor"] = doctor
	recent_notes = frappe.get_all(
		"Clinical Note",
		filters=note_filters,
		fields=["name", "patient_name", "note_status", "consultation_date"],
		order_by="modified desc",
		limit_page_length=10,
	)

	return {
		"doctor": doctor,
		"current": current[0] if current else None,
		"waiting": waiting,
		"completed": completed,
		"summary": summary,
		"recent_notes": recent_notes,
		"doctor_can_call_next": doctor_queue_control_enabled(),
		"allow_multiple_inside": tenancy.clinic_flag("allow_multiple_inside", clinic),
		"require_payment_before_inside": tenancy.clinic_flag("require_payment_before_inside", clinic),
	}


@frappe.whitelist()
def doctor_call_patient(appointment: str) -> dict:
	"""Doctor picks a Waiting patient and moves them Inside."""
	doc = tenancy.get_tenant_doc("Appointment", appointment)
	_require_doctor_queue_actor(doc.doctor)

	if doc.queue_status != "Waiting":
		frappe.throw(_("Only Waiting patients can be called in"))

	allowed = DOCTOR_ALLOWED_TRANSITIONS.get(doc.queue_status, set())
	if "Inside" not in allowed:
		frappe.throw(_("Cannot call this patient in"))

	_apply_queue_status(doc, "Inside")
	return {"name": doc.name, "queue_status": doc.queue_status, "patient": doc.patient}


@frappe.whitelist()
def doctor_call_next() -> dict:
	"""Call the next Waiting patient (lowest queue number) for this doctor."""
	doctor = _require_doctor_queue_actor()
	filters: dict = tenancy.tenant_filters({"appointment_date": today(), "queue_status": "Waiting"})
	if doctor:
		filters["doctor"] = doctor

	nxt = frappe.get_all(
		"Appointment",
		filters=filters,
		fields=["name", "doctor"],
		order_by="queue_number asc, creation asc",
		limit_page_length=1,
	)
	if not nxt:
		frappe.throw(_("No patients Waiting"))

	return doctor_call_patient(nxt[0].name)


@frappe.whitelist()
def doctor_finish_current(appointment: str | None = None) -> dict:
	"""Mark the current Inside patient as Done (or send a specific Inside appointment to Done)."""
	doctor = _require_doctor_queue_actor()

	if appointment:
		doc = tenancy.get_tenant_doc("Appointment", appointment)
		_require_doctor_queue_actor(doc.doctor)
	else:
		filters: dict = tenancy.tenant_filters({"appointment_date": today(), "queue_status": "Inside"})
		if doctor:
			filters["doctor"] = doctor
		rows = frappe.get_all("Appointment", filters=filters, pluck="name", limit_page_length=1)
		if not rows:
			frappe.throw(_("No patient currently Inside"))
		doc = frappe.get_doc("Appointment", rows[0])

	if doc.queue_status != "Inside":
		frappe.throw(_("Only an Inside patient can be finished"))

	_apply_queue_status(doc, "Done")
	return {"name": doc.name, "queue_status": doc.queue_status}


@frappe.whitelist()
def doctor_send_back_to_waiting(appointment: str) -> dict:
	"""Doctor returns an Inside patient to Waiting (e.g. stepped out)."""
	doc = tenancy.get_tenant_doc("Appointment", appointment)
	_require_doctor_queue_actor(doc.doctor)
	if doc.queue_status != "Inside":
		frappe.throw(_("Only an Inside patient can be sent back to Waiting"))
	_apply_queue_status(doc, "Waiting")
	return {"name": doc.name, "queue_status": doc.queue_status}
