# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from nobatgy.utils.patient_dedupe import validate_no_duplicate_patient
from nobatgy.utils.phone import normalize_egyptian_mobile


class Patient(Document):
	def validate(self):
		self.set_patient_name()
		self.sync_phones()
		self.mobile_normalized = normalize_egyptian_mobile(self.mobile) or ""
		self.sync_insurance_company()
		validate_no_duplicate_patient(self)

	def sync_insurance_company(self):
		"""Choosing a company adopts its default terms unless coverage was edited in the same save."""
		if not self.has_insurance:
			return
		if not self.insurance_company or not self.has_value_changed("insurance_company"):
			return
		coverage_edited = not self.is_new() and any(
			self.has_value_changed(f)
			for f in ("insurance_coverage_type", "insurance_coverage_percent", "insurance_coverage_amount")
		)
		if coverage_edited:
			return
		terms = frappe.db.get_value(
			"Insurance Company",
			self.insurance_company,
			["coverage_type", "coverage_percent", "coverage_amount"],
			as_dict=True,
		)
		if terms:
			self.insurance_coverage_type = terms.coverage_type or "Percent"
			self.insurance_coverage_percent = terms.coverage_percent
			self.insurance_coverage_amount = terms.coverage_amount

	def set_patient_name(self):
		parts = [self.first_name, self.middle_name, self.last_name]
		self.patient_name = " ".join(p.strip() for p in parts if p and p.strip())

	def sync_phones(self):
		"""Keep primary phone mirrored on Patient.mobile for search / WhatsApp / appointments."""
		# Seed child table from legacy single mobile when empty.
		if not self.get("phones") and self.mobile:
			self.append(
				"phones",
				{
					"phone": self.mobile,
					"phone_type": "Mobile",
					"is_primary": 1,
				},
			)

		seen_normalized: set[str] = set()
		primary_row = None
		for row in self.get("phones") or []:
			if not row.phone:
				continue
			row.phone = str(row.phone).strip()
			row.phone_normalized = normalize_egyptian_mobile(row.phone) or ""
			if row.phone_normalized:
				if row.phone_normalized in seen_normalized:
					frappe.throw(_("Duplicate phone number on this patient: {0}").format(row.phone))
				seen_normalized.add(row.phone_normalized)
			if row.is_primary:
				if primary_row:
					frappe.throw(_("Only one primary phone is allowed"))
				primary_row = row

		if self.get("phones") and not primary_row:
			self.phones[0].is_primary = 1
			primary_row = self.phones[0]
			if not primary_row.phone_normalized:
				primary_row.phone_normalized = normalize_egyptian_mobile(primary_row.phone) or ""

		if primary_row:
			self.mobile = primary_row.phone
			self.mobile_normalized = primary_row.phone_normalized or ""
		elif self.mobile:
			self.mobile_normalized = normalize_egyptian_mobile(self.mobile) or ""
