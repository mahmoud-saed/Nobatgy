# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document

from nobatgy.utils.phone import normalize_egyptian_mobile


class Patient(Document):
	def validate(self):
		self.set_patient_name()
		self.mobile_normalized = normalize_egyptian_mobile(self.mobile) or ""

	def set_patient_name(self):
		parts = [self.first_name, self.middle_name, self.last_name]
		self.patient_name = " ".join(p.strip() for p in parts if p and p.strip())
