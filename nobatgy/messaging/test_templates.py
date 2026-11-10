# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

from nobatgy.messaging.constants import (
	EVENT_APPOINTMENT_REMINDER,
	EVENT_BOOKING_CONFIRMATION,
	EVENT_DOCUMENT_SHARE,
	EVENT_FOLLOW_UP_REMINDER,
	EVENT_NO_SHOW_RECOVERY,
)
from nobatgy.messaging.templates import build_message_body


def test_booking_confirmation_mentions_confirm_cancel():
	body = build_message_body(
		EVENT_BOOKING_CONFIRMATION,
		{
			"patient_name": "Sara",
			"clinic_name": "Nobatgy Clinic",
			"doctor_name": "Dr. Ali",
			"appointment_date": "2026-11-12",
			"appointment_time": "10:30",
		},
	)
	assert "Sara" in body
	assert "CONFIRM" in body and "CANCEL" in body
	assert "2026-11-12" in body


def test_reminder_and_follow_up_and_noshow():
	assert "Reminder" in build_message_body(EVENT_APPOINTMENT_REMINDER, {"patient_name": "A"})
	assert "follow-up" in build_message_body(
		EVENT_FOLLOW_UP_REMINDER, {"patient_name": "A", "follow_up_date": "2026-12-01"}
	).lower()
	assert "missed you" in build_message_body(EVENT_NO_SHOW_RECOVERY, {"patient_name": "A"}).lower()


def test_document_share_includes_link():
	body = build_message_body(
		EVENT_DOCUMENT_SHARE,
		{"patient_name": "Sara", "share_url": "https://example.com/x", "document_label": "prescription"},
	)
	assert "https://example.com/x" in body
	assert "prescription" in body
