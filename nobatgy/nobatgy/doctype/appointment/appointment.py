# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe.utils import get_datetime, now_datetime, today


class Appointment(Document):
	def validate(self):
		self.set_title()
		self.set_price_from_type_if_missing()
		self.assign_queue_number()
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

	def assign_queue_number(self):
		if self.queue_number:
			return
		if not (self.doctor and self.appointment_date):
			return
		last = frappe.db.sql(
			"""
			select max(queue_number) from `tabAppointment`
			where doctor=%s and appointment_date=%s and name!=%s
			""",
			(self.doctor, self.appointment_date, self.name or ""),
		)
		self.queue_number = (last[0][0] or 0) + 1

	def publish_queue_update(self):
		frappe.publish_realtime(
			"nobatgy_queue_update",
			{
				"appointment": self.name,
				"doctor": self.doctor,
				"clinic": self.clinic,
				"queue_status": self.queue_status,
				"appointment_date": str(self.appointment_date),
			},
			after_commit=True,
		)
