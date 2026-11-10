# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""WhatsApp provider contract.

Providers are adapters only — no DocType / consent / template logic here.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, runtime_checkable


@dataclass(frozen=True, slots=True)
class SendResult:
	"""Outcome of a single outbound WhatsApp send attempt."""

	ok: bool
	provider_message_id: str | None = None
	error: str | None = None


@runtime_checkable
class WhatsAppProvider(Protocol):
	"""Minimal send interface for Meta (and later providers)."""

	def send_text(self, *, to_mobile: str, body: str) -> SendResult:
		"""Send a plain-text WhatsApp message.

		``to_mobile`` must be E.164 (e.g. +201012345678). Providers normalize
		for their API as needed. Never raises for API/business failures —
		return ``SendResult(ok=False, error=...)`` instead.
		"""
		...
