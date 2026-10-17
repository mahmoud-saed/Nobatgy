# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Egyptian mobile number normalization helpers (FR-04)."""

from __future__ import annotations

import re


def normalize_egyptian_mobile(value: str | None) -> str | None:
	"""Normalize common Egyptian mobile formats to E.164-like +20XXXXXXXXXX.

	Accepts examples such as:
	- 01012345678
	- 1012345678
	- +201012345678
	- 00201012345678
	- 20-101-234-5678

	Returns None when the input cannot be confidently normalized.
	Does not merge patients; callers must only use this for search/dedupe hints.
	"""
	if not value:
		return None

	digits = re.sub(r"\D", "", str(value))
	if not digits:
		return None

	if digits.startswith("0020"):
		digits = digits[2:]
	elif digits.startswith("00"):
		digits = digits[2:]

	if digits.startswith("20") and len(digits) >= 12:
		national = digits[2:]
	elif digits.startswith("0") and len(digits) == 11:
		national = digits[1:]
	elif len(digits) == 10 and digits.startswith("1"):
		national = digits
	else:
		return None

	# Egyptian mobiles are 10 digits starting with 1 after removing trunk 0.
	if not re.fullmatch(r"1\d{9}", national):
		return None

	return f"+20{national}"


def mobiles_match(a: str | None, b: str | None) -> bool:
	na = normalize_egyptian_mobile(a)
	nb = normalize_egyptian_mobile(b)
	if na and nb:
		return na == nb
	return bool(a and b and str(a).strip() == str(b).strip())
