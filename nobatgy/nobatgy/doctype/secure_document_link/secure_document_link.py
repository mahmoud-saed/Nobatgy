# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import secrets

import frappe
from frappe.model.document import Document
from frappe.utils import add_to_date, now_datetime


class SecureDocumentLink(Document):
	def before_insert(self):
		if not self.token:
			self.token = secrets.token_urlsafe(24)
		if not self.created_by_user:
			self.created_by_user = frappe.session.user
		if not self.expires_on:
			from nobatgy.tenancy import get_clinic_setting

			hours = get_clinic_setting("document_share_expiry_hours", self.clinic) or 72
			self.expires_on = add_to_date(now_datetime(), hours=int(hours))

	def validate(self):
		if self.reference_doctype not in ("Clinical Note", "Prescription"):
			frappe.throw(frappe._("Only Clinical Note and Prescription can be shared"))
