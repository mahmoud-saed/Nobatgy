frappe.ui.form.on('Patient', {
	refresh(frm) {
		if (!frm.is_new()) {
			frm.add_custom_button(__('Open Timeline'), () => {
				frappe.set_route('Form', 'Patient', frm.doc.name);
			});
		}
	},
	first_name: set_full_name,
	middle_name: set_full_name,
	last_name: set_full_name,
});

function set_full_name(frm) {
	const parts = [frm.doc.first_name, frm.doc.middle_name, frm.doc.last_name].filter(Boolean);
	frm.set_value('patient_name', parts.join(' '));
}
