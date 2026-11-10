# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Deterministic provider for local / Desk smoke tests (no external HTTP)."""

from __future__ import annotations

import uuid

from nobatgy.messaging.providers.base import SendResult


class MockWhatsAppProvider:
	"""Always succeeds; generates a fake provider message id."""

	def send_text(self, *, to_mobile: str, body: str) -> SendResult:
		if not to_mobile or not body:
			return SendResult(ok=False, error="Mock provider requires to_mobile and body")
		return SendResult(ok=True, provider_message_id=f"mock_{uuid.uuid4().hex[:16]}")
