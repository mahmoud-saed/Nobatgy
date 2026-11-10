// Copyright (c) 2026, Nobatgy and contributors
// For license information, please see license.txt

frappe.ui.form.on('Appointment', {
	refresh(frm) {
		if (frm.doc.consultation_type && !frm.doc.consultation_price) {
			frm.trigger('consultation_type');
		}

		// WhatsApp tracking is system-managed (outbound jobs + inbound webhook).
		['patient_confirmation', 'reminder_sent_on', 'no_show_recovery_sent_on'].forEach((field) => {
			frm.set_df_property(field, 'read_only', 1);
		});

		if (!frm.is_new() && frm.doc.patient_confirmation && frm.doc.patient_confirmation !== 'Pending') {
			const color = frm.doc.patient_confirmation === 'Confirmed' ? 'green' : 'orange';
			frm.dashboard.add_indicator(__('WhatsApp: {0}', [frm.doc.patient_confirmation]), color);
		}

		if (!frm.is_new() && frm.doc.payment_status) {
			const color =
				frm.doc.payment_status === 'Paid' ? 'green' : frm.doc.payment_status === 'Partial' ? 'orange' : 'red';
			frm.dashboard.add_indicator(__('Payment: {0}', [frm.doc.payment_status]), color);
		}

		if (!frm.is_new()) {
			frm.add_custom_button(__('Copy Queue Link'), () => {
				frappe.call({
					method: 'nobatgy.patient_services.queue_link.get_or_create_queue_link',
					args: { appointment: frm.doc.name },
					freeze: true,
					callback(r) {
						if (r.message && r.message.url) {
							frappe.utils.copy_to_clipboard(r.message.url);
							frappe.show_alert({ message: __('Queue link copied'), indicator: 'green' });
						}
					},
				});
			}, __('Share'));
		}
	},
	consultation_type(frm) {
		if (!frm.doc.consultation_type) {
			return;
		}
		frappe.db.get_value('Consultation Type', frm.doc.consultation_type, 'default_price').then((r) => {
			if (r.message && r.message.default_price != null) {
				frm.set_value('consultation_price', r.message.default_price);
			}
		});
	},
	patient(frm) {
		if (!frm.doc.patient) {
			return;
		}
		frappe.db
			.get_value('Patient', frm.doc.patient, [
				'has_insurance',
				'insurance_provider',
				'insurance_policy_number',
				'insurance_member_id',
				'insurance_card',
				'insurance_notes',
			])
			.then((r) => {
				const row = r.message || {};
				if (!row.has_insurance) {
					return;
				}
				if (!frm.doc.insurance_provider) {
					frm.set_value('insurance_provider', row.insurance_provider);
				}
				if (!frm.doc.insurance_policy_number) {
					frm.set_value('insurance_policy_number', row.insurance_policy_number);
				}
				if (!frm.doc.insurance_member_id) {
					frm.set_value('insurance_member_id', row.insurance_member_id);
				}
				if (!frm.doc.insurance_card) {
					frm.set_value('insurance_card', row.insurance_card);
				}
				if (!frm.doc.insurance_notes) {
					frm.set_value('insurance_notes', row.insurance_notes);
				}
				if (frm.is_new() && frm.doc.payment_method === 'Cash' && row.insurance_provider) {
					frm.set_value('payment_method', 'Insurance');
				}
			});
	},
	consultation_price(frm) {
		recalc_billing(frm);
	},
	discount_percent(frm) {
		recalc_billing(frm);
	},
	discount_amount(frm) {
		if (flt(frm.doc.discount_percent)) {
			return;
		}
		recalc_billing(frm);
	},
});

function recalc_billing(frm) {
	const price = flt(frm.doc.consultation_price);
	let discount = flt(frm.doc.discount_amount);
	if (flt(frm.doc.discount_percent)) {
		discount = (price * flt(frm.doc.discount_percent)) / 100;
		frm.set_value('discount_amount', discount);
	}
	discount = Math.max(0, Math.min(discount, price));
	frm.set_value('amount_due', price - discount);
}
