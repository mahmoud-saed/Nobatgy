// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Appointment', {
	refresh(frm) {
		if (frm.doc.consultation_type && !frm.doc.consultation_price) {
			frm.trigger('consultation_type');
		}

		// WhatsApp tracking is system-managed (outbound jobs + inbound webhook).
		['patient_confirmation', 'reminder_sent_on', 'no_show_recovery_sent_on'].forEach((field) => {
			frm.set_df_property(field, 'read_only', 1);
		});

		if (!frm.is_new() && frm.doc.patient_confirmation && frm.doc.patient_confirmation !== 'Pending') {
			const color = frm.doc.patient_confirmation === 'Confirmed' ? 'green' : 'orange';
			frm.dashboard.add_indicator(__('WhatsApp: {0}', [frm.doc.patient_confirmation]), color);
		}

		if (!frm.is_new()) {
			frm.add_custom_button(__('Copy Queue Link'), () => {
				frappe.call({
					method: 'nobatgy.patient_services.queue_link.get_or_create_queue_link',
					args: { appointment: frm.doc.name },
					freeze: true,
					callback(r) {
						if (r.message && r.message.url) {
							frappe.utils.copy_to_clipboard(r.message.url);
							frappe.show_alert({ message: __('Queue link copied'), indicator: 'green' });
						}
					},
				});
			}, __('Share'));
		}
	},
	consultation_type(frm) {
		if (!frm.doc.consultation_type) {
			return;
		}
		frappe.db.get_value('Consultation Type', frm.doc.consultation_type, 'default_price').then((r) => {
			if (r.message && r.message.default_price != null) {
				frm.set_value('consultation_price', r.message.default_price);
			}
		});
	},
});
