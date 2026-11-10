# Copyright (c) 2026, Nobatgy and contributors
# For license information, please see license.txt

"""WhatsApp messaging facade for Nobatgy Phase 4.

Public entrypoint for the rest of the app — DocType controllers and APIs
should call ``enqueue_message`` only and never talk to providers directly.
"""

from nobatgy.messaging.service import enqueue_message, send_queued_message

__all__ = ["enqueue_message", "send_queued_message"]
