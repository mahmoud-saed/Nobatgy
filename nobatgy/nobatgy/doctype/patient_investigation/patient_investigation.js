// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Patient Investigation', {
	refresh(frm) {
		if (frm.doc.attach) {
			frm.add_custom_button(__('Open File'), () => {
				window.open(frm.doc.attach, '_blank');
			});
		}
		if (frm.doc.patient) {
			frm.add_custom_button(__('Patient Timeline'), () => {
				frappe.set_route('patient_timeline', frm.doc.patient);
			});
		}
	},
});
