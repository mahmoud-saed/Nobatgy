# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Public investigation upload page (FR-28) — token only."""

from __future__ import annotations

import frappe
from frappe import _

from nobatgy.patient_services.upload_link import CATEGORIES, validate_upload_token

no_cache = 1


def get_context(context):
	context.no_cache = 1
	context.no_sidebar = 1
	context.show_sidebar = 0
	context.categories = list(CATEGORIES)

	token = (frappe.form_dict.get("token") or "").strip()
	context.token = token
	context.title = _("Upload Investigation")

	link = validate_upload_token(token) if token else None
	if not link:
		context.status = "invalid"
		context.message = _("This upload link is invalid, expired, revoked, or full.")
		return

	context.status = "ok"
	context.link = link
