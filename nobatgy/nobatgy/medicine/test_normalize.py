# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from nobatgy.nobatgy.medicine.import_medicines import map_eg_drugs, map_egyptian_drug_database
from nobatgy.nobatgy.medicine.normalize import build_normalized_key


def test_normalized_key():
	assert build_normalized_key("Panadol 500", "500 mg", "Tablet", "GSK") == "panadol 500|500 mg|tablet|gsk"


def test_map_egyptian_drug_database():
	row = map_egyptian_drug_database(
		{
			"commercial_name_en": "TEST DRUG 500 MG",
			"commercial_name_ar": "اختبار",
			"scientific_name": "Paracetamol",
			"manufacturer": "ACME",
			"drug_class": "ANALGESIC",
			"route": "ORAL.SOLID",
		},
		0,
	)
	assert row["brand_name"] == "TEST DRUG 500 MG"
	assert row["source_record_id"].startswith("edd-0-")


def test_map_eg_drugs():
	row = map_eg_drugs({"id": 42, "name": "Test Syrup", "active": "X", "company": "Y"}, 0)
	assert row["source_record_id"] == "egd-42"
	assert row["brand_name"] == "Test Syrup"
