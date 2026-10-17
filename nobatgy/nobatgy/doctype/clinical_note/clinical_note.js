frappe.ui.form.on('Clinical Note', {
	refresh(frm) {
		if (!frm.is_new() && frm.doc.note_status === 'Draft') {
			frm.add_custom_button(__('Approve Note'), () => {
				frm.set_value('note_status', 'Approved');
				frm.save();
			}).addClass('btn-primary');
		}
	},
});
