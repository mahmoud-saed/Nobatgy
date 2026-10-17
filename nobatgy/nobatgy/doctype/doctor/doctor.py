# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class Doctor(Document):
	def validate(self):
		if self.user:
			existing = frappe.db.exists("Doctor", {"user": self.user, "name": ["!=", self.name or ""]})
			if existing:
				frappe.throw(frappe._("User {0} is already linked to Doctor {1}").format(self.user, existing))
