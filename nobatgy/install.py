# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from __future__ import annotations

import frappe

ROLES = [
	"Nobatgy Receptionist",
	"Nobatgy Doctor",
	"Nobatgy Clinic Admin",
	"Nobatgy Patient",
]


def after_install() -> None:
	create_roles()
	ensure_clinic_settings()
	frappe.clear_cache()


def after_migrate() -> None:
	create_roles()


def create_roles() -> None:
	"""SaaS tenants use the React SPA only — clinic roles never grant Desk access."""
	for role in ROLES:
		if not frappe.db.exists("Role", role):
			frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 0}).insert(
				ignore_permissions=True
			)
		elif frappe.db.get_value("Role", role, "desk_access"):
			frappe.db.set_value("Role", role, "desk_access", 0)


def ensure_clinic_settings() -> None:
	if not frappe.db.exists("DocType", "Clinic Settings"):
		return
	# Singles are created on first open; set defaults if empty.
	if not frappe.db.get_single_value("Clinic Settings", "currency"):
		frappe.db.set_single_value("Clinic Settings", "currency", "EGP")
