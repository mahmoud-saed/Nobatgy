# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Convert a single-clinic Nobatgy site into the multi-tenant SaaS model.

- clinic roles lose Desk access (tenants use the SPA)
- per-clinic settings copied from the old global Clinic Settings
- every tenant record gets a clinic
- existing staff users become Clinic Members of their clinic
"""

from __future__ import annotations

import frappe

from nobatgy.tenancy import ACTIVE_CLINIC_KEY, TENANT_DOCTYPES

SETTING_FIELDS = (
	"allow_multiple_inside",
	"doctor_can_call_next",
	"reception_queue_alert_sound",
	"queue_link_extra_hours",
	"investigation_upload_expiry_hours",
	"allow_shared_mobile",
	"whatsapp_enabled",
	"reminder_hours_before",
	"no_show_recovery_enabled",
	"no_show_cooldown_days",
	"document_share_expiry_hours",
)


def execute() -> None:
	from nobatgy.install import create_roles

	create_roles()

	clinics = frappe.get_all("Clinic", pluck="name", order_by="creation asc")
	if not clinics:
		return
	default_clinic = frappe.db.get_single_value("Clinic Settings", "default_clinic") or clinics[0]

	_copy_settings(clinics)
	_backfill_clinic(default_clinic)
	_create_members(default_clinic)
	_backfill_misc()


def _copy_settings(clinics: list[str]) -> None:
	values = {}
	for field in SETTING_FIELDS:
		value = frappe.db.get_single_value("Clinic Settings", field)
		if value is not None:
			values[field] = value
	for clinic in clinics:
		updates = dict(values)
		row = frappe.db.get_value("Clinic", clinic, ["trial_ends_on", "currency"], as_dict=True)
		if not row.trial_ends_on:
			# Pre-SaaS clinics are paying customers already, not trials.
			updates["subscription_status"] = "Active"
			updates["plan"] = "Professional"
		if not row.currency:
			updates["currency"] = "EGP"
		updates.setdefault("require_payment_before_inside", 1)
		frappe.db.set_value("Clinic", clinic, updates, update_modified=False)


def _backfill_clinic(default_clinic: str) -> None:
	for doctype in TENANT_DOCTYPES:
		if not frappe.db.has_column(doctype, "clinic"):
			continue
		frappe.db.sql(
			f"update `tab{doctype}` set clinic=%s where ifnull(clinic, '')=''",  # nosec - doctype is constant
			(default_clinic,),
		)
	# Favorites follow their doctor's clinic.
	frappe.db.sql(
		"""
		update `tabDoctor Favorite Medicine` f
		join `tabDoctor` d on d.name = f.doctor
		set f.clinic = d.clinic
		"""
	)


def _create_members(default_clinic: str) -> None:
	def ensure(user: str, clinic: str, role: str, doctor: str | None = None) -> None:
		if not user or user in ("Administrator", "Guest"):
			return
		existing = frappe.db.get_value("Clinic Member", {"user": user, "clinic": clinic}, ["name", "doctor"], as_dict=True)
		if existing:
			if doctor and not existing.doctor:
				frappe.db.set_value("Clinic Member", existing.name, "doctor", doctor)
			return
		frappe.get_doc(
			{
				"doctype": "Clinic Member",
				"clinic": clinic,
				"user": user,
				"role": role,
				"status": "Active",
				"doctor": doctor,
			}
		).db_insert()

	frappe.flags.nobatgy_skip_tenant_guard = True
	try:
		for d in frappe.get_all("Doctor", filters={"user": ["is", "set"]}, fields=["name", "user", "clinic"]):
			ensure(d.user, d.clinic or default_clinic, "Doctor", d.name)

		role_rows = frappe.get_all(
			"Has Role",
			filters={
				"parenttype": "User",
				"role": ["in", ["Nobatgy Clinic Admin", "Nobatgy Receptionist"]],
			},
			fields=["parent", "role"],
			order_by="creation asc",
		)
		owner_assigned = bool(frappe.db.exists("Clinic Member", {"clinic": default_clinic, "role": "Owner"}))
		for row in role_rows:
			if row.role == "Nobatgy Clinic Admin":
				role = "Admin" if owner_assigned else "Owner"
				owner_assigned = True
			else:
				role = "Receptionist"
			ensure(row.parent, default_clinic, role)
	finally:
		frappe.flags.nobatgy_skip_tenant_guard = False

	owner = frappe.db.get_value("Clinic Member", {"clinic": default_clinic, "role": "Owner"}, "user")
	if owner and not frappe.db.get_value("Clinic", default_clinic, "clinic_owner"):
		frappe.db.set_value("Clinic", default_clinic, "clinic_owner", owner, update_modified=False)

	# Portal patients also lose desk access.
	for user in set(
		frappe.get_all("Has Role", filters={"role": "Nobatgy Patient", "parenttype": "User"}, pluck="parent")
	):
		if frappe.db.exists("User", user):
			frappe.get_doc("User", user).save(ignore_permissions=True)

	# Active clinic + user type refresh (roles lose desk access -> Website User).
	for user in set(frappe.get_all("Clinic Member", pluck="user")):
		clinic = frappe.db.get_value("Clinic Member", {"user": user}, "clinic", order_by="creation asc")
		frappe.defaults.set_user_default(ACTIVE_CLINIC_KEY, clinic, user)
		user_doc = frappe.get_doc("User", user)
		user_doc.flags.ignore_permissions = True
		user_doc.save(ignore_permissions=True)


def _backfill_misc() -> None:
	frappe.db.sql(
		"""
		update `tabAppointment` a
		join `tabConsultation Type` c on c.name = a.consultation_type
		set a.consultation_type_name = c.type_name
		where ifnull(a.consultation_type_name, '') = ''
		"""
	)
