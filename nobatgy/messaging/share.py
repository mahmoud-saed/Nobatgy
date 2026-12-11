# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Secure document link create / revoke / validate + WhatsApp share."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.utils import get_url, now_datetime

from nobatgy.messaging.constants import EVENT_DOCUMENT_SHARE
from nobatgy.messaging.service import enqueue_message

SHAREABLE = frozenset({"Clinical Note", "Prescription"})


@frappe.whitelist()
def share_document(doctype: str, name: str) -> dict[str, Any]:
	"""Create (or reuse active) secure link and enqueue WhatsApp share."""
	link = create_secure_link(doctype, name)
	url = public_share_url(link.token)
	_enqueue_share_message(link, url)
	return {
		"link": link.name,
		"token": link.token,
		"url": url,
		"expires_on": str(link.expires_on),
	}


@frappe.whitelist()
def revoke_document_share(doctype: str, name: str) -> dict[str, Any]:
	"""Revoke all active secure links for a document."""
	_require_share_permission(doctype, name)
	revoked = revoke_links_for_document(doctype, name)
	return {"revoked": revoked}


def create_secure_link(doctype: str, name: str):
	"""Insert a Secure Document Link for an approved document."""
	_require_share_permission(doctype, name)
	_assert_shareable(doctype, name)

	meta = _document_share_meta(doctype, name)
	link = frappe.get_doc(
		{
			"doctype": "Secure Document Link",
			"patient": meta["patient"],
			"clinic": meta.get("clinic"),
			"reference_doctype": doctype,
			"reference_name": name,
			"created_by_user": frappe.session.user,
		}
	)
	link.insert(ignore_permissions=True)
	frappe.db.commit()
	return link


def revoke_links_for_document(doctype: str, name: str) -> int:
	rows = frappe.get_all(
		"Secure Document Link",
		filters={"reference_doctype": doctype, "reference_name": name, "revoked": 0},
		pluck="name",
	)
	for link_name in rows:
		frappe.db.set_value("Secure Document Link", link_name, "revoked", 1)
	frappe.db.commit()
	return len(rows)


def validate_token(token: str) -> dict[str, Any] | None:
	"""Return public-safe payload when token is valid; else ``None``."""
	if not token:
		return None

	name = frappe.db.get_value("Secure Document Link", {"token": token}, "name")
	if not name:
		return None

	link = frappe.get_doc("Secure Document Link", name)
	if link.revoked:
		return None
	if link.expires_on and get_datetime_safe(link.expires_on) < now_datetime():
		return None

	try:
		payload = _public_document_payload(link.reference_doctype, link.reference_name)
	except frappe.DoesNotExistError:
		return None
	except frappe.ValidationError:
		return None

	# Count open after validation succeeds.
	frappe.db.set_value(
		"Secure Document Link",
		link.name,
		{
			"opened_count": int(link.opened_count or 0) + 1,
			"last_opened_on": now_datetime(),
		},
		update_modified=False,
	)
	frappe.db.commit()

	payload["expires_on"] = str(link.expires_on)
	payload["token"] = link.token
	return payload


def public_share_url(token: str) -> str:
	path = f"/nobatgy_shared_doc?token={token}"
	# Prefer site config so background jobs / console don't depend on request.host.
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
def get_datetime_safe(value):
	from frappe.utils import get_datetime

	return get_datetime(value)


def _enqueue_share_message(link, url: str) -> None:
	label = (
		"your medical opinion"
		if link.reference_doctype == "Clinical Note"
		else "your prescription"
	)
	enqueue_message(
		event_type=EVENT_DOCUMENT_SHARE,
		patient=link.patient,
		clinic=link.clinic,
		reference_doctype=link.reference_doctype,
		reference_name=link.reference_name,
		context={
			"document_label": label,
			"share_url": url,
			"expires_on": str(link.expires_on),
		},
	)


def _assert_shareable(doctype: str, name: str) -> None:
	if doctype not in SHAREABLE:
		frappe.throw(_("Only Clinical Note and Prescription can be shared"))
	if not frappe.db.exists(doctype, name):
		frappe.throw(_("Document not found"))

	if doctype == "Clinical Note":
		status = frappe.db.get_value("Clinical Note", name, "note_status")
		if status != "Approved":
			frappe.throw(_("Only Approved clinical notes can be shared"))
	elif doctype == "Prescription":
		status = frappe.db.get_value("Prescription", name, "prescription_status")
		if status != "Approved":
			frappe.throw(_("Only Approved prescriptions can be shared"))


def _require_share_permission(doctype: str, name: str) -> None:
	from nobatgy import tenancy

	roles = set(frappe.get_roles())
	if not roles.intersection({"System Manager", "Nobatgy Clinic Admin", "Nobatgy Doctor"}):
		frappe.throw(_("Not permitted to share documents"), frappe.PermissionError)
	if doctype not in SHAREABLE:
		frappe.throw(_("Only Clinical Note and Prescription can be shared"))
	tenancy.assert_same_clinic(doctype, name)


def _document_share_meta(doctype: str, name: str) -> dict[str, Any]:
	if doctype == "Clinical Note":
		row = frappe.db.get_value(
			"Clinical Note", name, ["patient", "clinic", "patient_name"], as_dict=True
		)
	else:
		row = frappe.db.get_value(
			"Prescription", name, ["patient", "clinic", "patient_name"], as_dict=True
		)
	if not row or not row.patient:
		frappe.throw(_("Document has no patient"))
	return row


def _public_document_payload(doctype: str, name: str) -> dict[str, Any]:
	if doctype == "Clinical Note":
		row = frappe.db.get_value(
			"Clinical Note",
			name,
			[
				"name",
				"patient_name",
				"consultation_date",
				"note_status",
				"chief_complaint",
				"diagnosis",
				"medical_opinion",
				"treatment_plan",
				"doctor",
				"clinic",
			],
			as_dict=True,
		)
		if not row or row.note_status != "Approved":
			frappe.throw(_("Document unavailable"))
		return {
			"doctype": doctype,
			"name": row.name,
			"title": _("Medical Opinion"),
			"patient_name": row.patient_name,
			"date": str(row.consultation_date or ""),
			"doctor_name": frappe.db.get_value("Doctor", row.doctor, "doctor_name") if row.doctor else "",
			"clinic_name": frappe.db.get_value("Clinic", row.clinic, "clinic_name") if row.clinic else "",
			"sections": [
				{"label": _("Chief Complaint"), "body": row.chief_complaint or ""},
				{"label": _("Diagnosis"), "body": row.diagnosis or ""},
				{"label": _("Medical Opinion"), "body": row.medical_opinion or ""},
				{"label": _("Treatment Plan"), "body": row.treatment_plan or ""},
			],
		}

	row = frappe.db.get_value(
		"Prescription",
		name,
		["name", "patient_name", "prescription_date", "prescription_status", "doctor", "clinic"],
		as_dict=True,
	)
	if not row or row.prescription_status != "Approved":
		frappe.throw(_("Document unavailable"))

	items = frappe.get_all(
		"Prescription Item",
		filters={"parent": name},
		fields=["medicine_name", "route", "dose", "frequency", "duration", "timing", "instructions"],
		order_by="idx asc",
	)
	lines = []
	for item in items:
		bit = item.medicine_name or ""
		details = ", ".join(
			p
			for p in [
				item.route,
				item.dose,
				item.frequency,
				item.duration,
				item.timing,
				item.instructions,
			]
			if p
		)
		lines.append(f"{bit}" + (f" — {details}" if details else ""))

	return {
		"doctype": doctype,
		"name": row.name,
		"title": _("Prescription"),
		"patient_name": row.patient_name,
		"date": str(row.prescription_date or ""),
		"doctor_name": frappe.db.get_value("Doctor", row.doctor, "doctor_name") if row.doctor else "",
		"clinic_name": frappe.db.get_value("Clinic", row.clinic, "clinic_name") if row.clinic else "",
		"sections": [{"label": _("Medicines"), "body": "\n".join(lines)}],
	}
