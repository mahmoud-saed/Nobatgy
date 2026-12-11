# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


class Prescription(Document):
	def validate(self):
		self.title = f"{self.patient_name or self.patient} — {self.prescription_date}"
		# Drafts may be opened empty from the consultation shell; Approved requires items.
		if self.prescription_status != "Draft" and not self.items and not self.investigations:
			frappe.throw(frappe._("Add at least one medicine or investigation"))
		self.investigations = [row for row in (self.investigations or []) if (row.test_name or "").strip()]
		for row in self.items or []:
			if row.medicine and not row.medicine_name:
				row.medicine_name = frappe.db.get_value("Medicine", row.medicine, "brand_name")
		if self.prescription_status == "Approved":
			self.approved_on = self.approved_on or now_datetime()
			self.approved_by = self.approved_by or frappe.session.user
		else:
			self.approved_on = None
			self.approved_by = None
