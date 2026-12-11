import { useEffect, useMemo, useState } from 'react'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeCreateDoc, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import { todayISO } from '@/lib/format'
import type { PatientSearchHit } from '@/lib/types'

import { localized, t } from '@/lib/i18n'
import { hasIntake, IntakeFields, intakeForCreate, type Intake } from '@/features/clinical/intake'
import { IconCaretDown, IconPulse } from '@/components/ui/Icons'
type DuplicateMatch = {
	name: string
	patient_name?: string
	mobile?: string
}

type DuplicatePayload = {
	blocking?: boolean
	matches?: {
		exact?: DuplicateMatch[]
		mobile?: DuplicateMatch[]
	}
}

type ConflictHit = {
	name: string
	patient_name?: string
	appointment_time?: string
	queue_status?: string
}

type Props = {
	open: boolean
	walkIn?: boolean
	defaultDate?: string
	/** Prefill from Front desk search so reception does not retype. */
	initialQuery?: string
	onClose: () => void
	onCreated: () => void
}

function splitSearchQuery(raw: string): { query: string; firstName: string; mobile: string } {
	const query = raw.trim()
	const digits = query.replace(/[^\d+]/g, '')
	const looksPhone = digits.replace(/\D/g, '').length >= 8 && /^[\d+\s\-()]+$/.test(query)
	if (looksPhone) {
		return { query, firstName: '', mobile: query }
	}
	const parts = query.split(/\s+/).filter(Boolean)
	return { query, firstName: parts[0] || '', mobile: '' }
}

function flattenDuplicates(payload: DuplicatePayload | null | undefined): DuplicateMatch[] {
	if (!payload?.matches) return []
	const seen = new Set<string>()
	const out: DuplicateMatch[] = []
	for (const group of [payload.matches.exact, payload.matches.mobile]) {
		for (const row of group || []) {
			if (!row?.name || seen.has(row.name)) continue
			seen.add(row.name)
			out.push(row)
		}
	}
	return out
}

export function BookAppointmentModal({ open, walkIn, defaultDate, initialQuery = '', onClose, onCreated }: Props) {
	const { confirm, dialog: confirmDialog } = useConfirmDialog()
	const [query, setQuery] = useState('')
	const [patient, setPatient] = useState<PatientSearchHit | null>(null)
	const [doctor, setDoctor] = useState('')
	const [clinic, setClinic] = useState('')
	const [consultationType, setConsultationType] = useState('')
	const [price, setPrice] = useState('')
	const [date, setDate] = useState(defaultDate || todayISO())
	const [time, setTime] = useState('09:00:00')
	const [notes, setNotes] = useState('')
	const [intake, setIntake] = useState<Intake>({})
	const [intakeOpen, setIntakeOpen] = useState(false)
	const [firstName, setFirstName] = useState('')
	const [mobile, setMobile] = useState('')
	const [hits, setHits] = useState<PatientSearchHit[]>([])
	const [dupes, setDupes] = useState<DuplicatePayload | null>(null)
	const [forceCreate, setForceCreate] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [success, setSuccess] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	const { call: searchPatients } = useFrappePostCall<{ message?: PatientSearchHit[] } | PatientSearchHit[]>(
		'nobatgy.api.patient.search_patients'
	)
	const { call: checkDuplicates } = useFrappePostCall<DuplicatePayload | { message: DuplicatePayload }>(
		'nobatgy.api.patient.check_duplicates'
	)
	const { call: checkConflicts } = useFrappePostCall<ConflictHit[] | { message: ConflictHit[] }>(
		'nobatgy.api.appointment.check_appointment_conflicts'
	)
	const { call: createPatient } = useFrappePostCall('nobatgy.api.patient.create_patient_if_needed')
	const { createDoc } = useFrappeCreateDoc()

	const { data: doctors } = useFrappeGetDocList<{ name: string; doctor_name?: string }>('Doctor', {
		fields: ['name', 'doctor_name'],
		filters: [['status', '=', 'Active']],
		limit: 50,
	})
	const { data: clinics } = useFrappeGetDocList<{ name: string; clinic_name?: string }>('Clinic', {
		fields: ['name', 'clinic_name'],
		limit: 20,
	})
	const { data: types } = useFrappeGetDocList<{ name: string; default_price?: number; type_name?: string; type_name_ar?: string }>('Consultation Type', {
		fields: ['name', 'default_price', 'type_name', 'type_name_ar'],
		filters: [['is_active', '=', 1]],
		limit: 50,
	})

	useEffect(() => {
		if (!open) return
		setError(null)
		setSuccess(null)
		setPatient(null)
		setHits([])
		setDupes(null)
		setForceCreate(false)
		setNotes('')
		setIntake({})
		setIntakeOpen(!!walkIn)
		const prefill = splitSearchQuery(initialQuery)
		setQuery(prefill.query)
		setFirstName(prefill.firstName)
		setMobile(prefill.mobile)
		setDate(defaultDate || todayISO())
		setTime(walkIn ? new Date().toTimeString().slice(0, 8) : '09:00:00')
		if (clinics?.length && !clinic) setClinic(clinics[0].name)
		if (doctors?.length && !doctor) setDoctor(doctors[0].name)
	}, [open, defaultDate, walkIn, initialQuery])

	useEffect(() => {
		const tItem = types?.find((x) => x.name === consultationType)
		if (tItem?.default_price != null) setPrice(String(tItem.default_price))
	}, [consultationType, types])

	useEffect(() => {
		if (!query.trim()) {
			setHits([])
			return
		}
		const handle = window.setTimeout(() => {
			void searchPatients({ query, limit: 8 })
				.then((res) => setHits(unwrapMessage<PatientSearchHit[]>(res) || []))
				.catch(() => setHits([]))
		}, 250)
		return () => window.clearTimeout(handle)
	}, [query, searchPatients])

	const title = walkIn ? 'Walk-in patient' : 'Book appointment'
	const dupeList = useMemo(() => flattenDuplicates(dupes), [dupes])

	const canSubmit = useMemo(() => {
		return !!(patient || (firstName && mobile)) && doctor && clinic && consultationType && price && date
	}, [patient, firstName, mobile, doctor, clinic, consultationType, price, date])

	function selectPatient(hit: PatientSearchHit | DuplicateMatch) {
		setPatient({
			name: hit.name,
			patient_name: hit.patient_name,
			mobile: hit.mobile,
		})
		setQuery('')
		setHits([])
		setDupes(null)
		setForceCreate(false)
		setFirstName('')
		setMobile('')
	}

	async function resolvePatientId(allowForceCreate: boolean): Promise<string> {
		if (patient?.name) return patient.name

		const payload = unwrapMessage<DuplicatePayload>(
			await checkDuplicates({
				patient_name: firstName,
				mobile,
			})
		)
		const matches = flattenDuplicates(payload)
		if (matches.length && !allowForceCreate) {
			setDupes(payload || { matches: {} })
			throw new Error(
				payload?.blocking
					? 'Possible duplicate found — select an existing patient.'
					: 'Similar patients found — select one or create anyway.'
			)
		}
		if (matches.length && allowForceCreate && payload?.blocking) {
			setDupes(payload || { blocking: true, matches: {} })
			throw new Error(t("Possible duplicate found — select an existing patient."))
		}

		const created = unwrapMessage<string>(
			await createPatient({
				payload: {
					first_name: firstName,
					mobile,
					clinic,
				},
			})
		)
		if (!created) throw new Error(t("Could not create patient"))
		return created
	}

	async function ensureNoConflicts() {
		const conflicts =
			unwrapMessage<ConflictHit[]>(
				await checkConflicts({
					doctor,
					appointment_date: date,
					appointment_time: time || '09:00:00',
					consultation_type: consultationType || undefined,
				})
			) || []
		if (!conflicts.length) return
		const labels = conflicts
			.slice(0, 3)
			.map((c) => `${c.patient_name || c.name} @ ${String(c.appointment_time || '').slice(0, 5)}`)
			.join(', ')
		const ok = await confirm({
			title: t("Schedule conflict"),
			message: (
				<div className="space-y-2">
					<p>
						{t("This slot overlaps")} {conflicts.length} {t("existing appointment")}{conflicts.length > 1 ? 's' : ''}:
					</p>
					<p className="rounded-lg bg-surface-muted px-3 py-2 text-brand-deep">
						{labels}
						{conflicts.length > 3 ? '…' : ''}
					</p>
					<p>{t("Book anyway?")}</p>
				</div>
			),
			confirmLabel: t("Book anyway"),
			cancelLabel: t("Pick another time"),
			tone: 'accent',
		})
		if (!ok) throw new Error(t("Booking cancelled — schedule conflict"))
	}

	async function submit(allowForceCreate = forceCreate) {
		setBusy(true)
		setError(null)
		setSuccess(null)
		try {
			const patientId = await resolvePatientId(allowForceCreate)
			setDupes(null)
			await ensureNoConflicts()
			await createDoc('Appointment', {
				patient: patientId,
				doctor,
				clinic,
				consultation_type: consultationType,
				consultation_price: Number(price),
				appointment_date: date,
				appointment_time: time || undefined,
				notes: notes.trim() || undefined,
				...intakeForCreate(intake),
				is_walk_in: walkIn ? 1 : 0,
				queue_status: walkIn ? 'Waiting' : 'Booked',
				payment_status: 'Unpaid',
			})
			setSuccess(walkIn ? 'Walk-in checked in' : 'Appointment booked')
			onCreated()
			window.setTimeout(() => onClose(), 800)
		} catch (e) {
			const msg = errMessage(e)
			if (
				msg === 'Booking cancelled — schedule conflict' ||
				msg.includes('Similar patients found') ||
				msg.includes('Possible duplicate found')
			) {
				setError(null)
			} else {
				setError(msg)
			}
		} finally {
			setBusy(false)
		}
	}

	return (
		<>
		<Modal open={open} onClose={onClose} title={title} wide>
			<div className="space-y-4">
				{error ? <div className="nb-alert-error">{error}</div> : null}
				{success ? <div className="nb-alert-success">{success}</div> : null}

				<section>
					<p className="nb-label mb-2">{t("Patient")}</p>
					{patient ? (
						<div className="flex items-center justify-between rounded-lg border border-surface-line bg-surface-muted px-3 py-2">
							<div>
								<p className="font-semibold">{patient.patient_name || patient.name}</p>
								<p className="text-sm text-ink/55">{patient.mobile}</p>
							</div>
							<button type="button" className="nb-btn-ghost !py-1" onClick={() => setPatient(null)}>
								{t("Change")}
							</button>
						</div>
					) : (
						<>
							<input
								className="nb-input"
								placeholder={t("Search name / phone")}
								value={query}
								onChange={(e) => setQuery(e.target.value)}
							/>
							{hits.length ? (
								<ul className="mt-2 max-h-40 overflow-auto rounded-lg border border-surface-line">
									{hits.map((hit) => (
										<li key={hit.name}>
											<button
												type="button"
												className="flex w-full flex-col items-start px-3 py-2 text-start hover:bg-surface-muted"
												onClick={() => selectPatient(hit)}
											>
												<span className="font-medium">{hit.patient_name || hit.name}</span>
												<span className="text-xs text-ink/55">{hit.mobile}</span>
											</button>
										</li>
									))}
								</ul>
							) : query.trim() ? (
								<p className="mt-2 text-sm text-ink/55">
									{t("No match in the register. Fill the fields below to create the patient and continue.")}
								</p>
							) : null}
							<div className="mt-3 grid gap-2 sm:grid-cols-2">
								<input
									className="nb-input"
									placeholder={t("New patient first name")}
									value={firstName}
									onChange={(e) => {
										setFirstName(e.target.value)
										setDupes(null)
										setForceCreate(false)
									}}
								/>
								<input
									className="nb-input"
									placeholder={t("Mobile")}
									value={mobile}
									onChange={(e) => {
										setMobile(e.target.value)
										setDupes(null)
										setForceCreate(false)
									}}
								/>
							</div>
						</>
					)}

					{!patient && dupeList.length ? (
						<div className="mt-3 rounded-lg border border-accent/25 bg-accent/5 p-3">
							<p className="text-sm font-medium text-ink">
								{dupes?.blocking ? t("Matching patients found") : t("Similar patients found")}
							</p>
							<p className="mt-1 text-xs text-ink/55">
								{dupes?.blocking
									? t("Select an existing patient to continue.")
									: t("Select an existing patient, or create a new one anyway.")}
							</p>
							<ul className="mt-2 max-h-36 space-y-1 overflow-auto">
								{dupeList.map((row) => (
									<li key={row.name}>
										<button
											type="button"
											className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-start text-sm hover:bg-paper"
											onClick={() => selectPatient(row)}
										>
											<span className="font-medium">{row.patient_name || row.name}</span>
											<span className="text-xs text-ink/50">{row.mobile}</span>
										</button>
									</li>
								))}
							</ul>
							{!dupes?.blocking ? (
								<button
									type="button"
									className="nb-btn-ghost mt-2 !py-1.5 text-sm"
									onClick={() => {
										setForceCreate(true)
										void submit(true)
									}}
									disabled={busy}
								>
									{t("Create new anyway")}
								</button>
							) : null}
						</div>
					) : null}
				</section>

				<section className="grid gap-3 sm:grid-cols-2">
					<label className="block text-sm">
						<span className="mb-1 block font-medium">{t("Clinic")}</span>
						<select className="nb-input" value={clinic} onChange={(e) => setClinic(e.target.value)}>
							<option value="">{t("Select…")}</option>
							{(clinics || []).map((c) => (
								<option key={c.name} value={c.name}>
									{c.clinic_name || c.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">{t("Doctor")}</span>
						<select className="nb-input" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
							<option value="">{t("Select…")}</option>
							{(doctors || []).map((d) => (
								<option key={d.name} value={d.name}>
									{d.doctor_name || d.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">{t("Consultation type")}</span>
						<select className="nb-input" value={consultationType} onChange={(e) => setConsultationType(e.target.value)}>
							<option value="">{t("Select…")}</option>
							{(types || []).map((tItem) => (
								<option key={tItem.name} value={tItem.name}>
									{localized(tItem.type_name, tItem.type_name_ar) || tItem.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">{t("Price (EGP)")}</span>
						<input className="nb-input" value={price} onChange={(e) => setPrice(e.target.value)} />
					</label>
					{!walkIn ? (
						<>
							<label className="block text-sm">
								<span className="mb-1 block font-medium">{t("Date")}</span>
								<input type="date" className="nb-input" value={date} onChange={(e) => setDate(e.target.value)} />
							</label>
							<label className="block text-sm">
								<span className="mb-1 block font-medium">{t("Time")}</span>
								<input
									type="time"
									className="nb-input"
									value={time.slice(0, 5)}
									onChange={(e) => setTime(`${e.target.value}:00`)}
								/>
							</label>
						</>
					) : null}
					<div className="overflow-hidden rounded-xl border border-accent/25 sm:col-span-2">
						<button
							type="button"
							onClick={() => setIntakeOpen((v) => !v)}
							className="flex w-full items-center justify-between gap-3 bg-accent/5 px-4 py-3 text-start"
							aria-expanded={intakeOpen}
						>
							<span className="flex items-center gap-2.5">
								<span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
									<IconPulse size={16} />
								</span>
								<span>
									<span className="block text-sm font-bold text-brand">{t("Complaint & vital signs")}</span>
									<span className="block text-[11px] text-ink/55">
										{hasIntake(intake) ? intake.chief_complaint || t("Vitals recorded") : t("Recorded by reception or nursing before the consultation")}
									</span>
								</span>
							</span>
							<IconCaretDown size={16} className={`shrink-0 text-ink/40 transition ${intakeOpen ? 'rotate-180' : ''}`} />
						</button>
						{intakeOpen ? (
							<div className="border-t border-accent/15 p-4">
								<IntakeFields value={intake} onChange={setIntake} compact />
							</div>
						) : null}
					</div>
					<label className="block text-sm sm:col-span-2">
						<span className="mb-1 block font-medium">{t("Booking notes (optional)")}</span>
						<textarea
							className="nb-input min-h-[72px] resize-y"
							placeholder={t("Anything the doctor or next receptionist should know")}
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
						/>
					</label>
				</section>

				<div className="flex justify-end gap-2 pt-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose} disabled={busy}>
						{t("Cancel")}
					</button>
					<button type="button" className="nb-btn-accent" disabled={!canSubmit || busy || !!success} onClick={() => void submit()}>
						{busy ? t("Saving…") : walkIn ? t("Check in walk-in") : t("Book")}
					</button>
				</div>
			</div>
		</Modal>
			{confirmDialog}
		</>
	)
}
