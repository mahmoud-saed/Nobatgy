frappe.ui.form.on('Family Account', {
	refresh(frm) {
		if (frm.is_new()) {
			return;
		}
		frm.set_intro(
			__('Each member is a separate Patient. Shared phone is contact-only — no shared medical access.'),
			'blue'
		);
	},
});

frappe.ui.form.on('Family Member', {
	patient(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		if (!row.patient) {
			frappe.model.set_value(cdt, cdn, 'patient_name', '');
			return;
		}
		frappe.db.get_value('Patient', row.patient, 'patient_name').then((r) => {
			if (r && r.message) {
				frappe.model.set_value(cdt, cdn, 'patient_name', r.message.patient_name || '');
			}
		});
	},
});
