# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import secrets

import frappe
from frappe.model.document import Document
from frappe.utils import add_to_date, get_datetime, getdate


class QueueViewLink(Document):
	def before_insert(self):
		if not self.token:
			self.token = secrets.token_urlsafe(24)
		if not self.expires_on and self.appointment:
			self.expires_on = _default_queue_expiry(self.appointment)


def _default_queue_expiry(appointment: str):
	appt_date = frappe.db.get_value("Appointment", appointment, "appointment_date")
	hours = frappe.db.get_single_value("Clinic Settings", "queue_link_extra_hours") or 6
	day_end = get_datetime(f"{getdate(appt_date)} 23:59:59")
	return add_to_date(day_end, hours=int(hours))
