# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Normalize medicine fields for search keys and duplicate detection."""

from __future__ import annotations

import re


def clean_text(value: str | None) -> str:
	if not value:
		return ""
	text = str(value).strip().lower()
	text = re.sub(r"\s+", " ", text)
	return text


def build_normalized_key(
	brand_name: str | None,
	strength: str | None,
	dosage_form: str | None,
	manufacturer: str | None,
) -> str:
	parts = [
		clean_text(brand_name),
		clean_text(strength),
		clean_text(dosage_form),
		clean_text(manufacturer),
	]
	return "|".join(parts)
