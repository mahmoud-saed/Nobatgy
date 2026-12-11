# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt, now_datetime, today


class Appointment(Document):
	def validate(self):
		self.set_title()
		self.set_price_from_type_if_missing()
		self.assign_queue_number()
		self.apply_patient_insurance_defaults()
		self.calculate_billing()
		self.validate_insurance_fields()
		self.sync_payment_status()
		if self.is_walk_in and not self.appointment_date:
			self.appointment_date = today()
		if self.is_walk_in and self.queue_status == "Booked":
			# Walk-ins enter waiting immediately unless reception chose another status.
			self.queue_status = "Waiting"
			if not self.arrival_time:
				self.arrival_time = now_datetime()

	def before_insert(self):
		if self.is_walk_in and self.queue_status in (None, "", "Booked"):
			self.queue_status = "Waiting"
			self.arrival_time = self.arrival_time or now_datetime()

	def on_update(self):
		self.publish_queue_update()

	def after_insert(self):
		self.publish_queue_update()
		from nobatgy.messaging.hooks import on_appointment_after_insert
		from nobatgy.patient_services.queue_link import on_appointment_after_insert as issue_queue_link

		on_appointment_after_insert(self)
		issue_queue_link(self)

	def set_title(self):
		doctor_name = frappe.db.get_value("Doctor", self.doctor, "doctor_name") if self.doctor else ""
		self.title = f"{self.patient_name or self.patient} / {doctor_name or self.doctor}"

	def set_price_from_type_if_missing(self):
		if self.consultation_type and self.consultation_price in (None, ""):
			self.consultation_price = frappe.db.get_value(
				"Consultation Type", self.consultation_type, "default_price"
			)

	def apply_patient_insurance_defaults(self):
		"""Prefill insurance snapshot from Patient when empty (visit keeps its own copy)."""
		if not self.patient:
			return
		if self.insurance_provider and self.insurance_policy_number and self.insurance_card:
			return

		row = frappe.db.get_value(
			"Patient",
			self.patient,
			[
				"has_insurance",
				"insurance_provider",
				"insurance_policy_number",
				"insurance_member_id",
				"insurance_card",
				"insurance_notes",
			],
			as_dict=True,
		)
		if not row or not row.has_insurance:
			return

		if not self.insurance_provider:
			self.insurance_provider = row.insurance_provider
		if not self.insurance_policy_number:
			self.insurance_policy_number = row.insurance_policy_number
		if not self.insurance_member_id:
			self.insurance_member_id = row.insurance_member_id
		if not self.insurance_card:
			self.insurance_card = row.insurance_card
		if not self.insurance_notes:
			self.insurance_notes = row.insurance_notes
		if self.payment_method in (None, "", "Cash") and row.insurance_provider:
			# Only nudge new docs toward Insurance; don't override explicit Cash.
			if self.is_new() and not self.get_doc_before_save():
				self.payment_method = "Insurance"

	def calculate_billing(self):
		price = flt(self.consultation_price)
		percent = flt(self.discount_percent)
		amount = flt(self.discount_amount)

		# Prefer percent when set; keep manual amount when percent is 0.
		if percent:
			amount = price * percent / 100.0
		amount = max(0.0, min(amount, price))
		self.discount_amount = amount
		self.amount_due = price - amount

	def validate_insurance_fields(self):
		if self.payment_method in ("Insurance", "Mixed") and not self.insurance_provider:
			frappe.throw(_("Insurance provider is required when payment method is {0}").format(self.payment_method))
		if flt(self.discount_percent) < 0 or flt(self.discount_percent) > 100:
			frappe.throw(_("Discount % must be between 0 and 100"))

	def sync_payment_status(self):
		paid = flt(self.amount_paid)
		due = flt(self.amount_due)

		if paid < 0:
			frappe.throw(_("Amount paid cannot be negative"))
		if paid > due:
			frappe.throw(_("Amount paid cannot exceed amount due"))

		status = self.payment_status or "Unpaid"
		if status not in ("Unpaid", "Paid", "Partial"):
			frappe.throw(_("Invalid payment status: {0}").format(status))

		# Explicit status shortcuts adjust amount; otherwise derive status from amount_paid.
		if status == "Unpaid":
			# Reception undo / mistake correction — always clear paid amount
			paid = 0
			self.amount_paid = 0
			self.payment_status = "Unpaid"
		elif status == "Paid":
			paid = due
			self.amount_paid = due
			self.payment_status = "Paid"
		elif due > 0 and paid >= due:
			self.payment_status = "Paid"
			self.amount_paid = due
		elif paid <= 0:
			self.payment_status = "Unpaid"
			self.amount_paid = 0
		else:
			self.payment_status = "Partial"

		before = self.get_doc_before_save()
		was = before.payment_status if before else None
		if self.payment_status == "Paid":
			if was != "Paid" or not self.paid_on:
				self.paid_on = now_datetime()
		else:
			self.paid_on = None

	def assign_queue_number(self):
		if self.queue_number:
			return
		if not (self.doctor and self.appointment_date):
			return
		last = frappe.db.sql(
			"""
			select max(queue_number) from `tabAppointment`
			where clinic=%s and doctor=%s and appointment_date=%s and name!=%s
			""",
			(self.clinic or "", self.doctor, self.appointment_date, self.name or ""),
		)
		self.queue_number = (last[0][0] or 0) + 1

	def publish_queue_update(self):
		from nobatgy.tenancy import publish_clinic_event

		publish_clinic_event(
			"nobatgy_queue_update",
			{
				"appointment": self.name,
				"doctor": self.doctor,
				"clinic": self.clinic,
				"queue_status": self.queue_status,
				"appointment_date": str(self.appointment_date),
			},
			self.clinic,
		)
