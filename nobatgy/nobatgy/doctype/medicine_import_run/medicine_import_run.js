// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Medicine Import Run', {
	refresh(frm) {
		if (frm.is_new()) {
			return;
		}
		if (['Draft', 'Completed', 'Failed'].includes(frm.doc.status)) {
			frm.add_custom_button(__('Start Import'), () => {
				frm.call('start_import').then(() => {
					frappe.show_alert({ message: __('Import queued'), indicator: 'blue' });
					frm.reload_doc();
				});
			}).addClass('btn-primary');
		}
	},
});
