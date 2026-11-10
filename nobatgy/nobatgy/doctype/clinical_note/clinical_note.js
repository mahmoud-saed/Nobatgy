// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Clinical Note', {
	refresh(frm) {
		frm.set_df_property('raw_transcription', 'hidden', 1);
		frm.set_df_property('section_ai', 'label', __('Handwriting'));

		const locked = frm.doc.note_status === 'Approved';
		['chief_complaint', 'examination', 'diagnosis', 'medical_opinion', 'treatment_plan', 'additional_notes', 'handwriting_image']
			.forEach((field) => frm.set_df_property(field, 'read_only', locked && !frappe.user.has_role('System Manager')));

		if (frm.is_new()) {
			return;
		}

		if (frm.doc.note_status === 'Draft') {
			frm.add_custom_button(__('Approve Note'), () => {
				frm.set_value('note_status', 'Approved');
				frm.save();
			}).addClass('btn-primary');

			frm.add_custom_button(__('Insert Template'), () => insert_template(frm), __('Tools'));
			frm.add_custom_button(__('Handwriting Pad'), () => open_handwriting_pad(frm), __('Tools'));
		} else if (frappe.user.has_role('System Manager') || frappe.user.has_role('Nobatgy Doctor')) {
			frm.add_custom_button(__('Revert to Draft'), () => {
				frm.set_value('note_status', 'Draft');
				frm.save();
			});
		}

		frm.add_custom_button(__('Print Medical Opinion'), () => {
			window.open(
				`/printview?doctype=${encodeURIComponent(frm.doctype)}&name=${encodeURIComponent(frm.doc.name)}&format=${encodeURIComponent('Medical Opinion')}&no_letterhead=0`,
				'_blank'
			);
		}, __('Print'));

		if (frm.doc.note_status === 'Approved') {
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

		if (frm.doc.patient) {
			frm.add_custom_button(__('Patient Timeline'), () => {
				frappe.set_route('patient_timeline', frm.doc.patient);
			}, __('View'));
			frm.add_custom_button(__('New Prescription'), () => {
				frappe.new_doc('Prescription', {
					patient: frm.doc.patient,
					doctor: frm.doc.doctor,
					clinic: frm.doc.clinic,
					appointment: frm.doc.appointment,
					clinical_note: frm.doc.name,
				});
			}, __('Create'));
		}
	},
});

function insert_template(frm) {
	const dialog = new frappe.ui.Dialog({
		title: __('Insert Medical Template'),
		fields: [
			{
				fieldname: 'template',
				fieldtype: 'Link',
				options: 'Medical Template',
				label: __('Template'),
				reqd: 1,
				get_query: () => ({
					filters: { is_active: 1 },
				}),
			},
		],
		primary_action_label: __('Insert'),
		primary_action(values) {
			frappe.db.get_doc('Medical Template', values.template).then((tpl) => {
				const field = tpl.target_field || 'medical_opinion';
				const current = frm.doc[field] || '';
				const sep = current ? '\n' : '';
				frm.set_value(field, `${current}${sep}${tpl.content || ''}`);
				dialog.hide();
			});
		},
	});
	dialog.show();
}

function open_handwriting_pad(frm) {
	const dialog = new frappe.ui.Dialog({
		title: __('Handwriting Pad'),
		fields: [{ fieldtype: 'HTML', fieldname: 'pad' }],
		size: 'large',
		primary_action_label: __('Save to Note'),
		primary_action() {
			const data_url = canvas.toDataURL('image/png');
			frappe.call({
				method: 'nobatgy.api.clinical.save_handwriting',
				args: {
					clinical_note: frm.doc.name,
					image_data: data_url,
				},
				freeze: true,
				callback(r) {
					if (r.message) {
						frm.reload_doc();
						dialog.hide();
					}
				},
			});
		},
	});
	dialog.show();

	const wrap = dialog.fields_dict.pad.$wrapper;
	wrap.html(`
		<div class="text-muted small" style="margin-bottom:8px;">${__('Write with finger or stylus. Recognition is not required.')}</div>
		<canvas id="nobatgy-hw-canvas" width="700" height="320"
			style="border:1px solid var(--border-color); border-radius:8px; touch-action:none; width:100%; background:#fff;"></canvas>
		<div style="margin-top:8px;">
			<button class="btn btn-default btn-xs" id="nobatgy-hw-clear">${__('Clear')}</button>
		</div>
	`);

	const canvas = wrap.find('#nobatgy-hw-canvas')[0];
	const ctx = canvas.getContext('2d');
	ctx.lineWidth = 2.2;
	ctx.lineCap = 'round';
	ctx.strokeStyle = '#111';
	let drawing = false;

	function pos(e) {
		const rect = canvas.getBoundingClientRect();
		const src = e.touches ? e.touches[0] : e;
		return {
			x: (src.clientX - rect.left) * (canvas.width / rect.width),
			y: (src.clientY - rect.top) * (canvas.height / rect.height),
		};
	}

	function start(e) {
		drawing = true;
		const p = pos(e);
		ctx.beginPath();
		ctx.moveTo(p.x, p.y);
		e.preventDefault();
	}
	function move(e) {
		if (!drawing) return;
		const p = pos(e);
		ctx.lineTo(p.x, p.y);
		ctx.stroke();
		e.preventDefault();
	}
	function end() {
		drawing = false;
	}

	canvas.addEventListener('mousedown', start);
	canvas.addEventListener('mousemove', move);
	canvas.addEventListener('mouseup', end);
	canvas.addEventListener('mouseleave', end);
	canvas.addEventListener('touchstart', start, { passive: false });
	canvas.addEventListener('touchmove', move, { passive: false });
	canvas.addEventListener('touchend', end);
	wrap.find('#nobatgy-hw-clear').on('click', () => ctx.clearRect(0, 0, canvas.width, canvas.height));
}
