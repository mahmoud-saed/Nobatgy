frappe.pages['reception_dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Reception Dashboard'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-reception">
			<div class="flex justify-between align-center" style="gap: 12px; margin-bottom: 16px; flex-wrap: wrap;">
				<div class="flex" style="gap: 8px; flex-wrap: wrap;">
					<div class="frappe-control" data-fieldname="doctor_filter"></div>
					<div class="frappe-control" data-fieldname="status_filter"></div>
					<div class="frappe-control" data-fieldname="search"></div>
				</div>
				<div class="flex" style="gap: 8px;">
					<button class="btn btn-default btn-sm" id="nobatgy-refresh">${__('Refresh')}</button>
					<button class="btn btn-primary btn-sm" id="nobatgy-walkin">${__('Walk-in')}</button>
					<button class="btn btn-default btn-sm" id="nobatgy-book">${__('Book Appointment')}</button>
				</div>
			</div>
			<div id="nobatgy-columns" class="row"></div>
		</div>
	`);

	const state = {
		doctor: null,
		status: null,
		search: '',
		rows: [],
	};

	const doctor_field = frappe.ui.form.make_control({
		df: { fieldtype: 'Link', options: 'Doctor', label: __('Doctor'), fieldname: 'doctor_filter' },
		parent: page.main.find('[data-fieldname="doctor_filter"]'),
		render_input: true,
	});
	doctor_field.refresh();
	doctor_field.$input.on('change', () => {
		state.doctor = doctor_field.get_value();
		load();
	});

	const status_field = frappe.ui.form.make_control({
		df: {
			fieldtype: 'Select',
			label: __('Status'),
			fieldname: 'status_filter',
			options: '\nBooked\nWaiting\nInside\nDone\nCancelled\nNo-show',
		},
		parent: page.main.find('[data-fieldname="status_filter"]'),
		render_input: true,
	});
	status_field.refresh();
	status_field.$input.on('change', () => {
		state.status = status_field.get_value();
		render();
	});

	const search_field = frappe.ui.form.make_control({
		df: { fieldtype: 'Data', label: __('Search name / phone'), fieldname: 'search' },
		parent: page.main.find('[data-fieldname="search"]'),
		render_input: true,
	});
	search_field.refresh();
	search_field.$input.on('input', frappe.utils.debounce(() => {
		state.search = (search_field.get_value() || '').toLowerCase();
		render();
	}, 250));

	page.main.find('#nobatgy-refresh').on('click', load);
	page.main.find('#nobatgy-book').on('click', () => frappe.new_doc('Appointment'));
	page.main.find('#nobatgy-walkin').on('click', () => {
		frappe.new_doc('Appointment', { is_walk_in: 1, queue_status: 'Waiting' });
	});

	frappe.realtime.on('nobatgy_queue_update', () => load());

	const columns = [
		{ key: 'Booked', title: __('Booked / Not Arrived') },
		{ key: 'Waiting', title: __('Waiting') },
		{ key: 'Inside', title: __('Inside') },
		{ key: 'Done', title: __('Completed') },
		{ key: 'Cancelled', title: __('Cancelled / No-show'), include: ['Cancelled', 'No-show'] },
	];

	function load() {
		frappe.call({
			method: 'nobatgy.api.queue.get_reception_board',
			args: { doctor: state.doctor || undefined },
			freeze: true,
			callback(r) {
				state.rows = r.message || [];
				render();
			},
		});
	}

	function filtered_rows(status_keys) {
		return state.rows.filter((row) => {
			if (!status_keys.includes(row.queue_status)) return false;
			if (state.status && row.queue_status !== state.status && !(state.status === 'Cancelled' && ['Cancelled', 'No-show'].includes(row.queue_status))) {
				if (state.status === 'Cancelled') {
					if (!['Cancelled', 'No-show'].includes(row.queue_status)) return false;
				} else if (row.queue_status !== state.status) {
					return false;
				}
			}
			if (state.search) {
				const hay = `${row.patient_name || ''} ${row.patient_mobile || ''} ${row.patient || ''}`.toLowerCase();
				if (!hay.includes(state.search)) return false;
			}
			return true;
		});
	}

	function action_buttons(row) {
		const buttons = [];
		if (row.queue_status === 'Booked') {
			buttons.push(btn('Arrived → Waiting', 'Waiting', row.name));
			buttons.push(btn('No-show', 'No-show', row.name));
			buttons.push(btn('Cancel', 'Cancelled', row.name));
		}
		if (row.queue_status === 'Waiting') {
			buttons.push(btn('Call Inside', 'Inside', row.name, true));
			buttons.push(btn('No-show', 'No-show', row.name));
			buttons.push(btn('Undo → Booked', 'Booked', row.name));
		}
		if (row.queue_status === 'Inside') {
			buttons.push(btn('Mark Done', 'Done', row.name, true));
			buttons.push(btn('Undo → Waiting', 'Waiting', row.name));
		}
		if (row.queue_status === 'Done') {
			buttons.push(btn('Undo → Inside', 'Inside', row.name));
		}
		if (row.queue_status === 'No-show') {
			buttons.push(btn('Undo → Waiting', 'Waiting', row.name));
			buttons.push(btn('Undo → Booked', 'Booked', row.name));
		}
		if (row.queue_status === 'Cancelled') {
			buttons.push(btn('Undo → Booked', 'Booked', row.name));
		}
		return buttons.join(' ');
	}

	function btn(label, status, name, primary) {
		const cls = primary ? 'btn-primary' : 'btn-default';
		return `<button class="btn btn-xs ${cls} nobatgy-set-status" data-name="${name}" data-status="${status}">${__(label)}</button>`;
	}

	function patient_link(row) {
		const name = frappe.utils.escape_html(row.patient_name || row.patient || '');
		const id = frappe.utils.escape_html(row.patient || '');
		if (!row.patient) {
			return `<div class="bold">${name}</div>`;
		}
		return `<div class="bold">
			<a href="#" class="nobatgy-open-patient" data-patient="${id}">${name}</a>
		</div>
		<div class="text-muted small">
			<a href="#" class="nobatgy-open-patient" data-patient="${id}">${id}</a>
			· <a href="#" class="nobatgy-open-appointment" data-appointment="${frappe.utils.escape_html(row.name)}">${__('Appt')}</a>
		</div>`;
	}

	function render() {
		const html = columns
			.map((col) => {
				const keys = col.include || [col.key];
				const rows = filtered_rows(keys);
				const cards = rows
					.map(
						(row) => `
					<div class="frappe-card" style="padding: 10px; margin-bottom: 8px;">
						${patient_link(row)}
						<div class="text-muted small">${frappe.utils.escape_html(row.patient_mobile || '')}</div>
						<div class="small">${__('Dr.')} ${frappe.utils.escape_html(row.doctor_name || '')}</div>
						<div class="small">${row.appointment_time || ''} · ${frappe.utils.escape_html(row.consultation_type || '')} · ${format_currency(row.consultation_price)} EGP</div>
						<div class="small text-muted">#${row.queue_number || '-'} · ${row.queue_status}</div>
						<div style="margin-top: 8px; display:flex; gap:4px; flex-wrap:wrap;">${action_buttons(row)}</div>
					</div>`
					)
					.join('');
				return `
				<div class="col-md-2 col-sm-6" style="min-width: 200px; flex: 1;">
					<div class="bold" style="margin-bottom: 8px;">${col.title} (${rows.length})</div>
					${cards || `<div class="text-muted small">${__('None')}</div>`}
				</div>`;
			})
			.join('');
		page.main.find('#nobatgy-columns').html(html);
		page.main.find('.nobatgy-set-status').on('click', function () {
			const name = $(this).data('name');
			const status = $(this).data('status');
			frappe.call({
				method: 'nobatgy.api.queue.set_queue_status',
				args: { appointment: name, queue_status: status },
				freeze: true,
				callback: load,
			});
		});
		page.main.find('.nobatgy-open-patient').on('click', function (e) {
			e.preventDefault();
			const patient = $(this).data('patient');
			if (patient) {
				frappe.set_route('Form', 'Patient', patient);
			}
		});
		page.main.find('.nobatgy-open-appointment').on('click', function (e) {
			e.preventDefault();
			const appointment = $(this).data('appointment');
			if (appointment) {
				frappe.set_route('Form', 'Appointment', appointment);
			}
		});
	}

	function format_currency(v) {
		return v == null ? '-' : Number(v).toFixed(2);
	}

	load();
};
