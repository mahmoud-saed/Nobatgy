# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from nobatgy.utils.phone import mobiles_match, normalize_egyptian_mobile


def test_normalize_egyptian_mobile():
	assert normalize_egyptian_mobile("01012345678") == "+201012345678"
	assert normalize_egyptian_mobile("+20 101 234 5678") == "+201012345678"
	assert normalize_egyptian_mobile("00201012345678") == "+201012345678"
	assert normalize_egyptian_mobile("1012345678") == "+201012345678"
	assert normalize_egyptian_mobile("not-a-phone") is None


def test_mobiles_match():
	assert mobiles_match("01012345678", "+201012345678")
	assert not mobiles_match("01012345678", "01099999999")
