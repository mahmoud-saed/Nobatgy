// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Prescription', {
	refresh(frm) {
		const locked = frm.doc.prescription_status === 'Approved';
		frm.set_df_property('items', 'read_only', locked && !frappe.user.has_role('System Manager'));

		if (frm.is_new()) {
			return;
		}

		if (frm.doc.prescription_status === 'Draft') {
			frm.add_custom_button(__('Approve Prescription'), () => {
				frm.set_value('prescription_status', 'Approved');
				frm.save();
			}).addClass('btn-primary');

			frm.add_custom_button(__('Apply Template'), () => apply_template(frm));
			frm.add_custom_button(__('Search Medicine'), () => search_and_add(frm));
			frm.add_custom_button(__('Add Favorite'), () => add_from_favorites(frm));
		}

		frm.add_custom_button(__('Print Prescription'), () => {
			window.open(
				`/printview?doctype=${encodeURIComponent(frm.doctype)}&name=${encodeURIComponent(frm.doc.name)}&format=${encodeURIComponent('Prescription Print')}&no_letterhead=0`,
				'_blank'
			);
		}, __('Print'));

		if (frm.doc.prescription_status === 'Approved') {
			frm.add_custom_button(__('Share via WhatsApp'), () => {
				frappe.call({
					method: 'nobatgy.messaging.share.share_document',
					args: { doctype: frm.doctype, name: frm.doc.name },
					freeze: true,
					freeze_message: __('Creating secure link...'),
					callback(r) {
						if (!r.message) {
							return;
						}
						frappe.msgprint({
							title: __('Shared'),
							message: __('Secure link created. WhatsApp message queued.') +
								`<br><a href="${frappe.utils.escape_html(r.message.url)}" target="_blank">${__('Open link')}</a>`,
							indicator: 'green',
						});
					},
				});
			}, __('Share'));

			frm.add_custom_button(__('Revoke Share Links'), () => {
				frappe.call({
					method: 'nobatgy.messaging.share.revoke_document_share',
					args: { doctype: frm.doctype, name: frm.doc.name },
					freeze: true,
					callback(r) {
						frappe.show_alert({
							message: __('Revoked {0} link(s)', [(r.message && r.message.revoked) || 0]),
							indicator: 'orange',
						});
					},
				});
			}, __('Share'));
		}
	},
});

frappe.ui.form.on('Prescription Item', {
	medicine(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		if (!row.medicine) {
			return;
		}
		frappe.db.get_value('Medicine', row.medicine, 'brand_name').then((r) => {
			if (r.message && r.message.brand_name) {
				frappe.model.set_value(cdt, cdn, 'medicine_name', r.message.brand_name);
			}
		});
	},
});

function apply_template(frm) {
	const d = new frappe.ui.Dialog({
		title: __('Apply Prescription Template'),
		fields: [
			{
				fieldname: 'template',
				label: __('Template'),
				fieldtype: 'Link',
				options: 'Prescription Template',
				reqd: 1,
				get_query: () => ({ filters: { is_active: 1 } }),
			},
		],
		primary_action_label: __('Apply'),
		primary_action(values) {
			frappe.call({
				method: 'nobatgy.api.medicine.apply_prescription_template',
				args: { template: values.template, prescription: frm.doc.name },
				freeze: true,
				callback() {
					frm.reload_doc();
					d.hide();
				},
			});
		},
	});
	d.show();
}

function search_and_add(frm) {
	const d = new frappe.ui.Dialog({
		title: __('Search Egyptian Medicines'),
		fields: [
			{ fieldname: 'query', label: __('Search'), fieldtype: 'Data', reqd: 1 },
			{ fieldname: 'category', label: __('Category'), fieldtype: 'Data' },
			{ fieldname: 'results', fieldtype: 'HTML' },
		],
		primary_action_label: __('Search'),
		primary_action(values) {
			frappe.call({
				method: 'nobatgy.api.medicine.search_medicines',
				args: { query: values.query, category: values.category, limit: 20 },
				callback(r) {
					const rows = r.message || [];
					const html =
						rows
							.map(
								(row) => `
						<div class="frappe-card" style="padding:8px;margin-bottom:6px;cursor:pointer;"
							data-name="${row.name}" data-brand="${frappe.utils.escape_html(row.brand_name || '')}">
							<strong>${frappe.utils.escape_html(row.brand_name || '')}</strong>
							<div class="small text-muted">${frappe.utils.escape_html(row.generic_name || '')}
 · ${frappe.utils.escape_html(row.manufacturer || '')}
 · ${frappe.utils.escape_html(row.data_source || '')}</div>
						</div>`
							)
							.join('') || `<div class="text-muted">${__('No matches')}</div>`;
					const box = d.fields_dict.results.$wrapper;
					box.html(html);
					box.find('[data-name]').on('click', function () {
						const name = $(this).data('name');
						const brand = $(this).data('brand');
						const child = frm.add_child('items', {
							medicine: name,
							medicine_name: brand,
						});
						frm.refresh_field('items');
						frappe.show_alert({ message: __('Added {0}', [brand]), indicator: 'green' });
						void child;
					});
				},
			});
		},
	});
	d.show();
}

function add_from_favorites(frm) {
	frappe.call({
		method: 'nobatgy.api.medicine.search_medicines',
		args: { favorites_only: 1, doctor: frm.doc.doctor, limit: 50 },
		callback(r) {
			const rows = r.message || [];
			if (!rows.length) {
				frappe.msgprint(__('No favorite medicines for this doctor'));
				return;
			}
			const d = new frappe.ui.Dialog({
				title: __('Favorite Medicines'),
				fields: [{ fieldname: 'list', fieldtype: 'HTML' }],
			});
			d.fields_dict.list.$wrapper.html(
				rows
					.map(
						(row) => `
					<button class="btn btn-default btn-sm" style="margin:4px;" data-name="${row.name}" data-brand="${frappe.utils.escape_html(row.brand_name || '')}">
						${frappe.utils.escape_html(row.brand_name || '')}
					</button>`
					)
					.join('')
			);
			d.fields_dict.list.$wrapper.find('[data-name]').on('click', function () {
				frm.add_child('items', {
					medicine: $(this).data('name'),
					medicine_name: $(this).data('brand'),
				});
				frm.refresh_field('items');
			});
			d.show();
		},
	});
}
