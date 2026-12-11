# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Turn free-text insurance providers into per-clinic Insurance Company records and link them."""

from __future__ import annotations

from collections import Counter, defaultdict

import frappe


def execute() -> None:
	providers: dict[str, Counter] = defaultdict(Counter)
	terms: dict[tuple[str, str], frappe._dict] = {}

	for row in frappe.get_all(
		"Patient",
		filters={"insurance_provider": ["is", "set"]},
		fields=["clinic", "insurance_provider", "insurance_coverage_type", "insurance_coverage_percent", "insurance_coverage_amount"],
	):
		name = (row.insurance_provider or "").strip()
		if row.clinic and name:
			providers[row.clinic][name] += 1
			terms.setdefault((row.clinic, name), row)

	for row in frappe.get_all(
		"Appointment",
		filters={"insurance_provider": ["is", "set"]},
		fields=["clinic", "insurance_provider"],
	):
		name = (row.insurance_provider or "").strip()
		if row.clinic and name:
			providers[row.clinic][name] += 1

	for clinic, names in providers.items():
		for provider in names:
			company = frappe.db.get_value("Insurance Company", {"clinic": clinic, "company_name": provider}, "name")
			if not company:
				t = terms.get((clinic, provider)) or frappe._dict()
				doc = frappe.get_doc(
					{
						"doctype": "Insurance Company",
						"clinic": clinic,
						"company_name": provider,
						"company_type": "Insurance Company",
						"is_active": 1,
						"coverage_type": t.insurance_coverage_type or "Percent",
						"coverage_percent": t.insurance_coverage_percent or 80,
						"coverage_amount": t.insurance_coverage_amount or 0,
					}
				)
				doc.insert(ignore_permissions=True)
				company = doc.name

			for doctype in ("Patient", "Appointment"):
				frappe.db.sql(
					f"""update `tab{doctype}` set insurance_company=%s
					where clinic=%s and trim(insurance_provider)=%s and ifnull(insurance_company,'')=''""",  # nosec
					(company, clinic, provider),
				)
