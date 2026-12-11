# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Clinic Member lifecycle rules (doc_events)."""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import cint

from nobatgy import tenancy


def validate_member(doc, method: str | None = None) -> None:
	if doc.role not in tenancy.CLINIC_ROLES:
		frappe.throw(_("Invalid clinic role: {0}").format(doc.role))

	duplicate = frappe.db.exists(
		"Clinic Member",
		{"clinic": doc.clinic, "user": doc.user, "name": ["!=", doc.name or ""]},
	)
	if duplicate:
		frappe.throw(_("{0} is already a member of this clinic.").format(doc.user))

	if doc.user in ("Administrator", "Guest"):
		frappe.throw(_("This user cannot be added to a clinic."))

	if doc.doctor:
		doctor_clinic = frappe.db.get_value("Doctor", doc.doctor, "clinic")
		if doctor_clinic != doc.clinic:
			frappe.throw(_("Doctor profile belongs to another clinic."), frappe.PermissionError)

	_guard_last_owner(doc)
	_enforce_staff_limit(doc)


def _guard_last_owner(doc) -> None:
	before = doc.get_doc_before_save()
	if not before or before.role != "Owner":
		return
	losing_owner = doc.role != "Owner" or doc.status != "Active"
	if not losing_owner:
		return
	other_owners = frappe.db.count(
		"Clinic Member",
		{"clinic": doc.clinic, "role": "Owner", "status": "Active", "name": ["!=", doc.name]},
	)
	if not other_owners:
		frappe.throw(_("A clinic must keep at least one active owner."))


def _enforce_staff_limit(doc) -> None:
	if doc.status != "Active":
		return
	limit = cint(frappe.db.get_value("Clinic", doc.clinic, "max_staff"))
	if not limit:
		return
	active = frappe.db.count(
		"Clinic Member",
		{"clinic": doc.clinic, "status": "Active", "name": ["!=", doc.name or ""]},
	)
	if active >= limit:
		frappe.throw(
			_("Your plan allows {0} staff users. Upgrade the plan to add more.").format(limit),
			title=_("Plan limit reached"),
		)


def validate_doctor_limit(doc, method: str | None = None) -> None:
	if not doc.is_new() or not doc.clinic:
		return
	limit = cint(frappe.db.get_value("Clinic", doc.clinic, "max_doctors"))
	if not limit:
		return
	count = frappe.db.count("Doctor", {"clinic": doc.clinic, "status": "Active"})
	if count >= limit:
		frappe.throw(
			_("Your plan allows {0} doctors. Upgrade the plan to add more.").format(limit),
			title=_("Plan limit reached"),
		)


def on_member_change(doc, method: str | None = None) -> None:
	_resync(doc.user)


def on_member_trash(doc, method: str | None = None) -> None:
	if doc.role == "Owner":
		others = frappe.db.count(
			"Clinic Member",
			{"clinic": doc.clinic, "role": "Owner", "status": "Active", "name": ["!=", doc.name]},
		)
		if not others:
			frappe.throw(_("A clinic must keep at least one active owner."))
	frappe.db.after_commit.add(lambda user=doc.user: _resync(user))


def _resync(user: str) -> None:
	tenancy.clear_request_cache()
	try:
		tenancy.sync_user_roles(user)
	except Exception:
		frappe.log_error(title=f"Nobatgy: role sync failed for {user}")
