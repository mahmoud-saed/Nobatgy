# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document

from nobatgy.nobatgy.medicine.normalize import build_normalized_key


class Medicine(Document):
	def validate(self):
		self.normalized_key = build_normalized_key(
			self.brand_name, self.strength, self.dosage_form, self.manufacturer
		)
