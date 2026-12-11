# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Investigation upload links + guest upload handler (FR-28)."""

from __future__ import annotations

import os
from typing import Any

import frappe
from frappe import _
from frappe.utils import get_url, now_datetime

from nobatgy import tenancy

ALLOWED_EXTENSIONS = frozenset({".pdf", ".jpg", ".jpeg", ".png", ".webp"})
MAX_FILE_BYTES = 10 * 1024 * 1024
CATEGORIES = ("Laboratory", "Radiology", "Pathology", "Other")


@frappe.whitelist()
def create_upload_link(patient: str, clinic: str | None = None) -> dict[str, Any]:
	"""Staff: issue a time-limited patient upload link."""
	_require_staff()
	if not patient:
		frappe.throw(_("Patient not found"))
	clinic = tenancy.require_clinic()
	tenancy.assert_same_clinic("Patient", patient, clinic)

	link = frappe.get_doc(
		{
			"doctype": "Investigation Upload Link",
			"patient": patient,
			"clinic": clinic,
			"created_by_user": frappe.session.user,
		}
	)
	link.insert(ignore_permissions=True)
	frappe.db.commit()
	return {
		"name": link.name,
		"token": link.token,
		"url": public_upload_url(link.token),
		"expires_on": str(link.expires_on),
		"max_uploads": link.max_uploads,
	}


@frappe.whitelist()
def revoke_upload_links(patient: str) -> dict[str, Any]:
	_require_staff()
	tenancy.assert_same_clinic("Patient", patient)
	rows = frappe.get_all(
		"Investigation Upload Link",
		filters={"patient": patient, "revoked": 0},
		pluck="name",
	)
	for name in rows:
		frappe.db.set_value("Investigation Upload Link", name, "revoked", 1)
	frappe.db.commit()
	return {"revoked": len(rows)}


def validate_upload_token(token: str, *, bump_open: bool = True) -> dict[str, Any] | None:
	if not token:
		return None
	name = frappe.db.get_value("Investigation Upload Link", {"token": token}, "name")
	if not name:
		return None
	link = frappe.get_doc("Investigation Upload Link", name)
	if link.revoked:
		return None
	if link.expires_on and link.expires_on < now_datetime():
		return None
	if int(link.uploads_used or 0) >= int(link.max_uploads or 5):
		return None
	if bump_open:
		frappe.db.set_value(
			"Investigation Upload Link",
			link.name,
			{"opened_count": int(link.opened_count or 0) + 1, "last_opened_on": now_datetime()},
			update_modified=False,
		)
		frappe.db.commit()
	return {
		"name": link.name,
		"token": link.token,
		"patient": link.patient,
		"clinic": link.clinic,
		"max_uploads": int(link.max_uploads or 5),
		"uploads_used": int(link.uploads_used or 0),
		"expires_on": str(link.expires_on),
		"patient_name": frappe.db.get_value("Patient", link.patient, "patient_name") or "",
	}


@frappe.whitelist(allow_guest=True)
def submit_investigation_upload(
	token: str,
	category: str,
	title: str | None = None,
) -> dict[str, Any]:
	"""Guest upload endpoint — expects multipart file in request.files['file']."""
	frappe.local.flags.ignore_csrf = True
	link = validate_upload_token((token or "").strip(), bump_open=False)
	if not link:
		frappe.throw(_("This upload link is invalid, expired, revoked, or full"), frappe.PermissionError)

	category = (category or "").strip()
	if category not in CATEGORIES:
		frappe.throw(_("Invalid category"))

	filename, content = _read_uploaded_file()
	_assert_allowed_file(filename, content)

	inv = frappe.get_doc(
		{
			"doctype": "Patient Investigation",
			"title": (title or "").strip() or filename,
			"category": category,
			"patient": link["patient"],
			"clinic": link.get("clinic"),
			"source": "Patient Upload",
			"uploaded_by": "Guest",
			"uploaded_on": now_datetime(),
		}
	)
	inv.insert(ignore_permissions=True)

	file_doc = _save_private_file(
		filename=filename,
		content=content,
		attached_to_doctype="Patient Investigation",
		attached_to_name=inv.name,
	)
	inv.db_set("attach", file_doc.file_url, update_modified=False)

	frappe.db.set_value(
		"Investigation Upload Link",
		link["name"],
		"uploads_used",
		int(link["uploads_used"]) + 1,
		update_modified=False,
	)
	frappe.db.commit()
	return {
		"name": inv.name,
		"title": inv.title,
		"category": inv.category,
		"remaining": max(0, int(link["max_uploads"]) - int(link["uploads_used"]) - 1),
	}


def public_upload_url(token: str) -> str:
	path = f"/nobatgy_upload?token={token}"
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


def _save_private_file(
	*,
	filename: str,
	content: bytes,
	attached_to_doctype: str,
	attached_to_name: str,
):
	"""Persist a private File without depending on Guest File perms.

	File.get_full_path → get_url needs either ``host_name`` or a real request with
	headers. Console / smoke stubs often set a partial request — clear it briefly.
	"""
	request = getattr(frappe.local, "request", None)
	restore_request = False
	headers = getattr(request, "headers", None) if request is not None else None
	# File → get_url → get_request_header requires a real headers mapping.
	if request is not None and (headers is None or not hasattr(headers, "get")):
		frappe.local.request = None
		restore_request = True
	try:
		file_doc = frappe.get_doc(
			{
				"doctype": "File",
				"file_name": filename,
				"content": content,
				"is_private": 1,
				"attached_to_doctype": attached_to_doctype,
				"attached_to_name": attached_to_name,
			}
		)
		file_doc.insert(ignore_permissions=True)
		return file_doc
	finally:
		if restore_request:
			frappe.local.request = request


def _read_uploaded_file() -> tuple[str, bytes]:
	files = getattr(frappe.request, "files", None) or {}
	f = files.get("file")
	if not f:
		frappe.throw(_("No file uploaded"))
	filename = frappe.utils.cstr(f.filename)
	content = f.stream.read()
	if not content:
		frappe.throw(_("Empty file"))
	return filename, content


def _assert_allowed_file(filename: str, content: bytes) -> None:
	ext = os.path.splitext(filename)[1].lower()
	if ext not in ALLOWED_EXTENSIONS:
		frappe.throw(_("File type not allowed. Use PDF, JPEG, PNG, or WebP."))
	if len(content) > MAX_FILE_BYTES:
		frappe.throw(_("File too large (max 10 MB)"))


def _require_staff() -> None:
	roles = set(frappe.get_roles())
	if not roles.intersection(
		{"System Manager", "Nobatgy Clinic Admin", "Nobatgy Doctor", "Nobatgy Receptionist"}
	):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	tenancy.require_clinic()
