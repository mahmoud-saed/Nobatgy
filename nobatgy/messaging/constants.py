# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Shared messaging constants (keep in sync with WhatsApp Message Log options)."""

from __future__ import annotations

EVENT_BOOKING_CONFIRMATION = "Booking Confirmation"
EVENT_APPOINTMENT_REMINDER = "Appointment Reminder"
EVENT_CONFIRM_REPLY = "Confirm Reply"
EVENT_CANCEL_REPLY = "Cancel Reply"
EVENT_FOLLOW_UP_REMINDER = "Follow-up Reminder"
EVENT_NO_SHOW_RECOVERY = "No-show Recovery"
EVENT_DOCUMENT_SHARE = "Document Share"
EVENT_OTHER = "Other"

OUTBOUND_EVENTS = frozenset(
	{
		EVENT_BOOKING_CONFIRMATION,
		EVENT_APPOINTMENT_REMINDER,
		EVENT_FOLLOW_UP_REMINDER,
		EVENT_NO_SHOW_RECOVERY,
		EVENT_DOCUMENT_SHARE,
		EVENT_OTHER,
	}
)

STATUS_QUEUED = "Queued"
STATUS_SENT = "Sent"
STATUS_DELIVERED = "Delivered"
STATUS_FAILED = "Failed"
STATUS_RECEIVED = "Received"
STATUS_SKIPPED = "Skipped"
