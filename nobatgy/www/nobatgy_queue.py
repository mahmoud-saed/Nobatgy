# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Public digital queue page (FR-05) — token only, no other patient PII."""

from __future__ import annotations

import frappe
from frappe import _

no_cache = 1


def get_context(context):
	context.no_cache = 1
	context.no_sidebar = 1
	context.show_sidebar = 0

	token = (frappe.form_dict.get("token") or "").strip()
	context.token = token
	context.title = _("Your Queue")

	if not token:
		context.status = "invalid"
		context.message = _("Missing queue link.")
		return

	try:
		# Page load bumps opened_count once; poll API does not.
		payload = _safe_status(token)
		if not payload:
			context.status = "invalid"
			context.message = _("This queue link is invalid, expired, or revoked.")
			return
		context.status = "ok"
		context.queue = payload
	except Exception:
		context.status = "invalid"
		context.message = _("This queue link is invalid, expired, or revoked.")


def _safe_status(token: str) -> dict | None:
	from nobatgy.patient_services.queue_link import validate_queue_token
	from nobatgy.patient_services import queue_status as qs

	link = validate_queue_token(token, bump_open=True)
	if not link:
		return None
	appt = frappe.db.get_value(
		"Appointment",
		link["appointment"],
		["name", "queue_number", "queue_status", "doctor", "appointment_date"],
		as_dict=True,
	)
	if not appt:
		return None
	position, ahead = qs._position_and_ahead(appt)
	return {
		"queue_number": appt.queue_number,
		"status": appt.queue_status,
		"position": position,
		"ahead": ahead,
		"doctor_label": qs._doctor_label(appt.doctor),
		"appointment_date": str(appt.appointment_date or ""),
	}
