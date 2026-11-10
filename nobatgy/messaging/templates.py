# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Pure WhatsApp body builders — no DB / Frappe imports."""

from __future__ import annotations

from nobatgy.messaging.constants import (
	EVENT_APPOINTMENT_REMINDER,
	EVENT_BOOKING_CONFIRMATION,
	EVENT_DOCUMENT_SHARE,
	EVENT_FOLLOW_UP_REMINDER,
	EVENT_NO_SHOW_RECOVERY,
	EVENT_OTHER,
)


def build_message_body(event_type: str, context: dict | None = None) -> str:
	"""Return the outbound text for ``event_type`` using ``context`` keys."""
	ctx = context or {}
	builders = {
		EVENT_BOOKING_CONFIRMATION: booking_confirmation,
		EVENT_APPOINTMENT_REMINDER: appointment_reminder,
		EVENT_FOLLOW_UP_REMINDER: follow_up_reminder,
		EVENT_NO_SHOW_RECOVERY: no_show_recovery,
		EVENT_DOCUMENT_SHARE: document_share,
		EVENT_OTHER: other_message,
	}
	builder = builders.get(event_type)
	if not builder:
		raise ValueError(f"No outbound template for event_type={event_type!r}")
	return builder(ctx).strip()


def booking_confirmation(ctx: dict) -> str:
	clinic = _s(ctx, "clinic_name", "the clinic")
	patient = _s(ctx, "patient_name", "there")
	doctor = _s(ctx, "doctor_name", "your doctor")
	when = _appointment_when(ctx)
	lines = [
		f"Hello {patient},",
		"",
		f"Your appointment at {clinic} with {doctor} is booked for {when}.",
		"",
		"Reply CONFIRM to confirm or CANCEL to cancel.",
	]
	queue_url = _s(ctx, "queue_url")
	if queue_url:
		lines.extend(["", f"Track your queue: {queue_url}"])
	lines.append(f"— {clinic}")
	return "\n".join(lines)


def appointment_reminder(ctx: dict) -> str:
	clinic = _s(ctx, "clinic_name", "the clinic")
	patient = _s(ctx, "patient_name", "there")
	doctor = _s(ctx, "doctor_name", "your doctor")
	when = _appointment_when(ctx)
	lines = [
		f"Hello {patient},",
		"",
		f"Reminder: you have an appointment at {clinic} with {doctor} on {when}.",
		"",
		"Reply CONFIRM to confirm or CANCEL to cancel.",
	]
	queue_url = _s(ctx, "queue_url")
	if queue_url:
		lines.extend(["", f"Track your queue: {queue_url}"])
	lines.append(f"— {clinic}")
	return "\n".join(lines)


def follow_up_reminder(ctx: dict) -> str:
	clinic = _s(ctx, "clinic_name", "the clinic")
	patient = _s(ctx, "patient_name", "there")
	doctor = _s(ctx, "doctor_name", "your doctor")
	follow_up = _s(ctx, "follow_up_date", "soon")
	return (
		f"Hello {patient},\n\n"
		f"This is a reminder from {clinic} that a follow-up with {doctor} "
		f"is due on {follow_up}. Please contact the clinic to book.\n"
		f"— {clinic}"
	)


def no_show_recovery(ctx: dict) -> str:
	clinic = _s(ctx, "clinic_name", "the clinic")
	patient = _s(ctx, "patient_name", "there")
	doctor = _s(ctx, "doctor_name", "your doctor")
	when = _appointment_when(ctx)
	return (
		f"Hello {patient},\n\n"
		f"We missed you at {clinic} for your appointment with {doctor} on {when}. "
		f"Reply to this message or call the clinic to reschedule.\n"
		f"— {clinic}"
	)


def document_share(ctx: dict) -> str:
	clinic = _s(ctx, "clinic_name", "the clinic")
	patient = _s(ctx, "patient_name", "there")
	doc_label = _s(ctx, "document_label", "your document")
	link = _s(ctx, "share_url", "")
	expiry = _s(ctx, "expires_on", "")
	lines = [
		f"Hello {patient},",
		"",
		f"{clinic} shared {doc_label} with you.",
	]
	if link:
		lines.append(link)
	if expiry:
		lines.append(f"This link expires on {expiry}.")
	lines.append(f"— {clinic}")
	return "\n".join(lines)


def other_message(ctx: dict) -> str:
	body = _s(ctx, "body", "")
	if not body:
		raise ValueError("context.body is required for Other messages")
	return body


def _appointment_when(ctx: dict) -> str:
	date = _s(ctx, "appointment_date", "")
	time = _s(ctx, "appointment_time", "")
	if date and time:
		return f"{date} at {time}"
	return date or time or "the scheduled time"


def _s(ctx: dict, key: str, default: str = "") -> str:
	value = ctx.get(key)
	if value is None or value == "":
		return default
	return str(value).strip()
