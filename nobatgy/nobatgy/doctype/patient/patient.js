frappe.ui.form.on('Patient', {
	refresh(frm) {
		if (!frm.is_new()) {
			frm.add_custom_button(__('Patient Timeline'), () => {
				frappe.set_route('patient_timeline', frm.doc.name);
			});
			frm.add_custom_button(__('New Clinical Note'), () => {
				frappe.new_doc('Clinical Note', {
					patient: frm.doc.name,
					clinic: frm.doc.clinic,
				});
			}, __('Create'));
			frm.add_custom_button(__('New Prescription'), () => {
				frappe.new_doc('Prescription', {
					patient: frm.doc.name,
					clinic: frm.doc.clinic,
				});
			}, __('Create'));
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
