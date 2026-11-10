# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""Placeholder so the route exists in the app tree.

Meta GET/POST is handled by ``WhatsAppWebhookRenderer`` via the
``page_renderer`` hook (see ``nobatgy.messaging.webhook``).
"""

from __future__ import annotations

no_cache = 1


def get_context(context):
	# Renderer short-circuits before template render for this path.
	context.no_cache = 1
