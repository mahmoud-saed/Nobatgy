frappe.pages['patient_timeline'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __('Patient Timeline'),
		single_column: true,
	});

	page.main.html(`
		<div class="nobatgy-timeline">
			<div class="frappe-control" data-fieldname="patient" style="max-width:360px;margin-bottom:16px;"></div>
			<div id="nobatgy-timeline-list"></div>
		</div>
	`);

	const patient_field = frappe.ui.form.make_control({
		df: { fieldtype: 'Link', options: 'Patient', label: __('Patient'), fieldname: 'patient' },
		parent: page.main.find('[data-fieldname="patient"]'),
		render_input: true,
	});
	patient_field.refresh();
	patient_field.$input.on('change', () => load(patient_field.get_value()));

	const route_patient = frappe.get_route()[1];
	if (route_patient) {
		patient_field.set_value(route_patient);
		load(route_patient);
	}

	function load(patient) {
		const box = page.main.find('#nobatgy-timeline-list');
		if (!patient) {
			box.html(`<div class="text-muted">${__('Select a patient')}</div>`);
			return;
		}
		frappe.call({
			method: 'nobatgy.api.timeline.get_patient_timeline',
			args: { patient },
			freeze: true,
			callback(r) {
				const rows = r.message || [];
				if (!rows.length) {
					box.html(`<div class="text-muted">${__('No timeline entries yet')}</div>`);
					return;
				}
				box.html(
					rows
						.map(
							(row) => `
					<div class="frappe-card nobatgy-timeline-item" style="padding:12px;margin-bottom:8px;cursor:pointer;"
						data-doctype="${row.doctype}" data-name="${row.name}" data-file="${frappe.utils.escape_html(row.file_url || '')}">
						<div class="flex justify-between">
							<strong>${frappe.utils.escape_html(row.title || row.doctype)}</strong>
							<span class="text-muted small">${row.date || ''}</span>
						</div>
						<div class="small">${frappe.utils.escape_html(row.summary || '')}</div>
						<div class="small text-muted">${row.status || ''}${row.doctor ? ' · ' + row.doctor : ''}${row.file_url ? ' · ' + __('File') : ''}</div>
					</div>`
						)
						.join('')
				);
				box.find('.nobatgy-timeline-item').on('click', function () {
					const file = $(this).data('file');
					if (file) {
						window.open(file, '_blank');
						return;
					}
					frappe.set_route('Form', $(this).data('doctype'), $(this).data('name'));
				});
			},
		});
	}
};
