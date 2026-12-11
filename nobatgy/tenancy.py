# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Multi-tenant core for Nobatgy SaaS.

One site / one database serves many clinics. Every clinic is a `Clinic` document (the tenant)
and every tenant-owned record carries a `clinic` link.

Isolation layers (defence in depth):

1. **Membership** — `Clinic Member` maps a User to one or more clinics with a clinic role.
2. **Active clinic** — each user works inside exactly one clinic at a time (user default
   `nobatgy_clinic`). Switching clinics re-syncs the user's Frappe roles so global role checks
   always reflect the role held in the *active* clinic.
3. **Read isolation** — `permission_query_conditions` + `has_permission` hooks restrict every
   tenant doctype to the active clinic (covers /api/resource, link search, reports, get_list).
4. **Write isolation** — `before_validate` stamps `clinic` on new records and rejects writes that
   target another clinic or link to records owned by another clinic.
5. **Custom APIs** — whitelisted methods use `get_tenant_doc` / `tenant_filters` helpers since
   `frappe.get_all` / `frappe.get_doc` bypass permission hooks.

Platform operators (Administrator / System Manager) bypass layer 3 so they can support tenants
from Desk; custom APIs still scope them to their active clinic when they have one.
"""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _

ACTIVE_CLINIC_KEY = "nobatgy_clinic"

ROLE_ADMIN = "Nobatgy Clinic Admin"
ROLE_DOCTOR = "Nobatgy Doctor"
ROLE_RECEPTION = "Nobatgy Receptionist"
ROLE_PATIENT = "Nobatgy Patient"
STAFF_FRAPPE_ROLES = (ROLE_ADMIN, ROLE_DOCTOR, ROLE_RECEPTION)

CLINIC_ROLES = ("Owner", "Admin", "Doctor", "Receptionist", "Nurse", "Accountant")
ADMIN_CLINIC_ROLES = ("Owner", "Admin")

# Clinic role -> Frappe roles granted while that clinic is active.
ROLE_MAP: dict[str, tuple[str, ...]] = {
	"Owner": (ROLE_ADMIN,),
	"Admin": (ROLE_ADMIN,),
	"Doctor": (ROLE_DOCTOR,),
	"Receptionist": (ROLE_RECEPTION,),
	"Nurse": (ROLE_RECEPTION,),
	"Accountant": (ROLE_RECEPTION,),
}

# Every record of these doctypes belongs to exactly one clinic.
TENANT_DOCTYPES: tuple[str, ...] = (
	"Appointment",
	"Clinical Note",
	"Clinic Expense",
	"Clinic Member",
	"Consultation Type",
	"Doctor",
	"Doctor Favorite Medicine",
	"Family Account",
	"Insurance Company",
	"Investigation Upload Link",
	"Medical Template",
	"Patient",
	"Patient Investigation",
	"Prescription",
	"Prescription Template",
	"Queue View Link",
	"Secure Document Link",
	"WhatsApp Message Log",
)

# Tenant doctypes where a platform-level row may legitimately have no clinic
# (e.g. an inbound WhatsApp message from an unknown number). Such rows are invisible to tenants.
CLINIC_OPTIONAL_DOCTYPES: tuple[str, ...] = ("WhatsApp Message Log",)

# Shared catalogue rows (clinic empty) + optional clinic-private rows.
SHARED_DOCTYPES: tuple[str, ...] = ("Medicine",)

INACTIVE_SUBSCRIPTIONS = ("Suspended", "Cancelled")


# --------------------------------------------------------------------------------------
# Identity helpers
# --------------------------------------------------------------------------------------


def _user(user: str | None = None) -> str:
	return user or frappe.session.user


def is_platform_user(user: str | None = None) -> bool:
	user = _user(user)
	if user == "Administrator":
		return True
	return "System Manager" in frappe.get_roles(user)


def can_open_desk_app() -> bool:
	"""apps-screen permission: only platform operators get the Desk tile."""
	return is_platform_user()


def website_home_page(user: str | None = None) -> str | None:
	"""Home page hook: everyone except platform operators uses the React SPA."""
	user = user or frappe.session.user
	if user != "Guest" and is_platform_user(user):
		return None
	return "frontend"


def _request_cache() -> dict:
	if not hasattr(frappe.local, "nobatgy_tenancy"):
		frappe.local.nobatgy_tenancy = {}
	return frappe.local.nobatgy_tenancy


def clear_request_cache() -> None:
	if hasattr(frappe.local, "nobatgy_tenancy"):
		frappe.local.nobatgy_tenancy = {}


def get_memberships(user: str | None = None) -> list[dict[str, Any]]:
	"""Active memberships of `user` in clinics that are active and not suspended."""
	user = _user(user)
	if user == "Guest":
		return []
	cache = _request_cache()
	key = ("memberships", user)
	if key in cache:
		return cache[key]

	member = frappe.qb.DocType("Clinic Member")
	clinic = frappe.qb.DocType("Clinic")
	rows = (
		frappe.qb.from_(member)
		.join(clinic)
		.on(clinic.name == member.clinic)
		.select(
			member.name.as_("member"),
			member.clinic,
			member.role,
			member.doctor,
			clinic.clinic_name,
			clinic.clinic_name_ar,
			clinic.logo,
			clinic.specialty,
			clinic.subscription_status,
			clinic.plan,
		)
		.where(member.user == user)
		.where(member.status == "Active")
		.where(clinic.is_active == 1)
		.where(clinic.subscription_status.notin(INACTIVE_SUBSCRIPTIONS))
		.orderby(member.creation)
		.run(as_dict=True)
	)
	cache[key] = rows
	return rows


def get_membership(clinic: str | None, user: str | None = None) -> dict[str, Any] | None:
	if not clinic:
		return None
	for row in get_memberships(user):
		if row.clinic == clinic:
			return row
	return None


def get_active_clinic(user: str | None = None) -> str | None:
	"""Clinic the user is currently working in (None for guests / users without clinics)."""
	user = _user(user)
	if user == "Guest":
		return None
	cache = _request_cache()
	key = ("active", user)
	if key in cache:
		return cache[key]

	preferred = frappe.defaults.get_user_default(ACTIVE_CLINIC_KEY, user)
	memberships = get_memberships(user)
	active = None
	if preferred and any(m.clinic == preferred for m in memberships):
		active = preferred
	elif memberships:
		active = memberships[0].clinic
	elif preferred and is_platform_user(user) and frappe.db.exists("Clinic", preferred):
		active = preferred

	cache[key] = active
	return active


def require_clinic(user: str | None = None) -> str:
	clinic = get_active_clinic(user)
	if not clinic:
		frappe.throw(
			_("Your account is not linked to an active clinic."),
			frappe.PermissionError,
			title=_("No clinic"),
		)
	return clinic


def get_clinic_role(user: str | None = None) -> str | None:
	"""Role held in the active clinic. Platform users without membership act as Admin."""
	user = _user(user)
	clinic = get_active_clinic(user)
	membership = get_membership(clinic, user)
	if membership:
		return membership.role
	if clinic and is_platform_user(user):
		return "Admin"
	return None


def is_clinic_admin(user: str | None = None) -> bool:
	return get_clinic_role(user) in ADMIN_CLINIC_ROLES


def require_clinic_admin() -> str:
	clinic = require_clinic()
	if not is_clinic_admin():
		frappe.throw(_("Only clinic administrators can do this."), frappe.PermissionError)
	return clinic


def require_clinic_role(*roles: str) -> str:
	"""Require one of the clinic roles (admins always pass)."""
	clinic = require_clinic()
	role = get_clinic_role()
	if role in ADMIN_CLINIC_ROLES or role in roles:
		return clinic
	frappe.throw(_("You do not have access to this action in this clinic."), frappe.PermissionError)
	return clinic


def current_doctor(user: str | None = None) -> str | None:
	"""Active Doctor profile of the user inside the active clinic."""
	user = _user(user)
	clinic = get_active_clinic(user)
	if not clinic:
		return None
	membership = get_membership(clinic, user)
	if membership and membership.doctor:
		status = frappe.db.get_value("Doctor", membership.doctor, "status")
		if status in (None, "", "Active"):
			return membership.doctor
	return frappe.db.get_value(
		"Doctor", {"user": user, "clinic": clinic, "status": "Active"}, "name"
	)


# --------------------------------------------------------------------------------------
# Tenant-scoped data access helpers (for whitelisted APIs)
# --------------------------------------------------------------------------------------


def tenant_filters(filters: dict | None = None, clinic: str | None = None) -> dict:
	"""Return a filters dict pinned to the active clinic."""
	out = dict(filters or {})
	out["clinic"] = clinic or require_clinic()
	return out


def assert_same_clinic(doctype: str, name: str | None, clinic: str | None = None) -> str | None:
	"""Throw if `name` does not belong to the active clinic. Returns the record's clinic."""
	if not name:
		return None
	clinic = clinic or require_clinic()
	owner = frappe.db.get_value(doctype, name, "clinic")
	if owner is None and not frappe.db.exists(doctype, name):
		frappe.throw(_("{0} {1} not found").format(_(doctype), name), frappe.DoesNotExistError)
	if owner != clinic:
		# Do not leak existence of other tenants' records.
		frappe.throw(_("{0} {1} not found").format(_(doctype), name), frappe.DoesNotExistError)
	return owner


def get_tenant_doc(doctype: str, name: str, clinic: str | None = None):
	"""frappe.get_doc that refuses records from other clinics."""
	assert_same_clinic(doctype, name, clinic)
	return frappe.get_doc(doctype, name)


# --------------------------------------------------------------------------------------
# Per-clinic settings (fall back to platform-level Clinic Settings)
# --------------------------------------------------------------------------------------

SETTING_DEFAULTS: dict[str, Any] = {
	"allow_multiple_inside": 0,
	"doctor_can_call_next": 1,
	"reception_queue_alert_sound": 1,
	"require_payment_before_inside": 1,
	"allow_shared_mobile": 0,
	"queue_link_extra_hours": 6,
	"investigation_upload_expiry_hours": 72,
	"whatsapp_enabled": 0,
	"reminder_hours_before": 24,
	"no_show_recovery_enabled": 1,
	"no_show_cooldown_days": 7,
	"document_share_expiry_hours": 72,
	"currency": "EGP",
}


def get_clinic_setting(fieldname: str, clinic: str | None = None, default: Any = None) -> Any:
	clinic = clinic or get_active_clinic()
	value = None
	if clinic:
		value = frappe.get_cached_value("Clinic", clinic, fieldname)
	if value is None:
		value = SETTING_DEFAULTS.get(fieldname, default)
	return value


def clinic_flag(fieldname: str, clinic: str | None = None) -> bool:
	value = get_clinic_setting(fieldname, clinic)
	try:
		return bool(int(value or 0))
	except (TypeError, ValueError):
		return bool(value)


# --------------------------------------------------------------------------------------
# Role sync (Frappe roles follow the active clinic)
# --------------------------------------------------------------------------------------


def roles_for_membership(membership: dict | None) -> set[str]:
	if not membership:
		return set()
	roles = set(ROLE_MAP.get(membership.get("role") or "", ()))
	if membership.get("doctor"):
		roles.add(ROLE_DOCTOR)
	return roles


def sync_user_roles(user: str | None = None) -> bool:
	"""Make the user's Nobatgy staff roles match the role held in the active clinic.

	Returns True when roles changed.
	"""
	user = _user(user)
	if user in ("Guest", "Administrator"):
		return False
	clinic = get_active_clinic(user)
	membership = get_membership(clinic, user)
	if not membership and is_platform_user(user):
		return False

	wanted = roles_for_membership(membership)
	current = set(frappe.get_roles(user)).intersection(STAFF_FRAPPE_ROLES)
	if wanted == current:
		return False

	user_doc = frappe.get_doc("User", user)
	user_doc.flags.ignore_permissions = True
	keep = [r for r in user_doc.roles if r.role not in STAFF_FRAPPE_ROLES]
	user_doc.set("roles", keep)
	for role in sorted(wanted):
		user_doc.append("roles", {"role": role})
	user_doc.save(ignore_permissions=True)
	frappe.clear_cache(user=user)
	clear_request_cache()
	return True


def set_active_clinic(clinic: str, user: str | None = None) -> None:
	user = _user(user)
	if not get_membership(clinic, user) and not is_platform_user(user):
		frappe.throw(_("You are not a member of this clinic."), frappe.PermissionError)
	frappe.defaults.set_user_default(ACTIVE_CLINIC_KEY, clinic, user)
	clear_request_cache()
	sync_user_roles(user)


# --------------------------------------------------------------------------------------
# Hooks
# --------------------------------------------------------------------------------------


def _sql_clinic(clinic: str | None) -> str:
	return frappe.db.escape(clinic or "")


def permission_query_conditions(user: str | None = None, doctype: str | None = None) -> str:
	user = _user(user)
	if is_platform_user(user):
		return ""
	clinic = get_active_clinic(user)

	if doctype == "Clinic":
		return f"`tabClinic`.`name` = {_sql_clinic(clinic)}" if clinic else "1=0"

	if doctype in SHARED_DOCTYPES:
		base = f"ifnull(`tab{doctype}`.`clinic`, '') = ''"
		if clinic:
			return f"({base} or `tab{doctype}`.`clinic` = {_sql_clinic(clinic)})"
		return base

	if not clinic:
		# Patient-portal users only ever see their own Patient record.
		if doctype == "Patient":
			return f"`tabPatient`.`email` = {frappe.db.escape(user)}"
		return "1=0"

	return f"`tab{doctype}`.`clinic` = {_sql_clinic(clinic)}"


def has_permission(doc, ptype: str | None = None, user: str | None = None, debug: bool = False) -> bool:
	user = _user(user)
	if is_platform_user(user):
		return True
	clinic = get_active_clinic(user)
	doctype = doc.doctype

	if doctype == "Clinic":
		if doc.is_new():
			return False
		return bool(clinic) and doc.name == clinic

	record_clinic = doc.get("clinic")
	if doctype in SHARED_DOCTYPES:
		if not record_clinic:
			if doc.is_new() and clinic:
				return True  # becomes a clinic-private row in before_validate
			# Shared catalogue: anyone may read, only platform may edit.
			return ptype in (None, "read", "select", "print", "report")
		return bool(clinic) and record_clinic == clinic

	if not clinic:
		if doctype == "Patient" and ptype in (None, "read", "select", "print"):
			return bool(doc.get("email")) and doc.get("email") == user
		return False

	if doc.is_new() and not record_clinic:
		return True  # stamped in before_validate
	return record_clinic == clinic


def before_validate(doc, method: str | None = None) -> None:
	"""Stamp + guard the clinic on every tenant record."""
	if frappe.flags.in_install or frappe.flags.in_migrate or frappe.flags.in_patch:
		return
	if frappe.flags.nobatgy_skip_tenant_guard:
		return

	user = frappe.session.user
	clinic = get_active_clinic(user)
	shared = doc.doctype in SHARED_DOCTYPES

	if not doc.get("clinic") and clinic:
		if not shared:
			doc.clinic = clinic
		elif doc.is_new() and not is_platform_user(user):
			# Rows clinic staff add to a shared catalogue stay private to their clinic.
			doc.clinic = clinic

	if (
		not shared
		and not doc.get("clinic")
		and doc.doctype in TENANT_DOCTYPES
		and doc.doctype not in CLINIC_OPTIONAL_DOCTYPES
	):
		frappe.throw(_("Clinic is required for {0}").format(_(doc.doctype)))

	# Tenant users may only write inside their active clinic.
	if user not in ("Guest", "Administrator") and not is_platform_user(user):
		if doc.get("clinic") and doc.clinic != clinic:
			frappe.throw(_("You cannot save records for another clinic."), frappe.PermissionError)
		if not doc.is_new() and doc.has_value_changed("clinic"):
			frappe.throw(_("Clinic cannot be changed."), frappe.PermissionError)

	validate_links_same_clinic(doc)


def validate_links_same_clinic(doc) -> None:
	"""Every Link to a tenant doctype must point at a record of the same clinic."""
	record_clinic = doc.get("clinic")
	if not record_clinic:
		return
	_check_link_fields(doc, doc.meta, record_clinic)
	for table_field in doc.meta.get_table_fields():
		child_meta = frappe.get_meta(table_field.options)
		for row in doc.get(table_field.fieldname) or []:
			_check_link_fields(row, child_meta, record_clinic)


def _check_link_fields(row, meta, record_clinic: str) -> None:
	for df in meta.get_link_fields():
		target = df.options
		value = row.get(df.fieldname)
		if not value or df.fieldname == "clinic":
			continue
		if target in TENANT_DOCTYPES:
			other = frappe.db.get_value(target, value, "clinic")
			if other and other != record_clinic:
				frappe.throw(
					_("{0} {1} belongs to another clinic.").format(_(target), value),
					frappe.PermissionError,
				)
		elif target in SHARED_DOCTYPES:
			other = frappe.db.get_value(target, value, "clinic")
			if other and other != record_clinic:
				frappe.throw(
					_("{0} {1} belongs to another clinic.").format(_(target), value),
					frappe.PermissionError,
				)


def on_session_creation(login_manager=None) -> None:
	"""Align roles with the active clinic right after login."""
	try:
		sync_user_roles(frappe.session.user)
	except Exception:
		frappe.log_error(title="Nobatgy: role sync on login failed")


# --------------------------------------------------------------------------------------
# Realtime
# --------------------------------------------------------------------------------------


def clinic_member_users(clinic: str) -> list[str]:
	return frappe.get_all(
		"Clinic Member",
		filters={"clinic": clinic, "status": "Active"},
		pluck="user",
		ignore_permissions=True,
	)


def publish_clinic_event(event: str, message: dict, clinic: str | None, after_commit: bool = True) -> None:
	"""Realtime event delivered only to the clinic's own staff (never site-wide)."""
	if not clinic:
		return
	for user in set(clinic_member_users(clinic)):
		frappe.publish_realtime(event, message, user=user, after_commit=after_commit)
