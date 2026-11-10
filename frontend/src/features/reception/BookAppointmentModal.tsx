import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeCreateDoc, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import { todayISO } from '@/lib/format'
import type { PatientSearchHit } from '@/lib/types'

type Props = {
	open: boolean
	walkIn?: boolean
	onClose: () => void
	onCreated: () => void
}

export function BookAppointmentModal({ open, walkIn, onClose, onCreated }: Props) {
	const [query, setQuery] = useState('')
	const [patient, setPatient] = useState<PatientSearchHit | null>(null)
	const [doctor, setDoctor] = useState('')
	const [clinic, setClinic] = useState('')
	const [consultationType, setConsultationType] = useState('')
	const [price, setPrice] = useState('')
	const [date, setDate] = useState(todayISO())
	const [time, setTime] = useState('09:00:00')
	const [firstName, setFirstName] = useState('')
	const [mobile, setMobile] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	const { call: searchPatients } = useFrappePostCall<{ message?: PatientSearchHit[] } | PatientSearchHit[]>(
		'nobatgy.api.patient.search_patients'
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
	const { data: types } = useFrappeGetDocList<{ name: string; default_price?: number }>('Consultation Type', {
		fields: ['name', 'default_price'],
		limit: 50,
	})

	const [hits, setHits] = useState<PatientSearchHit[]>([])

	useEffect(() => {
		if (!open) return
		setError(null)
		setPatient(null)
		setQuery('')
		setFirstName('')
		setMobile('')
		setDate(todayISO())
		if (clinics?.length && !clinic) setClinic(clinics[0].name)
		if (doctors?.length && !doctor) setDoctor(doctors[0].name)
	}, [open])

	useEffect(() => {
		const t = types?.find((x) => x.name === consultationType)
		if (t?.default_price != null) setPrice(String(t.default_price))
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

	const canSubmit = useMemo(() => {
		return !!(patient || (firstName && mobile)) && doctor && clinic && consultationType && price && date
	}, [patient, firstName, mobile, doctor, clinic, consultationType, price, date])

	async function submit() {
		setBusy(true)
		setError(null)
		try {
			let patientId = patient?.name
			if (!patientId) {
				patientId = unwrapMessage<string>(
					await createPatient({
						payload: {
							first_name: firstName,
							mobile,
							clinic,
						},
					})
				)
			}
			if (!patientId) throw new Error('Could not resolve patient')
			await createDoc('Appointment', {
				patient: patientId,
				doctor,
				clinic,
				consultation_type: consultationType,
				consultation_price: Number(price),
				appointment_date: date,
				appointment_time: time || undefined,
				is_walk_in: walkIn ? 1 : 0,
				queue_status: walkIn ? 'Waiting' : 'Booked',
				payment_status: 'Unpaid',
			})
			onCreated()
			onClose()
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<Modal open={open} onClose={onClose} title={title} wide>
			<div className="space-y-4">
				{error ? <p className="text-sm text-accent">{error}</p> : null}

				<section>
					<p className="nb-label mb-2">Patient</p>
					{patient ? (
						<div className="flex items-center justify-between rounded-lg border border-surface-line bg-surface-muted px-3 py-2">
							<div>
								<p className="font-semibold">{patient.patient_name || patient.name}</p>
								<p className="text-sm text-ink/55">{patient.mobile}</p>
							</div>
							<button type="button" className="nb-btn-ghost !py-1" onClick={() => setPatient(null)}>
								Change
							</button>
						</div>
					) : (
						<>
							<input className="nb-input" placeholder="Search name / phone / NID" value={query} onChange={(e) => setQuery(e.target.value)} />
							{hits.length ? (
								<ul className="mt-2 max-h-40 overflow-auto rounded-lg border border-surface-line">
									{hits.map((hit) => (
										<li key={hit.name}>
											<button
												type="button"
												className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-surface-muted"
												onClick={() => {
													setPatient(hit)
													setQuery('')
													setHits([])
												}}
											>
												<span className="font-medium">{hit.patient_name || hit.name}</span>
												<span className="text-xs text-ink/55">{hit.mobile}</span>
											</button>
										</li>
									))}
								</ul>
							) : null}
							<div className="mt-3 grid gap-2 sm:grid-cols-2">
								<input className="nb-input" placeholder="New patient first name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
								<input className="nb-input" placeholder="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
							</div>
						</>
					)}
				</section>

				<section className="grid gap-3 sm:grid-cols-2">
					<label className="block text-sm">
						<span className="mb-1 block font-medium">Clinic</span>
						<select className="nb-input" value={clinic} onChange={(e) => setClinic(e.target.value)}>
							<option value="">Select…</option>
							{(clinics || []).map((c) => (
								<option key={c.name} value={c.name}>
									{c.clinic_name || c.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">Doctor</span>
						<select className="nb-input" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
							<option value="">Select…</option>
							{(doctors || []).map((d) => (
								<option key={d.name} value={d.name}>
									{d.doctor_name || d.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">Consultation type</span>
						<select className="nb-input" value={consultationType} onChange={(e) => setConsultationType(e.target.value)}>
							<option value="">Select…</option>
							{(types || []).map((t) => (
								<option key={t.name} value={t.name}>
									{t.name}
								</option>
							))}
						</select>
					</label>
					<label className="block text-sm">
						<span className="mb-1 block font-medium">Price (EGP)</span>
						<input className="nb-input" value={price} onChange={(e) => setPrice(e.target.value)} />
					</label>
					{!walkIn ? (
						<>
							<label className="block text-sm">
								<span className="mb-1 block font-medium">Date</span>
								<input type="date" className="nb-input" value={date} onChange={(e) => setDate(e.target.value)} />
							</label>
							<label className="block text-sm">
								<span className="mb-1 block font-medium">Time</span>
								<input type="time" className="nb-input" value={time.slice(0, 5)} onChange={(e) => setTime(`${e.target.value}:00`)} />
							</label>
						</>
					) : null}
				</section>

				<div className="flex justify-end gap-2 pt-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						Cancel
					</button>
					<button type="button" className="nb-btn-accent" disabled={!canSubmit || busy} onClick={() => void submit()}>
						{busy ? 'Saving…' : walkIn ? 'Check in walk-in' : 'Book'}
					</button>
				</div>
			</div>
		</Modal>
	)
}
