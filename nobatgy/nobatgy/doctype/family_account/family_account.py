# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document

from nobatgy.utils.phone import normalize_egyptian_mobile


class FamilyAccount(Document):
	def validate(self):
		self.primary_mobile_normalized = normalize_egyptian_mobile(self.primary_mobile) or ""
