# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Provider factory — resolve Clinic Settings into a WhatsAppProvider."""

from __future__ import annotations

import frappe

from nobatgy.messaging.providers.base import WhatsAppProvider
from nobatgy.messaging.providers.meta import MetaWhatsAppProvider
from nobatgy.messaging.providers.mock import MockWhatsAppProvider


def get_provider() -> WhatsAppProvider:
	"""Build the configured provider or raise ``frappe.ValidationError``.

	Callers in the send worker should catch and mark the Message Log Failed.
	"""
	settings = frappe.get_cached_doc("Clinic Settings")
	provider_name = (settings.whatsapp_provider or "Meta").strip()

	if provider_name == "Mock":
		return MockWhatsAppProvider()

	if provider_name == "Meta":
		token = ""
		if settings.get("whatsapp_access_token"):
			try:
				token = settings.get_password("whatsapp_access_token") or ""
			except Exception:
				token = ""
		return MetaWhatsAppProvider(
			phone_number_id=settings.whatsapp_phone_number_id or "",
			access_token=token,
		)

	frappe.throw(frappe._("Unsupported WhatsApp provider: {0}").format(provider_name))
