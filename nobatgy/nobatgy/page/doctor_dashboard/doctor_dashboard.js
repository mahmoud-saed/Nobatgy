frappe.pages['doctor_dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Doctor Dashboard'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-doctor">
			<div class="alert alert-info" id="nobatgy-doctor-hint"></div>
			<div class="flex justify-between align-center" style="gap:8px; margin-bottom:12px; flex-wrap:wrap;">
				<div></div>
				<div style="display:flex; gap:8px;">
					<button class="btn btn-primary btn-sm" id="nobatgy-call-next" style="display:none;">${__('Call Next')}</button>
					<button class="btn btn-default btn-sm" id="nobatgy-refresh">${__('Refresh')}</button>
				</div>
			</div>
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

	const state = {
		doctor_can_call_next: false,
		allow_multiple_inside: false,
		current: null,
		waiting: [],
	};

	frappe.realtime.on('nobatgy_queue_update', () => load());
	page.main.find('#nobatgy-refresh').on('click', load);
	page.main.find('#nobatgy-call-next').on('click', () => {
		frappe.call({
			method: 'nobatgy.api.queue.doctor_call_next',
			freeze: true,
			freeze_message: __('Calling next patient...'),
			callback: load,
		});
	});

	function load() {
		frappe.call({
			method: 'nobatgy.api.queue.get_doctor_board',
			freeze: true,
			callback(r) {
				const data = r.message || {};
				state.doctor_can_call_next = !!data.doctor_can_call_next;
				state.allow_multiple_inside = !!data.allow_multiple_inside;
				state.current = data.current || null;
				state.waiting = data.waiting || [];
				update_hint();
				update_call_next_button();
				render_current(state.current);
				render_waiting(state.waiting);
				render_notes(data.recent_notes || []);
			},
		});
	}

	function update_hint() {
		const el = page.main.find('#nobatgy-doctor-hint');
		if (state.doctor_can_call_next) {
			el
				.removeClass('alert-info')
				.addClass('alert-success')
				.text(
					__('You can call the next waiting patient or pick someone from the list. Reception can still manage the queue.')
				);
		} else {
			el
				.removeClass('alert-success')
				.addClass('alert-info')
				.text(__('Reception controls the queue. Open the current Inside patient below — enable “Doctor Can Call Next Patient” in Clinic Settings to call patients yourself.'));
		}
	}

	function update_call_next_button() {
		const $btn = page.main.find('#nobatgy-call-next');
		const can =
			state.doctor_can_call_next &&
			state.waiting.length > 0 &&
			(state.allow_multiple_inside || !state.current);
		$btn.toggle(!!can);
	}

	function render_current(row) {
		const el = page.main.find('#nobatgy-current');
		if (!row) {
			el.html(`<div class="text-muted">${__('No patient currently Inside.')}</div>`);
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
					${
						state.doctor_can_call_next
							? `<button class="btn btn-success btn-sm" id="finish-visit">${__('Finish Visit')}</button>
							   <button class="btn btn-default btn-sm" id="send-back-waiting">${__('Send Back to Waiting')}</button>`
							: ''
					}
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
		el.find('#finish-visit').on('click', () => {
			frappe.call({
				method: 'nobatgy.api.queue.doctor_finish_current',
				args: { appointment: row.name },
				freeze: true,
				callback: load,
			});
		});
		el.find('#send-back-waiting').on('click', () => {
			frappe.call({
				method: 'nobatgy.api.queue.doctor_send_back_to_waiting',
				args: { appointment: row.name },
				freeze: true,
				callback: load,
			});
		});
	}

	function render_waiting(rows) {
		const html =
			rows
				.map((row) => {
					const callBtn = state.doctor_can_call_next
						? `<button class="btn btn-xs btn-primary nobatgy-doctor-call" data-name="${frappe.utils.escape_html(
								row.name
						  )}">${__('Call In')}</button>`
						: '';
					return `
			<div class="frappe-card" style="padding: 10px; margin-bottom: 8px;">
				<div class="flex justify-between" style="gap:8px; align-items:center;">
					<div>
						<strong>${frappe.utils.escape_html(row.patient_name || '')}</strong>
						<div class="small text-muted">#${row.queue_number || '-'} · ${row.appointment_time || ''}</div>
					</div>
					${callBtn}
				</div>
			</div>`;
				})
				.join('') || `<div class="text-muted small">${__('None')}</div>`;
		const box = page.main.find('#nobatgy-waiting');
		box.html(html);
		box.find('.nobatgy-doctor-call').on('click', function () {
			const name = $(this).data('name');
			frappe.call({
				method: 'nobatgy.api.queue.doctor_call_patient',
				args: { appointment: name },
				freeze: true,
				freeze_message: __('Calling patient...'),
				callback: load,
			});
		});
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
