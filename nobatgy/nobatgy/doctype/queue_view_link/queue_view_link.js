// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Queue View Link', {
	refresh(frm) {
		if (!frm.is_new() && !frm.doc.revoked) {
			frm.add_custom_button(__('Revoke'), () => {
				frm.set_value('revoked', 1);
				frm.save();
			});
			frm.add_custom_button(__('Copy Queue URL'), () => {
				frappe.call({
					method: 'nobatgy.patient_services.queue_link.get_queue_url',
					args: { token: frm.doc.token },
					callback(r) {
						if (r.message) {
							frappe.utils.copy_to_clipboard(r.message);
							frappe.show_alert({ message: __('Copied'), indicator: 'green' });
						}
					},
				});
			});
		}
	},
});
