# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Idempotent medicine catalogue import from the local merged CSV."""

from __future__ import annotations

import csv
import re
from pathlib import Path

import frappe
from frappe.utils import now_datetime

from nobatgy.nobatgy.medicine.normalize import build_normalized_key, clean_text

CATALOGUE_PATH = Path(__file__).resolve().parent / "data" / "egyptian_medicines.csv"
DATA_SOURCE = "local-catalogue"
BATCH_SIZE = 200


def run_import(import_run: str) -> None:
	doc = frappe.get_doc("Medicine Import Run", import_run)
	doc.db_set({"status": "Running", "started_on": now_datetime(), "error_log": ""})

	stats = {"created": 0, "updated": 0, "skipped": 0, "flagged": 0, "notes": []}
	try:
		_import_local_catalogue(stats)
		doc.db_set(
			{
				"status": "Completed",
				"completed_on": now_datetime(),
				"created_count": stats["created"],
				"updated_count": stats["updated"],
				"skipped_count": stats["skipped"],
				"flagged_duplicates": stats["flagged"],
				"error_log": "\n".join(stats["notes"][-50:]),
			}
		)
	except Exception:
		frappe.log_error(title=f"Medicine import failed: {import_run}")
		doc.db_set(
			{
				"status": "Failed",
				"completed_on": now_datetime(),
				"error_log": frappe.get_traceback(),
			}
		)
		raise


def _import_local_catalogue(stats: dict) -> None:
	if not CATALOGUE_PATH.is_file():
		frappe.throw(f"Local medicine catalogue not found: {CATALOGUE_PATH}")

	seen_keys: dict[str, str] = {}
	batch: list[dict] = []
	total = 0

	with CATALOGUE_PATH.open(newline="", encoding="utf-8") as handle:
		for idx, row in enumerate(csv.DictReader(handle)):
			total += 1
			mapped = map_local_row(row, idx)
			if not mapped or not mapped.get("brand_name"):
				stats["skipped"] += 1
				continue

			mapped["normalized_key"] = build_normalized_key(
				mapped.get("brand_name"),
				mapped.get("strength"),
				mapped.get("dosage_form"),
				mapped.get("manufacturer"),
			)
			mapped["last_imported_on"] = now_datetime()

			key = mapped["normalized_key"]
			if key in seen_keys:
				mapped["duplicate_review"] = 1
				stats["flagged"] += 1
			else:
				seen_keys[key] = mapped["source_record_id"]
				mapped["duplicate_review"] = int(row.get("duplicate_review") or 0)

			batch.append(mapped)
			if len(batch) >= BATCH_SIZE:
				_upsert_batch(batch, stats)
				batch = []
				frappe.db.commit()

	if batch:
		_upsert_batch(batch, stats)
		frappe.db.commit()

	stats["notes"].append(f"local-catalogue: processed {total} rows from {CATALOGUE_PATH.name}")


def map_local_row(row: dict, idx: int) -> dict | None:
	brand = (row.get("brand_name") or "").strip()
	if not brand:
		return None

	source_record_id = (row.get("source_record_ids") or "").strip() or f"local-{idx}"
	# Keep ID stable and short enough for Data field usage.
	if len(source_record_id) > 140:
		source_record_id = f"local-{idx}-{_slug(brand)[:40]}"

	alts = (row.get("alternative_names") or "").strip()
	ar = (row.get("brand_name_ar") or "").strip()
	if ar and ar not in alts:
		alts = " | ".join(p for p in [alts, ar] if p)

	return {
		"brand_name": brand[:140],
		"brand_name_ar": ar[:140],
		"generic_name": (row.get("generic_name") or "").strip()[:140],
		"manufacturer": (row.get("manufacturer") or "").strip()[:140],
		"category": (row.get("category") or "").strip()[:140],
		"dosage_form": (row.get("dosage_form") or "").strip()[:140],
		"strength": (row.get("strength") or "").strip()[:140],
		"alternative_names": alts[:500],
		"specialty_tags": (row.get("sources") or "").strip()[:140],
		"data_source": DATA_SOURCE,
		"source_record_id": source_record_id[:140],
	}


def _slug(value: str) -> str:
	return re.sub(r"[^a-zA-Z0-9]+", "-", value).strip("-").lower()


def _upsert_batch(rows: list[dict], stats: dict) -> None:
	for row in rows:
		existing = frappe.db.get_value(
			"Medicine",
			{"data_source": row["data_source"], "source_record_id": row["source_record_id"]},
			"name",
		)
		if existing:
			frappe.db.set_value(
				"Medicine",
				existing,
				{
					"brand_name": row["brand_name"],
					"brand_name_ar": row.get("brand_name_ar"),
					"generic_name": row.get("generic_name"),
					"manufacturer": row.get("manufacturer"),
					"category": row.get("category"),
					"dosage_form": row.get("dosage_form"),
					"strength": row.get("strength"),
					"alternative_names": row.get("alternative_names"),
					"specialty_tags": row.get("specialty_tags"),
					"normalized_key": row["normalized_key"],
					"duplicate_review": row.get("duplicate_review") or 0,
					"last_imported_on": row["last_imported_on"],
					"is_active": 1,
				},
				update_modified=True,
			)
			stats["updated"] += 1
			continue

		other = frappe.db.get_value(
			"Medicine",
			{"normalized_key": row["normalized_key"], "name": ["!=", ""]},
			"name",
		)
		if other and clean_text(row["normalized_key"]):
			row["duplicate_review"] = 1
			stats["flagged"] += 1

		doc = frappe.get_doc({"doctype": "Medicine", **row, "is_active": 1})
		doc.insert(ignore_permissions=True)
		stats["created"] += 1
