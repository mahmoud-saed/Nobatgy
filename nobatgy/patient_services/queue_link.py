# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Queue View Link create / revoke / URL helpers.

DocType controllers and booking flows call these helpers only.
Failures are logged and never raise into Appointment save / queue moves.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.utils import get_url, now_datetime

from nobatgy import tenancy


def ensure_queue_link_for_appointment(appointment: str) -> str | None:
	"""Create an active Queue View Link if missing. Returns token or None."""
	try:
		return _ensure_queue_link(appointment)
	except Exception:
		frappe.log_error(title="Nobatgy queue link create failed", message=frappe.get_traceback())
		return None


def on_appointment_after_insert(doc, method: str | None = None) -> None:
	"""Hook: issue queue link for new appointments (skip cancelled)."""
	if getattr(doc, "queue_status", None) in ("Cancelled",):
		return
	ensure_queue_link_for_appointment(doc.name)


def on_appointment_waiting(appointment_name: str) -> None:
	"""Ensure a link exists when reception marks Waiting."""
	ensure_queue_link_for_appointment(appointment_name)


@frappe.whitelist()
def get_or_create_queue_link(appointment: str) -> dict[str, Any]:
	"""Staff: return active queue URL for an appointment (create if needed)."""
	_require_staff()
	if not appointment:
		frappe.throw(_("Appointment not found"))
	tenancy.assert_same_clinic("Appointment", appointment)
	token = _ensure_queue_link(appointment)
	if not token:
		frappe.throw(_("Could not create queue link"))
	return {"token": token, "url": public_queue_url(token)}


@frappe.whitelist()
def get_queue_url(token: str) -> str:
	"""Return absolute public queue URL for a token."""
	return public_queue_url(token)


@frappe.whitelist()
def revoke_queue_links(appointment: str) -> dict[str, Any]:
	_require_staff()
	tenancy.assert_same_clinic("Appointment", appointment)
	rows = frappe.get_all(
		"Queue View Link",
		filters={"appointment": appointment, "revoked": 0},
		pluck="name",
	)
	for name in rows:
		frappe.db.set_value("Queue View Link", name, "revoked", 1)
	frappe.db.commit()
	return {"revoked": len(rows)}


def get_active_link(appointment: str) -> dict[str, Any] | None:
	rows = frappe.get_all(
		"Queue View Link",
		filters={"appointment": appointment, "revoked": 0},
		fields=["name", "token", "expires_on"],
		order_by="creation desc",
		limit_page_length=1,
	)
	if not rows:
		return None
	row = rows[0]
	if row.expires_on and row.expires_on < now_datetime():
		return None
	return row


def validate_queue_token(token: str, *, bump_open: bool = False) -> dict[str, Any] | None:
	"""Return link row if token is valid. Optionally bump opened_count (page load only)."""
	if not token:
		return None
	name = frappe.db.get_value("Queue View Link", {"token": token}, "name")
	if not name:
		return None
	link = frappe.get_doc("Queue View Link", name)
	if link.revoked:
		return None
	if link.expires_on and link.expires_on < now_datetime():
		return None
	if bump_open:
		frappe.db.set_value(
			"Queue View Link",
			link.name,
			{"opened_count": int(link.opened_count or 0) + 1, "last_opened_on": now_datetime()},
			update_modified=False,
		)
		frappe.db.commit()
	return {
		"name": link.name,
		"token": link.token,
		"appointment": link.appointment,
		"patient": link.patient,
		"clinic": link.clinic,
	}


def public_queue_url(token: str) -> str:
	path = f"/nobatgy_queue?token={token}"
	host = (frappe.conf.get("host_name") or "").rstrip("/")
	if host:
		if not host.startswith("http"):
			host = f"http://{host}"
		return f"{host}{path}"
	request = getattr(frappe.local, "request", None)
	if request is not None and not getattr(request, "host", None):
		frappe.local.request = None
		try:
			return get_url(path)
		finally:
			frappe.local.request = request
	return get_url(path)


def queue_url_for_appointment(appointment: str | None) -> str:
	"""Best-effort URL for WhatsApp templates (empty string if unavailable)."""
	if not appointment:
		return ""
	link = get_active_link(appointment)
	if not link:
		token = ensure_queue_link_for_appointment(appointment)
		if not token:
			return ""
		return public_queue_url(token)
	return public_queue_url(link.token)


def _ensure_queue_link(appointment: str) -> str | None:
	existing = get_active_link(appointment)
	if existing:
		return existing.token

	row = frappe.db.get_value(
		"Appointment",
		appointment,
		["patient", "clinic", "queue_status"],
		as_dict=True,
	)
	if not row or not row.patient:
		return None
	if row.queue_status in ("Cancelled",):
		return None

	doc = frappe.get_doc(
		{
			"doctype": "Queue View Link",
			"appointment": appointment,
			"patient": row.patient,
			"clinic": row.clinic,
		}
	)
	doc.insert(ignore_permissions=True)
	frappe.db.commit()
	return doc.token


def _require_staff() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Receptionist", "Nobatgy Doctor"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	tenancy.require_clinic()
