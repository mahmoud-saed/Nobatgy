# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Public token page for shared Clinical Notes / Prescriptions."""

from __future__ import annotations

import frappe
from frappe import _

from nobatgy.messaging.share import validate_token

no_cache = 1


def get_context(context):
	context.no_cache = 1
	context.no_sidebar = 1
	context.no_header = 0
	context.show_sidebar = 0

	token = (frappe.form_dict.get("token") or "").strip()
	payload = validate_token(token) if token else None

	if not payload:
		context.status = "invalid"
		context.title = _("Link unavailable")
		context.message = _("This link is invalid, expired, or has been revoked.")
		return

	context.status = "ok"
	context.title = payload.get("title") or _("Shared document")
	context.doc = payload
