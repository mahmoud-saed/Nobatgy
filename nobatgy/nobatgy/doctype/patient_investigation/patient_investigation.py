# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


class PatientInvestigation(Document):
	def before_insert(self):
		if not self.uploaded_on:
			self.uploaded_on = now_datetime()
		if not self.uploaded_by:
			self.uploaded_by = frappe.session.user
