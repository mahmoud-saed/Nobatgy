frappe.pages['doctor_dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Doctor Dashboard'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-doctor">
			<div class="alert alert-info">${__('Reception controls the queue. Open the current Inside patient below — no Start/Finish required.')}</div>
			<div id="nobatgy-current" class="frappe-card" style="padding: 16px; margin-bottom: 16px;"></div>
			<div class="row">
				<div class="col-md-6">
					<h5>${__('Waiting')}</h5>
					<div id="nobatgy-waiting"></div>
				</div>
				<div class="col-md-6">
					<h5>${__('Recent Notes')}</h5>
					<div id="nobatgy-notes"></div>
				</div>
			</div>
		</div>
	`);

	frappe.realtime.on('nobatgy_queue_update', () => load());

	function load() {
		frappe.call({
			method: 'nobatgy.api.queue.get_doctor_board',
			freeze: true,
			callback(r) {
				const data = r.message || {};
				render_current(data.current);
				render_list('#nobatgy-waiting', data.waiting || [], false);
				render_notes(data.recent_notes || []);
			},
		});
	}

	function render_current(row) {
		const el = page.main.find('#nobatgy-current');
		if (!row) {
			el.html(`<div class="text-muted">${__('No patient currently Inside. Waiting for reception.')}</div>`);
			return;
		}
		el.html(`
			<div class="flex justify-between" style="gap: 12px; flex-wrap: wrap;">
				<div>
					<div class="text-muted small">${__('Current Patient')}</div>
					<div class="h4">${frappe.utils.escape_html(row.patient_name || '')}</div>
					<div>${frappe.utils.escape_html(row.patient_mobile || '')}</div>
					<div class="text-muted small">${row.consultation_type || ''} · ${row.consultation_price || ''} EGP · #${row.queue_number || '-'}</div>
				</div>
				<div style="display:flex; gap:8px; align-items:flex-start; flex-wrap:wrap;">
					<button class="btn btn-primary btn-sm" id="open-note">${__('Open / Create Note')}</button>
					<button class="btn btn-default btn-sm" id="open-rx">${__('Prescription')}</button>
					<button class="btn btn-default btn-sm" id="open-timeline">${__('Timeline')}</button>
					<button class="btn btn-default btn-sm" id="open-patient">${__('Patient Record')}</button>
				</div>
			</div>
		`);
		el.find('#open-patient').on('click', () => frappe.set_route('Form', 'Patient', row.patient));
		el.find('#open-timeline').on('click', () => frappe.set_route('patient_timeline', row.patient));
		el.find('#open-rx').on('click', () => {
			frappe.new_doc('Prescription', {
				patient: row.patient,
				doctor: row.doctor,
				clinic: row.clinic,
				appointment: row.name,
			});
		});
		el.find('#open-note').on('click', () => {
			frappe.call({
				method: 'nobatgy.api.clinical.get_or_create_note_for_appointment',
				args: { appointment: row.name },
				freeze: true,
				callback(r2) {
					if (r2.message) frappe.set_route('Form', 'Clinical Note', r2.message);
				},
			});
		});
	}

	function render_list(selector, rows) {
		const html =
			rows
				.map(
					(row) => `
			<div class="frappe-card" style="padding: 10px; margin-bottom: 8px;">
				<strong>${frappe.utils.escape_html(row.patient_name || '')}</strong>
				<div class="small text-muted">#${row.queue_number || '-'} · ${row.appointment_time || ''}</div>
			</div>`
				)
				.join('') || `<div class="text-muted small">${__('None')}</div>`;
		page.main.find(selector).html(html);
	}

	function render_notes(rows) {
		const html =
			rows
				.map(
					(row) => `
			<div class="frappe-card" style="padding: 10px; margin-bottom: 8px; cursor:pointer;" data-name="${row.name}">
				<strong>${frappe.utils.escape_html(row.patient_name || '')}</strong>
				<span class="indicator-pill ${row.note_status === 'Approved' ? 'green' : 'orange'}">${row.note_status}</span>
				<div class="small text-muted">${row.consultation_date || ''}</div>
			</div>`
				)
				.join('') || `<div class="text-muted small">${__('None')}</div>`;
		const box = page.main.find('#nobatgy-notes');
		box.html(html);
		box.find('[data-name]').on('click', function () {
			frappe.set_route('Form', 'Clinical Note', $(this).data('name'));
		});
	}

	load();
};
