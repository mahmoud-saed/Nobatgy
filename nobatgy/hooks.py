app_name = "nobatgy"
app_title = "Nobatgy"
app_publisher = "Nobatgy"
app_description = "Clinic Management SaaS for Egyptian clinics"
app_email = "hello@nobatgy.com"
app_license = "mit"

# Standalone clinic app — Frappe only. Never depend on ERPNext or Healthcare.
required_apps = []

use_json_request_body = True

add_to_apps_screen = [
	{
		"name": "nobatgy",
		"logo": "/assets/nobatgy/images/nobatgy.svg",
		"title": "Nobatgy",
		"route": "/app/nobatgy",
	}
]

app_include_css = "/assets/nobatgy/css/nobatgy.css"
app_include_js = "/assets/nobatgy/js/nobatgy.js"

after_install = "nobatgy.install.after_install"
after_migrate = "nobatgy.install.after_migrate"

scheduler_events = {
	"hourly": [
		"nobatgy.messaging.reminders.send_due_appointment_reminders",
	],
	"daily": [
		"nobatgy.messaging.reminders.send_due_follow_up_reminders",
	],
}

# Meta WhatsApp webhook as plain HTTP (GET challenge + POST inbound).
page_renderer = [
	"nobatgy.messaging.webhook.WhatsAppWebhookRenderer",
]

# Automatically update python controller files with type annotations for this app.
export_python_type_annotations = True

# Require all whitelisted methods to have type annotations
require_type_annotated_api_methods = True

# React SPA (Doppio) — keep token www pages and WhatsApp page_renderer separate.
website_route_rules = [
	{"from_route": "/frontend/<path:app_path>", "to_route": "frontend"},
	{"from_route": "/frontend", "to_route": "frontend"},
]