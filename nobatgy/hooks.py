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
		# Desk tile only for platform operators; clinic staff are Website Users and use /frontend.
		"has_permission": "nobatgy.tenancy.can_open_desk_app",
	}
]

# After any login (including Frappe's /login page) clinic staff, patients and guests land in the
# SPA; platform operators (System Manager) keep Frappe's default (Desk).
get_website_user_home_page = "nobatgy.tenancy.website_home_page"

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
# ------------------------------------------------------------------
# SaaS multi-tenancy (see nobatgy/tenancy.py)
# ------------------------------------------------------------------
_TENANT_SCOPED = (
	"Clinic",
	"Medicine",
	"Appointment",
	"Clinical Note",
	"Clinic Expense",
	"Clinic Member",
	"Consultation Type",
	"Doctor",
	"Doctor Favorite Medicine",
	"Family Account",
	"Insurance Company",
	"Investigation Upload Link",
	"Medical Template",
	"Patient",
	"Patient Investigation",
	"Prescription",
	"Prescription Template",
	"Queue View Link",
	"Secure Document Link",
	"WhatsApp Message Log",
)

permission_query_conditions = {
	doctype: "nobatgy.tenancy.permission_query_conditions" for doctype in _TENANT_SCOPED
}
has_permission = {doctype: "nobatgy.tenancy.has_permission" for doctype in _TENANT_SCOPED}

doc_events = {
	doctype: {"before_validate": "nobatgy.tenancy.before_validate"}
	for doctype in _TENANT_SCOPED
	if doctype != "Clinic"
}
doc_events["Clinic Member"] = {
	"before_validate": "nobatgy.tenancy.before_validate",
	"validate": "nobatgy.saas.members.validate_member",
	"on_update": "nobatgy.saas.members.on_member_change",
	"on_trash": "nobatgy.saas.members.on_member_trash",
}
doc_events["Doctor"] = {
	"before_validate": "nobatgy.tenancy.before_validate",
	"validate": "nobatgy.saas.members.validate_doctor_limit",
}

on_session_creation = "nobatgy.tenancy.on_session_creation"

