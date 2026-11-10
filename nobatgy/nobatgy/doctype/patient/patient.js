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
			frm.add_custom_button(__('Add Investigation'), () => {
				frappe.new_doc('Patient Investigation', {
					patient: frm.doc.name,
					clinic: frm.doc.clinic,
					source: 'Clinic',
				});
			}, __('Create'));
			frm.add_custom_button(__('Create Upload Link'), () => {
				frappe.call({
					method: 'nobatgy.patient_services.upload_link.create_upload_link',
					args: { patient: frm.doc.name, clinic: frm.doc.clinic },
					freeze: true,
					freeze_message: __('Creating upload link...'),
					callback(r) {
						if (!r.message) {
							return;
						}
						frappe.msgprint({
							title: __('Upload Link'),
							message:
								__('Share this link with the patient:') +
								`<br><a href="${frappe.utils.escape_html(r.message.url)}" target="_blank">${__('Open link')}</a>`,
							indicator: 'green',
						});
						frappe.utils.copy_to_clipboard(r.message.url);
					},
				});
			}, __('Share'));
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
