frappe.ui.form.on('Patient', {
	refresh(frm) {
		if (!frm.is_new()) {
			frm.add_custom_button(__('Book Appointment'), () => {
				frappe.new_doc('Appointment', {
					patient: frm.doc.name,
					clinic: frm.doc.clinic,
				});
			}).addClass('btn-primary');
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

			if (frm.doc.family_account) {
				frm.add_custom_button(__('Open Family Account'), () => {
					frappe.set_route('Form', 'Family Account', frm.doc.family_account);
				}, __('Family'));
				frm.add_custom_button(__('Show Family Members'), () => {
					frappe.call({
						method: 'nobatgy.api.family.get_family_members',
						args: { patient: frm.doc.name },
						callback(r) {
							const rows = r.message || [];
							if (!rows.length) {
								frappe.msgprint(__('No family members linked.'));
								return;
							}
							const html = rows
								.map(
									(m) =>
										`<li><strong>${frappe.utils.escape_html(m.patient_name)}</strong>` +
										` — ${frappe.utils.escape_html(m.relationship || '')}` +
										(m.is_self ? ` (${__('this patient')})` : '') +
										`</li>`
								)
								.join('');
							frappe.msgprint({
								title: __('Family Members'),
								message: `<ul>${html}</ul>`,
								indicator: 'blue',
							});
						},
					});
				}, __('Family'));
				frm.add_custom_button(__('Remove from Family'), () => {
					frappe.confirm(__('Remove this patient from the family account?'), () => {
						frappe.call({
							method: 'nobatgy.api.family.remove_from_family',
							args: { family: frm.doc.family_account, patient: frm.doc.name },
							freeze: true,
							callback() {
								frm.reload_doc();
							},
						});
					});
				}, __('Family'));
			} else {
				frm.add_custom_button(__('Create Family Account'), () => {
					create_family_dialog(frm);
				}, __('Family'));
				frm.add_custom_button(__('Add to Existing Family'), () => {
					add_to_existing_family_dialog(frm);
				}, __('Family'));
			}
		}
	},
	first_name(frm) {
		set_full_name(frm);
		schedule_duplicate_check(frm);
	},
	middle_name(frm) {
		set_full_name(frm);
		schedule_duplicate_check(frm);
	},
	last_name(frm) {
		set_full_name(frm);
		schedule_duplicate_check(frm);
	},
	mobile(frm) {
		schedule_duplicate_check(frm);
	},
	national_id(frm) {
		schedule_duplicate_check(frm);
	},
});

function set_full_name(frm) {
	const parts = [frm.doc.first_name, frm.doc.middle_name, frm.doc.last_name].filter(Boolean);
	frm.set_value('patient_name', parts.join(' '));
}

let _nobatgy_dup_timer = null;
function schedule_duplicate_check(frm) {
	if (_nobatgy_dup_timer) {
		clearTimeout(_nobatgy_dup_timer);
	}
	_nobatgy_dup_timer = setTimeout(() => check_patient_duplicates(frm), 400);
}

function check_patient_duplicates(frm) {
	if (!frm.doc.mobile && !frm.doc.national_id) {
		return;
	}
	const parts = [frm.doc.first_name, frm.doc.middle_name, frm.doc.last_name].filter(Boolean);
	frappe.call({
		method: 'nobatgy.api.patient.check_duplicates',
		args: {
			patient_name: parts.join(' '),
			mobile: frm.doc.mobile,
			national_id: frm.doc.national_id,
			exclude: frm.is_new() ? null : frm.doc.name,
			family_account: frm.doc.family_account,
		},
		callback(r) {
			const data = r.message || {};
			const matches = data.matches || {};
			if (data.blocking) {
				const blockers = []
					.concat(matches.national_id || [], matches.exact || [], matches.mobile || [])
					.slice(0, 3);
				const label = blockers.map((m) => `${m.patient_name} (${m.name})`).join(', ');
				frm.dashboard.set_headline_alert(__('Duplicate phone / patient: {0}', [label]), 'red');
				return;
			}
			if ((matches.mobile || []).length) {
				const label = matches.mobile
					.slice(0, 3)
					.map((m) => `${m.patient_name} (${m.name})`)
					.join(', ');
				frm.dashboard.set_headline_alert(__('Shared family mobile with: {0}', [label]), 'orange');
				return;
			}
			if (frm.dashboard.clear_headline) {
				frm.dashboard.clear_headline();
			} else {
				frm.dashboard.set_headline_alert('');
			}
		},
	});
}

function create_family_dialog(frm) {
	const d = new frappe.ui.Dialog({
		title: __('Create Family Account'),
		fields: [
			{
				fieldname: 'family_title',
				fieldtype: 'Data',
				label: __('Family Title'),
				default: __('{0} Family', [frm.doc.patient_name || frm.doc.name]),
				reqd: 1,
			},
			{
				fieldname: 'primary_mobile',
				fieldtype: 'Data',
				label: __('Primary Mobile'),
				default: frm.doc.mobile,
				reqd: 1,
				options: 'Phone',
			},
			{
				fieldname: 'relationship',
				fieldtype: 'Select',
				label: __('Relationship'),
				options: 'Self\nSpouse\nSon\nDaughter\nFather\nMother\nSibling\nOther',
				default: 'Self',
			},
		],
		primary_action_label: __('Create'),
		primary_action(values) {
			frappe.call({
				method: 'nobatgy.api.family.create_family_for_patient',
				args: {
					patient: frm.doc.name,
					family_title: values.family_title,
					primary_mobile: values.primary_mobile,
					relationship: values.relationship,
					clinic: frm.doc.clinic,
				},
				freeze: true,
				callback(r) {
					d.hide();
					if (r.message && r.message.family) {
						frappe.show_alert({ message: __('Family account created'), indicator: 'green' });
						frm.reload_doc();
					}
				},
			});
		},
	});
	d.show();
}

function add_to_existing_family_dialog(frm) {
	const d = new frappe.ui.Dialog({
		title: __('Add to Family Account'),
		fields: [
			{
				fieldname: 'family',
				fieldtype: 'Link',
				label: __('Family Account'),
				options: 'Family Account',
				reqd: 1,
			},
			{
				fieldname: 'relationship',
				fieldtype: 'Select',
				label: __('Relationship'),
				options: 'Self\nSpouse\nSon\nDaughter\nFather\nMother\nSibling\nOther',
				default: 'Other',
				reqd: 1,
			},
		],
		primary_action_label: __('Add'),
		primary_action(values) {
			frappe.call({
				method: 'nobatgy.api.family.add_to_family',
				args: {
					family: values.family,
					patient: frm.doc.name,
					relationship: values.relationship,
				},
				freeze: true,
				callback() {
					d.hide();
					frm.reload_doc();
				},
			});
		},
	});
	d.show();
}
