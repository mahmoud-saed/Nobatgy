# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from frappe.model.document import Document

from nobatgy.patient_services.family import (
	clear_all_patient_links,
	sync_patient_links,
	validate_family_members,
)
from nobatgy.utils.phone import normalize_egyptian_mobile


class FamilyAccount(Document):
	def validate(self):
		self.primary_mobile_normalized = normalize_egyptian_mobile(self.primary_mobile) or ""
		validate_family_members(self)

	def on_update(self):
		# Also runs after insert via Frappe post-save hooks.
		sync_patient_links(self)

	def on_trash(self):
		clear_all_patient_links(self.name)
