# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""SaaS APIs: clinic signup, clinic switching, clinic profile/settings, staff management."""

from __future__ import annotations

from typing import Any

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils import add_days, cint, cstr, today, validate_email_address
from frappe.utils.password import update_password

from nobatgy import tenancy
from nobatgy.utils.phone import normalize_egyptian_mobile

TRIAL_DAYS = 14

# Starter services created for every new clinic (Arabic-first, editable later).
DEFAULT_SERVICES = (
	{"type_name": "Consultation", "type_name_ar": "كشف", "default_price": 300, "duration_minutes": 20},
	{
		"type_name": "Follow-up",
		"type_name_ar": "استشارة / متابعة",
		"default_price": 150,
		"duration_minutes": 15,
		"is_follow_up": 1,
	},
	{"type_name": "Urgent Visit", "type_name_ar": "كشف مستعجل", "default_price": 450, "duration_minutes": 20},
)

SPECIALTY_SERVICES: dict[str, tuple[dict, ...]] = {
	"Dentistry": (
		{"type_name": "Scaling & Polishing", "type_name_ar": "تنظيف جير", "default_price": 500, "duration_minutes": 30},
		{"type_name": "Filling", "type_name_ar": "حشو", "default_price": 600, "duration_minutes": 45},
		{"type_name": "Extraction", "type_name_ar": "خلع", "default_price": 400, "duration_minutes": 30},
	),
	"Physiotherapy": (
		{"type_name": "Therapy Session", "type_name_ar": "جلسة علاج طبيعي", "default_price": 250, "duration_minutes": 45},
	),
	"Dermatology": (
		{"type_name": "Laser Session", "type_name_ar": "جلسة ليزر", "default_price": 800, "duration_minutes": 30},
	),
	"Obstetrics & Gynecology": (
		{"type_name": "Ultrasound", "type_name_ar": "سونار", "default_price": 400, "duration_minutes": 20},
	),
	"Ophthalmology": (
		{"type_name": "Vision Test", "type_name_ar": "قياس نظر", "default_price": 200, "duration_minutes": 15},
	),
	"Nutrition": (
		{"type_name": "Diet Follow-up", "type_name_ar": "متابعة نظام غذائي", "default_price": 200, "duration_minutes": 20},
	),
}

PROFILE_FIELDS = (
	"clinic_name",
	"clinic_name_ar",
	"specialty",
	"default_language",
	"phone",
	"whatsapp_number",
	"email",
	"governorate",
	"city",
	"address",
	"map_url",
	"logo",
	"stamp",
	"brand_color",
	"print_header",
	"print_footer",
	"working_days",
	"slot_minutes",
	"opening_time",
	"closing_time",
	"require_payment_before_inside",
	"allow_multiple_inside",
	"doctor_can_call_next",
	"reception_queue_alert_sound",
	"allow_shared_mobile",
	"queue_link_extra_hours",
	"investigation_upload_expiry_hours",
	"whatsapp_enabled",
	"reminder_hours_before",
	"no_show_recovery_enabled",
	"no_show_cooldown_days",
	"document_share_expiry_hours",
)

READONLY_FIELDS = (
	"name",
	"currency",
	"plan",
	"subscription_status",
	"trial_ends_on",
	"subscription_ends_on",
	"max_doctors",
	"max_staff",
	"clinic_owner",
	"is_active",
)


# --------------------------------------------------------------------------------------
# Signup / onboarding
# --------------------------------------------------------------------------------------


def _clean(value: Any) -> str:
	return cstr(value).strip()


def _validate_password(password: str) -> None:
	if len(password or "") < 8:
		frappe.throw(_("Password must be at least 8 characters."))


def _split_name(full_name: str) -> tuple[str, str | None]:
	parts = full_name.split(None, 1)
	return parts[0], (parts[1] if len(parts) > 1 else None)


def _create_user(full_name: str, email: str, mobile: str | None, password: str | None, language: str) -> str:
	first, last = _split_name(full_name)
	user = frappe.get_doc(
		{
			"doctype": "User",
			"email": email,
			"first_name": first,
			"last_name": last,
			"mobile_no": mobile or None,
			"enabled": 1,
			"user_type": "Website User",
			"send_welcome_email": 0,
			"language": "ar" if language == "Arabic" else "en",
		}
	)
	user.flags.ignore_permissions = True
	user.flags.no_welcome_mail = True
	user.insert(ignore_permissions=True)
	if password:
		update_password(user.name, password)
	return user.name


def _create_services(clinic: str, specialty: str | None) -> None:
	for row in DEFAULT_SERVICES + SPECIALTY_SERVICES.get(specialty or "", ()):
		frappe.get_doc({"doctype": "Consultation Type", "clinic": clinic, "is_active": 1, **row}).insert(
			ignore_permissions=True
		)


def provision_clinic(
	*,
	user: str,
	owner_name: str,
	clinic_name: str,
	specialty: str | None,
	mobile: str | None,
	governorate: str | None,
	is_doctor: bool,
	language: str,
	clinic_name_ar: str | None = None,
) -> dict[str, Any]:
	"""Create Clinic + owner membership (+ doctor profile + starter services)."""
	frappe.flags.nobatgy_skip_tenant_guard = True
	try:
		clinic = frappe.get_doc(
			{
				"doctype": "Clinic",
				"clinic_name": clinic_name,
				"clinic_name_ar": clinic_name_ar or (clinic_name if language == "Arabic" else None),
				"specialty": specialty or "General Practice",
				"phone": mobile,
				"whatsapp_number": mobile,
				"governorate": governorate or None,
				"default_language": language,
				"clinic_owner": user,
				"is_active": 1,
				"plan": "Trial",
				"subscription_status": "Trial",
				"trial_ends_on": add_days(today(), TRIAL_DAYS),
				"currency": "EGP",
			}
		)
		clinic.insert(ignore_permissions=True)

		doctor = None
		if is_doctor:
			doctor = frappe.get_doc(
				{
					"doctype": "Doctor",
					"doctor_name": owner_name,
					"specialty": specialty,
					"clinic": clinic.name,
					"user": user,
					"mobile": mobile,
					"email": user,
					"status": "Active",
				}
			)
			doctor.insert(ignore_permissions=True)

		frappe.get_doc(
			{
				"doctype": "Clinic Member",
				"clinic": clinic.name,
				"user": user,
				"role": "Owner",
				"status": "Active",
				"doctor": doctor.name if doctor else None,
				"mobile": mobile,
			}
		).insert(ignore_permissions=True)

		_create_services(clinic.name, specialty)
	finally:
		frappe.flags.nobatgy_skip_tenant_guard = False

	tenancy.clear_request_cache()
	tenancy.set_active_clinic(clinic.name, user)
	return {"clinic": clinic.name, "doctor": doctor.name if doctor else None}


@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=5, seconds=60 * 60)
def signup_clinic(
	clinic_name: str,
	owner_name: str,
	email: str,
	password: str,
	mobile: str | None = None,
	specialty: str | None = None,
	governorate: str | None = None,
	is_doctor: int | str | None = 1,
	language: str | None = "Arabic",
	clinic_name_ar: str | None = None,
) -> dict[str, Any]:
	"""Public self-service signup: creates the owner account and a fresh isolated clinic."""
	clinic_name = _clean(clinic_name)
	owner_name = _clean(owner_name)
	email = _clean(email).lower()
	language = language if language in ("Arabic", "English") else "Arabic"

	if not clinic_name or not owner_name:
		frappe.throw(_("Clinic name and your name are required."))
	if not validate_email_address(email):
		frappe.throw(_("Please enter a valid email address."))
	_validate_password(password)

	mobile_clean = _clean(mobile)
	if mobile_clean and not normalize_egyptian_mobile(mobile_clean):
		frappe.throw(_("Please enter a valid Egyptian mobile number."))

	if frappe.db.exists("User", email):
		frappe.throw(
			_("An account with this email already exists. Please sign in instead."),
			title=_("Account exists"),
		)

	user = _create_user(owner_name, email, mobile_clean, password, language)
	result = provision_clinic(
		user=user,
		owner_name=owner_name,
		clinic_name=clinic_name,
		clinic_name_ar=_clean(clinic_name_ar) or None,
		specialty=specialty,
		mobile=mobile_clean or None,
		governorate=governorate,
		is_doctor=bool(cint(is_doctor)),
		language=language,
	)
	frappe.db.commit()  # nosemgrep — persist before establishing the session

	frappe.local.login_manager.login_as(user)
	return {"user": user, **result}


@frappe.whitelist(methods=["POST"])
def create_clinic(
	clinic_name: str,
	specialty: str | None = None,
	mobile: str | None = None,
	governorate: str | None = None,
	is_doctor: int | str | None = 1,
	language: str | None = "Arabic",
	clinic_name_ar: str | None = None,
) -> dict[str, Any]:
	"""Logged-in user creates another clinic (owner of a branch / second practice)."""
	user = frappe.session.user
	if user == "Guest":
		frappe.throw(_("Please sign in first."), frappe.AuthenticationError)
	clinic_name = _clean(clinic_name)
	if not clinic_name:
		frappe.throw(_("Clinic name is required."))
	full_name = frappe.db.get_value("User", user, "full_name") or user
	return provision_clinic(
		user=user,
		owner_name=full_name,
		clinic_name=clinic_name,
		clinic_name_ar=_clean(clinic_name_ar) or None,
		specialty=specialty,
		mobile=_clean(mobile) or None,
		governorate=governorate,
		is_doctor=bool(cint(is_doctor)),
		language=language if language in ("Arabic", "English") else "Arabic",
	)


# --------------------------------------------------------------------------------------
# Clinic switching
# --------------------------------------------------------------------------------------


@frappe.whitelist()
def get_my_clinics() -> list[dict[str, Any]]:
	active = tenancy.get_active_clinic()
	return [
		{
			"clinic": m.clinic,
			"clinic_name": m.clinic_name,
			"clinic_name_ar": m.clinic_name_ar,
			"logo": m.logo,
			"specialty": m.specialty,
			"role": m.role,
			"plan": m.plan,
			"subscription_status": m.subscription_status,
			"is_active": m.clinic == active,
		}
		for m in tenancy.get_memberships()
	]


@frappe.whitelist(methods=["POST"])
def switch_clinic(clinic: str) -> dict[str, Any]:
	tenancy.set_active_clinic(clinic)
	return {"clinic": tenancy.get_active_clinic(), "role": tenancy.get_clinic_role()}


# --------------------------------------------------------------------------------------
# Clinic profile & settings
# --------------------------------------------------------------------------------------


@frappe.whitelist()
def get_clinic_profile() -> dict[str, Any]:
	clinic = tenancy.require_clinic()
	doc = frappe.get_doc("Clinic", clinic)
	data = {f: doc.get(f) for f in PROFILE_FIELDS + READONLY_FIELDS}
	data["can_edit"] = tenancy.is_clinic_admin()
	data["counts"] = {
		"doctors": frappe.db.count("Doctor", {"clinic": clinic, "status": "Active"}),
		"staff": frappe.db.count("Clinic Member", {"clinic": clinic, "status": "Active"}),
		"patients": frappe.db.count("Patient", {"clinic": clinic}),
	}
	return data


@frappe.whitelist(methods=["POST"])
def update_clinic_profile(values: dict | str) -> dict[str, Any]:
	clinic = tenancy.require_clinic_admin()
	values = frappe.parse_json(values) if isinstance(values, str) else (values or {})
	doc = frappe.get_doc("Clinic", clinic)
	for key, value in values.items():
		if key in PROFILE_FIELDS:
			doc.set(key, value)
	if not _clean(doc.clinic_name):
		frappe.throw(_("Clinic name is required."))
	if doc.working_days:
		valid = {"Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"}
		days = [d.strip() for d in doc.working_days.split(",") if d.strip()]
		if any(d not in valid for d in days):
			frappe.throw(_("Invalid working days."))
		doc.working_days = ",".join(days)
	doc.save(ignore_permissions=True)
	frappe.clear_document_cache("Clinic", clinic)
	return get_clinic_profile()


# --------------------------------------------------------------------------------------
# Staff management
# --------------------------------------------------------------------------------------


def _member_payload(row) -> dict[str, Any]:
	user = frappe.db.get_value(
		"User", row.user, ["full_name", "enabled", "last_login", "user_image", "mobile_no"], as_dict=True
	) or {}
	doctor = None
	if row.doctor:
		doctor = frappe.db.get_value(
			"Doctor", row.doctor, ["name", "doctor_name", "specialty", "status"], as_dict=True
		)
	return {
		"name": row.name,
		"user": row.user,
		"full_name": user.get("full_name") or row.full_name or row.user,
		"role": row.role,
		"status": row.status,
		"mobile": row.mobile or user.get("mobile_no"),
		"joined_on": row.joined_on,
		"last_login": user.get("last_login"),
		"user_image": user.get("user_image"),
		"enabled": user.get("enabled"),
		"doctor": doctor,
		"is_me": row.user == frappe.session.user,
	}


@frappe.whitelist()
def list_members() -> list[dict[str, Any]]:
	clinic = tenancy.require_clinic()
	rows = frappe.get_all(
		"Clinic Member",
		filters={"clinic": clinic},
		fields=["name", "user", "full_name", "role", "status", "doctor", "mobile", "joined_on"],
		order_by="status asc, creation asc",
	)
	return [_member_payload(r) for r in rows]


def _ensure_doctor_profile(clinic: str, member, specialty: str | None = None) -> str:
	if member.doctor:
		return member.doctor
	existing = frappe.db.get_value("Doctor", {"clinic": clinic, "user": member.user}, "name")
	if existing:
		return existing
	full_name = frappe.db.get_value("User", member.user, "full_name") or member.user
	doc = frappe.get_doc(
		{
			"doctype": "Doctor",
			"doctor_name": full_name,
			"clinic": clinic,
			"user": member.user,
			"email": member.user,
			"mobile": member.mobile,
			"specialty": specialty or frappe.db.get_value("Clinic", clinic, "specialty"),
			"status": "Active",
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


@frappe.whitelist(methods=["POST"])
def add_member(
	full_name: str,
	email: str,
	role: str,
	mobile: str | None = None,
	password: str | None = None,
	is_doctor: int | str | None = 0,
	specialty: str | None = None,
) -> dict[str, Any]:
	"""Add a staff member. New users get the given password; existing users simply join."""
	clinic = tenancy.require_clinic_admin()
	full_name = _clean(full_name)
	email = _clean(email).lower()
	if role not in tenancy.CLINIC_ROLES:
		frappe.throw(_("Invalid role."))
	if role == "Owner" and tenancy.get_clinic_role() != "Owner":
		frappe.throw(_("Only an owner can add another owner."), frappe.PermissionError)
	if not full_name or not validate_email_address(email):
		frappe.throw(_("Full name and a valid email are required."))

	if frappe.db.exists("User", email):
		if email == "administrator" or tenancy.is_platform_user(email):
			frappe.throw(_("This user cannot be added to a clinic."))
		user = email
	else:
		_validate_password(password or "")
		language = frappe.db.get_value("Clinic", clinic, "default_language") or "Arabic"
		user = _create_user(full_name, email, _clean(mobile) or None, password, language)

	member = frappe.get_doc(
		{
			"doctype": "Clinic Member",
			"clinic": clinic,
			"user": user,
			"role": role,
			"status": "Active",
			"mobile": _clean(mobile) or None,
		}
	)
	member.insert(ignore_permissions=True)

	if role == "Doctor" or cint(is_doctor):
		member.doctor = _ensure_doctor_profile(clinic, member, specialty)
		member.save(ignore_permissions=True)

	return _member_payload(member)


@frappe.whitelist(methods=["POST"])
def update_member(
	member: str,
	role: str | None = None,
	status: str | None = None,
	mobile: str | None = None,
	is_doctor: int | str | None = None,
	specialty: str | None = None,
) -> dict[str, Any]:
	clinic = tenancy.require_clinic_admin()
	doc = tenancy.get_tenant_doc("Clinic Member", member, clinic)
	me = tenancy.get_clinic_role()

	if doc.role == "Owner" and me != "Owner":
		frappe.throw(_("Only an owner can change another owner."), frappe.PermissionError)
	if role is not None:
		if role not in tenancy.CLINIC_ROLES:
			frappe.throw(_("Invalid role."))
		if role == "Owner" and me != "Owner":
			frappe.throw(_("Only an owner can promote to owner."), frappe.PermissionError)
		doc.role = role
	if status is not None:
		if status not in ("Active", "Inactive"):
			frappe.throw(_("Invalid status."))
		if doc.user == frappe.session.user and status == "Inactive":
			frappe.throw(_("You cannot deactivate yourself."))
		doc.status = status
	if mobile is not None:
		doc.mobile = _clean(mobile) or None
	if (is_doctor is not None and cint(is_doctor)) or doc.role == "Doctor":
		doc.doctor = _ensure_doctor_profile(clinic, doc, specialty)
	elif is_doctor is not None and not cint(is_doctor) and doc.role != "Doctor":
		doc.doctor = None
	doc.save(ignore_permissions=True)

	if doc.doctor:
		frappe.db.set_value(
			"Doctor", doc.doctor, "status", "Active" if doc.status == "Active" else "Inactive"
		)
	return _member_payload(doc)


@frappe.whitelist(methods=["POST"])
def reset_member_password(member: str, new_password: str) -> dict[str, Any]:
	"""Admin sets a new password — only for accounts that belong exclusively to this clinic."""
	clinic = tenancy.require_clinic_admin()
	doc = tenancy.get_tenant_doc("Clinic Member", member, clinic)
	_validate_password(new_password)
	other_clinics = frappe.db.count(
		"Clinic Member", {"user": doc.user, "clinic": ["!=", clinic]}
	)
	if other_clinics or tenancy.is_platform_user(doc.user):
		frappe.throw(
			_("This account is shared with another clinic. Ask the user to reset it from the login page."),
			frappe.PermissionError,
		)
	if doc.role == "Owner" and tenancy.get_clinic_role() != "Owner":
		frappe.throw(_("Only an owner can reset an owner's password."), frappe.PermissionError)
	update_password(doc.user, new_password)
	return {"ok": True}


# --------------------------------------------------------------------------------------
# Doctors (profiles may exist without a login, e.g. visiting doctors)
# --------------------------------------------------------------------------------------


@frappe.whitelist()
def list_doctors(include_inactive: int | str | None = 0) -> list[dict[str, Any]]:
	clinic = tenancy.require_clinic()
	filters: dict[str, Any] = {"clinic": clinic}
	if not cint(include_inactive):
		filters["status"] = "Active"
	rows = frappe.get_all(
		"Doctor",
		filters=filters,
		fields=[
			"name",
			"doctor_name",
			"doctor_name_ar",
			"title_prefix",
			"specialty",
			"status",
			"user",
			"mobile",
			"email",
			"working_days",
			"start_time",
			"end_time",
			"room",
			"color",
			"qualifications",
			"bio",
			"signature",
		],
		order_by="doctor_name asc",
	)
	return rows


DOCTOR_FIELDS = (
	"doctor_name",
	"doctor_name_ar",
	"title_prefix",
	"specialty",
	"status",
	"mobile",
	"email",
	"working_days",
	"start_time",
	"end_time",
	"room",
	"color",
	"qualifications",
	"bio",
	"signature",
)


@frappe.whitelist(methods=["POST"])
def save_doctor(values: dict | str, name: str | None = None) -> dict[str, Any]:
	clinic = tenancy.require_clinic_admin()
	values = frappe.parse_json(values) if isinstance(values, str) else (values or {})
	if name:
		doc = tenancy.get_tenant_doc("Doctor", name, clinic)
	else:
		doc = frappe.new_doc("Doctor")
		doc.clinic = clinic
	for key in DOCTOR_FIELDS:
		if key in values:
			doc.set(key, values[key])
	if not _clean(doc.doctor_name):
		frappe.throw(_("Doctor name is required."))
	doc.save(ignore_permissions=True)
	return doc.as_dict()



@frappe.whitelist(methods=["POST"])
def set_language(language: str) -> dict[str, Any]:
	"""Persist the SPA language on the user so server messages (frappe._) follow it."""
	if frappe.session.user == "Guest":
		return {"language": language}
	lang = "ar" if language == "ar" else "en"
	frappe.db.set_value("User", frappe.session.user, "language", lang)
	frappe.clear_cache(user=frappe.session.user)
	return {"language": lang}
