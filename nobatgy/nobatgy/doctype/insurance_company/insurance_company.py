# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt


class InsuranceCompany(Document):
	def validate(self):
		self.company_name = (self.company_name or "").strip()
		if flt(self.coverage_percent) < 0 or flt(self.coverage_percent) > 100:
			frappe.throw(_("Coverage % must be between 0 and 100"))
		duplicate = frappe.db.exists(
			"Insurance Company",
			{"clinic": self.clinic, "company_name": self.company_name, "name": ["!=", self.name or ""]},
		)
		if duplicate:
			frappe.throw(_("{0} is already registered").format(self.company_name))
