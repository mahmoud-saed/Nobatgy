import { useEffect, useState } from 'react'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'

import { localized, t } from '@/lib/i18n'
type AppointmentDoc = {
	name: string
	patient?: string
	patient_name?: string
	doctor?: string
	clinic?: string
	appointment_date?: string
	appointment_time?: string
	consultation_type?: string
	consultation_price?: number
	notes?: string
	queue_status?: string
}

type ConflictHit = {
	name: string
	patient_name?: string
	appointment_time?: string
}

type Props = {
	open: boolean
	appointmentId: string | null
	onClose: () => void
	onSaved: () => void
}

export function EditAppointmentModal({ open, appointmentId, onClose, onSaved }: Props) {
	const { confirm, dialog: confirmDialog } = useConfirmDialog()
	const [doctor, setDoctor] = useState('')
	const [date, setDate] = useState('')
	const [time, setTime] = useState('09:00:00')
	const [consultationType, setConsultationType] = useState('')
	const [price, setPrice] = useState('')
	const [notes, setNotes] = useState('')
	const [notifyPatient, setNotifyPatient] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const [baseline, setBaseline] = useState<AppointmentDoc | null>(null)

	const { data, isLoading, error: loadError } = useFrappeGetDoc<AppointmentDoc>('Appointment', appointmentId || '')

	const { call: updateAppointment } = useFrappePostCall('nobatgy.api.appointment.update_appointment')

	const { data: doctors } = useFrappeGetDocList<{ name: string; doctor_name?: string }>('Doctor', {
		fields: ['name', 'doctor_name'],
		filters: [['status', '=', 'Active']],
		limit: 50,
	})
	const { data: types } = useFrappeGetDocList<{ name: string; default_price?: number; type_name?: string; type_name_ar?: string }>('Consultation Type', {
		fields: ['name', 'default_price', 'type_name', 'type_name_ar'],
		filters: [['is_active', '=', 1]],
		limit: 50,
	})

	useEffect(() => {
		if (!open || !data) return
		setBaseline(data)
		setDoctor(data.doctor || '')
		setDate(String(data.appointment_date || ''))
		setTime(String(data.appointment_time || '09:00:00'))
		setConsultationType(data.consultation_type || '')
		setPrice(data.consultation_price != null ? String(data.consultation_price) : '')
		setNotes(data.notes || '')
		setNotifyPatient(false)
		setError(null)
	}, [open, data])

	useEffect(() => {
		if (!baseline) return
		if (consultationType && consultationType !== baseline.consultation_type) {
			const tItem = types?.find((x) => x.name === consultationType)
			if (tItem?.default_price != null) setPrice(String(tItem.default_price))
		}
	}, [consultationType, types, baseline])

	async function save() {
		if (!appointmentId || !baseline) return
		setBusy(true)
		setError(null)
		try {
			const scheduleChanged =
				doctor !== (baseline.doctor || '') ||
				date !== String(baseline.appointment_date || '') ||
				String(time) !== String(baseline.appointment_time || '') ||
				consultationType !== (baseline.consultation_type || '')

			if (scheduleChanged) {
				const ok = await confirm({
					title: t("Confirm reschedule"),
					message: t("Doctor, date, or time will change. Save this reschedule?"),
					confirmLabel: t("Save reschedule"),
					cancelLabel: t("Keep editing"),
					tone: 'brand',
				})
				if (!ok) return
			}

			const payload = {
				appointment: appointmentId,
				doctor,
				appointment_date: date,
				appointment_time: time,
				consultation_type: consultationType,
				consultation_price: Number(price),
				notes,
				notify_patient: notifyPatient ? 1 : 0,
				force: 0 as number,
			}

			let res = unwrapMessage<{ saved?: boolean; conflicts?: ConflictHit[] }>(await updateAppointment(payload))

			if (res && res.saved === false && res.conflicts?.length) {
				const labels = res.conflicts
					.slice(0, 3)
					.map((c) => `${c.patient_name || c.name} @ ${String(c.appointment_time || '').slice(0, 5)}`)
					.join(', ')
				const proceed = await confirm({
					title: t("Schedule conflict"),
					message: (
						<div className="space-y-2">
							<p>
								{t("This overlaps")} {res.conflicts.length} appointment{res.conflicts.length > 1 ? 's' : ''}:
							</p>
							<p className="rounded-lg bg-surface-muted px-3 py-2 text-brand-deep">{labels}</p>
							<p>{t("Save anyway?")}</p>
						</div>
					),
					confirmLabel: t("Save anyway"),
					cancelLabel: t("Keep editing"),
					tone: 'accent',
				})
				if (!proceed) return
				res = unwrapMessage(await updateAppointment({ ...payload, force: 1 }))
				if (res && res.saved === false) {
					setError(t("Could not save over conflicting appointments"))
					return
				}
			}

			onSaved()
			onClose()
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<>
		<Modal open={open} onClose={onClose} title={t("Edit appointment")} wide>
			{isLoading ? <p className="text-sm text-ink/55">{t("Loading…")}</p> : null}
			{loadError ? <p className="text-sm text-accent">{errMessage(loadError)}</p> : null}

			{data ? (
				<div className="space-y-4">
					<div>
						<p className="font-semibold">{data.patient_name || data.patient}</p>
						<p className="text-sm text-ink/55">{data.name}</p>
					</div>

					{error ? <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">{error}</p> : null}

					<section className="grid gap-3 sm:grid-cols-2">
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
							<select
								className="nb-input"
								value={consultationType}
								onChange={(e) => setConsultationType(e.target.value)}
							>
								<option value="">{t("Select…")}</option>
								{(types || []).map((tItem) => (
									<option key={tItem.name} value={tItem.name}>
										{localized(tItem.type_name, tItem.type_name_ar) || tItem.name}
									</option>
								))}
							</select>
						</label>
						<label className="block text-sm">
							<span className="mb-1 block font-medium">{t("Date")}</span>
							<input type="date" className="nb-input" value={date} onChange={(e) => setDate(e.target.value)} />
						</label>
						<label className="block text-sm">
							<span className="mb-1 block font-medium">{t("Time")}</span>
							<input
								type="time"
								className="nb-input"
								value={String(time).slice(0, 5)}
								onChange={(e) => setTime(`${e.target.value}:00`)}
							/>
						</label>
						<label className="block text-sm">
							<span className="mb-1 block font-medium">{t("Price (EGP)")}</span>
							<input className="nb-input" value={price} onChange={(e) => setPrice(e.target.value)} />
						</label>
						<label className="block text-sm sm:col-span-2">
							<span className="mb-1 block font-medium">{t("Notes")}</span>
							<textarea className="nb-input min-h-[72px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} />
						</label>
					</section>

					<label className="flex items-center gap-2 text-sm">
						<input type="checkbox" checked={notifyPatient} onChange={(e) => setNotifyPatient(e.target.checked)} />
						<span>{t("Notify patient by WhatsApp about this change")}</span>
					</label>

					<div className="flex justify-end gap-2 pt-1">
						<button type="button" className="nb-btn-ghost" onClick={onClose} disabled={busy}>
							{t("Cancel")}
						</button>
						<button type="button" className="nb-btn-accent" disabled={busy || !doctor || !date} onClick={() => void save()}>
							{busy ? t("Saving…") : t("Save changes")}
						</button>
					</div>
				</div>
			) : null}
		</Modal>
			{confirmDialog}
		</>
	)
}
