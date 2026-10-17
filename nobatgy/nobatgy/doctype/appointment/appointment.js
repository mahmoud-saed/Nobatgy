frappe.ui.form.on('Appointment', {
	refresh(frm) {
		if (frm.doc.consultation_type && !frm.doc.consultation_price) {
			frm.trigger('consultation_type');
		}
	},
	consultation_type(frm) {
		if (!frm.doc.consultation_type) return;
		frappe.db.get_value('Consultation Type', frm.doc.consultation_type, 'default_price').then((r) => {
			if (r.message && r.message.default_price != null) {
				frm.set_value('consultation_price', r.message.default_price);
			}
		});
	},
});
