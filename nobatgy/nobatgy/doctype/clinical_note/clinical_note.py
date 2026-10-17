# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


class ClinicalNote(Document):
	def validate(self):
		self.title = f"{self.patient_name or self.patient} — {self.consultation_date}"
		if self.note_status == "Approved":
			if not self.approved_on:
				self.approved_on = now_datetime()
			if not self.approved_by:
				self.approved_by = frappe.session.user
		else:
			self.approved_on = None
			self.approved_by = None
