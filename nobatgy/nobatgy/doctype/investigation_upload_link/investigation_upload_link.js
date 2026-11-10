// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Investigation Upload Link', {
	refresh(frm) {
		if (!frm.is_new() && !frm.doc.revoked) {
			frm.add_custom_button(__('Revoke'), () => {
				frm.set_value('revoked', 1);
				frm.save();
			});
			frm.add_custom_button(__('Copy Upload URL'), () => {
				const url = `${window.location.origin}/nobatgy_upload?token=${encodeURIComponent(frm.doc.token)}`;
				frappe.utils.copy_to_clipboard(url);
				frappe.show_alert({ message: __('Copied'), indicator: 'green' });
			});
		}
	},
});
