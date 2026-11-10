// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Secure Document Link', {
	refresh(frm) {
		if (!frm.is_new() && !frm.doc.revoked) {
			frm.add_custom_button(__('Revoke'), () => {
				frm.set_value('revoked', 1);
				frm.save();
			});
		}
	},
});
