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
					<button class="btn btn-default btn-sm" id="nobatgy-sound" title="${__('Queue alert sound')}">${__('Sound: On')}</button>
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
		initialized: false,
		soundEnabled: true,
		audioCtx: null,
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

	page.main.find('#nobatgy-refresh').on('click', () => load());
	page.main.find('#nobatgy-book').on('click', () => frappe.new_doc('Appointment'));
	page.main.find('#nobatgy-walkin').on('click', () => {
		frappe.new_doc('Appointment', { is_walk_in: 1, queue_status: 'Waiting' });
	});
	page.main.find('#nobatgy-sound').on('click', () => {
		state.soundEnabled = !state.soundEnabled;
		localStorage.setItem('nobatgy_reception_sound', state.soundEnabled ? '1' : '0');
		sync_sound_button();
		if (state.soundEnabled) {
			play_queue_alert();
		}
	});

	frappe.realtime.on('nobatgy_queue_update', (data) => {
		load({ fromRealtime: true, event: data || {} });
	});

	const columns = [
		{ key: 'Booked', title: __('Booked / Not Arrived') },
		{ key: 'Waiting', title: __('Waiting') },
		{ key: 'Inside', title: __('Inside') },
		{ key: 'Done', title: __('Completed') },
		{ key: 'Cancelled', title: __('Cancelled / No-show'), include: ['Cancelled', 'No-show'] },
	];

	function load(opts) {
		const fromRealtime = !!(opts && opts.fromRealtime);
		const event = (opts && opts.event) || {};
		frappe.call({
			method: 'nobatgy.api.queue.get_reception_board',
			args: { doctor: state.doctor || undefined },
			freeze: !fromRealtime,
			callback(r) {
				const next = r.message || [];
				if (fromRealtime && state.initialized && should_alert_for_waiting(state.rows, next, event)) {
					play_queue_alert();
				}
				state.rows = next;
				state.initialized = true;
				render();
			},
		});
	}

	function waiting_names(rows) {
		return new Set((rows || []).filter((row) => row.queue_status === 'Waiting').map((row) => row.name));
	}

	function should_alert_for_waiting(prevRows, nextRows, event) {
		if (!state.soundEnabled) {
			return false;
		}
		if (state.doctor && event.doctor && event.doctor !== state.doctor) {
			return false;
		}
		// Prefer event payload when a patient just entered Waiting.
		if (event.queue_status === 'Waiting') {
			return true;
		}
		const prev = waiting_names(prevRows);
		const added = [...waiting_names(nextRows)].filter((name) => !prev.has(name));
		return added.length > 0;
	}

	function sync_sound_button() {
		const $btn = page.main.find('#nobatgy-sound');
		$btn.text(state.soundEnabled ? __('Sound: On') : __('Sound: Off'));
		$btn.toggleClass('btn-primary', state.soundEnabled);
		$btn.toggleClass('btn-default', !state.soundEnabled);
	}

	function play_queue_alert() {
		if (!state.soundEnabled) {
			return;
		}
		try {
			const AudioCtx = window.AudioContext || window.webkitAudioContext;
			if (!AudioCtx) {
				return;
			}
			if (!state.audioCtx) {
				state.audioCtx = new AudioCtx();
			}
			const ctx = state.audioCtx;
			if (ctx.state === 'suspended') {
				ctx.resume();
			}
			const now = ctx.currentTime;
			[880, 1174].forEach((freq, idx) => {
				const osc = ctx.createOscillator();
				const gain = ctx.createGain();
				osc.type = 'sine';
				osc.frequency.value = freq;
				gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
				gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.12 + 0.02);
				gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.2);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now + idx * 0.12);
				osc.stop(now + idx * 0.12 + 0.22);
			});
		} catch (e) {
			// Autoplay policies / missing AudioContext — ignore.
		}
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
		buttons.push(...payment_buttons(row));
		return buttons.join(' ');
	}

	function payment_buttons(row) {
		const out = [];
		if (row.payment_status !== 'Paid') {
			out.push(
				`<button class="btn btn-xs btn-success nobatgy-set-payment" data-name="${row.name}" data-payment="Paid">${__('Mark Paid')}</button>`
			);
		}
		if (row.payment_status === 'Paid' || row.payment_status === 'Partial') {
			out.push(
				`<button class="btn btn-xs btn-default nobatgy-set-payment" data-name="${row.name}" data-payment="Unpaid">${__('Mark Unpaid')}</button>`
			);
		}
		if (row.payment_status !== 'Partial') {
			out.push(
				`<button class="btn btn-xs btn-warning nobatgy-set-payment" data-name="${row.name}" data-payment="Partial">${__('Partial')}</button>`
			);
		}
		return out;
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
						<div class="small">${row.appointment_time || ''} · ${frappe.utils.escape_html(row.consultation_type || '')} · ${format_currency(row.amount_due != null ? row.amount_due : row.consultation_price)} EGP${row.payment_method ? ' · ' + frappe.utils.escape_html(row.payment_method) : ''}</div>
						<div class="small text-muted">#${row.queue_number || '-'} · ${row.queue_status} · <span class="${payment_class(row.payment_status)}">${frappe.utils.escape_html(row.payment_status || 'Unpaid')}</span></div>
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
		page.main.find('.nobatgy-set-payment').on('click', function () {
			const name = $(this).data('name');
			const payment = $(this).data('payment');
			frappe.call({
				method: 'nobatgy.api.queue.set_payment_status',
				args: { appointment: name, payment_status: payment },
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

	function payment_class(status) {
		if (status === 'Paid') return 'text-success';
		if (status === 'Partial') return 'text-warning';
		return 'text-danger';
	}

	frappe.db.get_single_value('Clinic Settings', 'reception_queue_alert_sound').then((enabled) => {
		const stored = localStorage.getItem('nobatgy_reception_sound');
		if (stored === '0' || stored === '1') {
			state.soundEnabled = stored === '1';
		} else {
			state.soundEnabled = enabled == null ? true : !!cint(enabled);
		}
		sync_sound_button();
	});
	sync_sound_button();
	load();
};
