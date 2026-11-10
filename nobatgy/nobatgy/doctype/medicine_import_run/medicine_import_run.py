# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class MedicineImportRun(Document):
	def before_insert(self):
		self.source = self.source or "Local Catalogue"
		self.title = "Import Local Catalogue"
		self.status = self.status or "Draft"

	@frappe.whitelist()
	def start_import(self):
		if self.status in ("Queued", "Running"):
			frappe.throw(frappe._("Import already in progress"))
		self.db_set({"status": "Queued", "source": "Local Catalogue", "title": "Import Local Catalogue"})
		frappe.enqueue(
			"nobatgy.nobatgy.medicine.import_medicines.run_import",
			import_run=self.name,
			queue="long",
			timeout=3600,
			now=True,
		)
		return {"status": "Queued"}
