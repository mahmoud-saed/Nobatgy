# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Guest-safe digital queue status (FR-05).

Never returns other patients' identities or clinical data.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _

from nobatgy.patient_services.queue_link import validate_queue_token

# Statuses that count toward "ahead in line" relative to Waiting patients.
ACTIVE_QUEUE = ("Waiting", "Inside")


@frappe.whitelist(allow_guest=True)
def get_queue_status(token: str) -> dict[str, Any]:
	"""Public API: queue position for one appointment identified by token."""
	link = validate_queue_token((token or "").strip())
	if not link:
		frappe.throw(_("This queue link is invalid, expired, or revoked"), frappe.PermissionError)

	appt = frappe.db.get_value(
		"Appointment",
		link["appointment"],
		["name", "queue_number", "queue_status", "doctor", "appointment_date", "clinic"],
		as_dict=True,
	)
	if not appt:
		frappe.throw(_("Appointment not found"), frappe.DoesNotExistError)

	position, ahead = _position_and_ahead(appt)
	return {
		"queue_number": appt.queue_number,
		"status": appt.queue_status,
		"position": position,
		"ahead": ahead,
		"doctor_label": _doctor_label(appt.doctor),
		"appointment_date": str(appt.appointment_date or ""),
	}


def _position_and_ahead(appt) -> tuple[int | None, int]:
	"""Compute standing among Waiting/Inside for same doctor + date.

	Patients already Done / Cancelled / No-show / Booked (not yet arrived)
	are excluded from the live line.
	"""
	status = appt.queue_status
	if status not in ACTIVE_QUEUE:
		return None, 0

	peers = frappe.get_all(
		"Appointment",
		filters={
			"doctor": appt.doctor,
			"appointment_date": appt.appointment_date,
			"queue_status": ["in", list(ACTIVE_QUEUE)],
		},
		fields=["name", "queue_number", "queue_status", "creation"],
		order_by="queue_number asc, creation asc",
		limit_page_length=500,
	)

	# Inside patients are "ahead" of everyone still Waiting.
	ordered: list[dict] = []
	inside = [p for p in peers if p.queue_status == "Inside"]
	waiting = [p for p in peers if p.queue_status == "Waiting"]
	ordered.extend(inside)
	ordered.extend(waiting)

	for idx, peer in enumerate(ordered, start=1):
		if peer.name == appt.name:
			return idx, idx - 1
	return None, 0


def _doctor_label(doctor: str | None) -> str:
	"""Non-identifying / minimal label — never expose other patients."""
	if not doctor:
		return _("Doctor")
	name = frappe.db.get_value("Doctor", doctor, "doctor_name") or ""
	parts = [p for p in str(name).split() if p]
	if not parts:
		return _("Doctor")
	if len(parts) == 1:
		return parts[0][:1].upper() + "."
	return f"{parts[0][0].upper()}. {parts[-1][0].upper()}."
