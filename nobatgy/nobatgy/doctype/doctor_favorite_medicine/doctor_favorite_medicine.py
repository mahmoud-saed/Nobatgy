# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class DoctorFavoriteMedicine(Document):
	def validate(self):
		exists = frappe.db.exists(
			"Doctor Favorite Medicine",
			{"doctor": self.doctor, "medicine": self.medicine, "name": ["!=", self.name or ""]},
		)
		if exists:
			frappe.throw(frappe._("Medicine already in favorites for this doctor"))
