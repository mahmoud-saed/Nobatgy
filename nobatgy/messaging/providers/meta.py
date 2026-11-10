# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Meta WhatsApp Cloud API adapter."""

from __future__ import annotations

import json
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from nobatgy.messaging.providers.base import SendResult

GRAPH_API_VERSION = "v21.0"
REQUEST_TIMEOUT_SECONDS = 20


class MetaWhatsAppProvider:
	"""Thin HTTP client for Meta Cloud API text messages."""

	def __init__(
		self,
		*,
		phone_number_id: str,
		access_token: str,
		api_version: str = GRAPH_API_VERSION,
	):
		if not phone_number_id or not access_token:
			raise ValueError("Meta WhatsApp requires phone_number_id and access_token")
		self.phone_number_id = phone_number_id.strip()
		self.access_token = access_token.strip()
		self.api_version = api_version

	@property
	def _endpoint(self) -> str:
		return f"https://graph.facebook.com/{self.api_version}/{self.phone_number_id}/messages"

	def send_text(self, *, to_mobile: str, body: str) -> SendResult:
		payload = {
			"messaging_product": "whatsapp",
			"recipient_type": "individual",
			"to": _meta_digits(to_mobile),
			"type": "text",
			"text": {"preview_url": False, "body": body},
		}
		try:
			response = self._post(payload)
		except Exception as exc:  # network / unexpected — never raise to callers
			return SendResult(ok=False, error=str(exc)[:500])

		message_id = _extract_message_id(response)
		if message_id:
			return SendResult(ok=True, provider_message_id=message_id)

		error = _extract_error(response) or "Meta API returned no message id"
		return SendResult(ok=False, error=error[:500])

	def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
		data = json.dumps(payload).encode("utf-8")
		request = Request(
			self._endpoint,
			data=data,
			method="POST",
			headers={
				"Authorization": f"Bearer {self.access_token}",
				"Content-Type": "application/json",
			},
		)
		try:
			with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as resp:
				raw = resp.read().decode("utf-8")
				return json.loads(raw) if raw else {}
		except HTTPError as exc:
			raw = exc.read().decode("utf-8", errors="replace")
			try:
				body = json.loads(raw) if raw else {}
			except json.JSONDecodeError:
				body = {"error": {"message": raw or str(exc)}}
			# Return structured body so send_text can extract error.message
			if "error" not in body:
				body = {"error": {"message": str(exc), "code": exc.code}}
			return body
		except URLError as exc:
			raise RuntimeError(f"Meta API unreachable: {exc.reason}") from exc


def _meta_digits(to_mobile: str) -> str:
	"""Meta expects country code + number without leading '+'."""
	digits = "".join(ch for ch in str(to_mobile) if ch.isdigit())
	return digits


def _extract_message_id(response: dict[str, Any]) -> str | None:
	messages = response.get("messages") or []
	if messages and isinstance(messages, list):
		mid = messages[0].get("id")
		return str(mid) if mid else None
	return None


def _extract_error(response: dict[str, Any]) -> str | None:
	err = response.get("error")
	if isinstance(err, dict):
		msg = err.get("message") or err.get("error_user_msg")
		code = err.get("code")
		if msg and code is not None:
			return f"{code}: {msg}"
		if msg:
			return str(msg)
	return None
