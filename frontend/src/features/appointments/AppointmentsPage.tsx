import { useMemo, useState } from 'react'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { BookAppointmentModal } from '@/features/reception/BookAppointmentModal'
import { QueueGlance, QueueKanban } from '@/features/queue/QueueKanban'
import { errMessage, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import { todayISO } from '@/lib/format'
import type { QueueStatus, ReceptionRow } from '@/lib/types'

import { t, intlLocale } from '@/lib/i18n'
export function AppointmentsPage() {
	const [date, setDate] = useState(todayISO())
	const [busy, setBusy] = useState(false)
	const [actionError, setActionError] = useState<string | null>(null)
	const [bookOpen, setBookOpen] = useState(false)

	const { data, isLoading, error, mutate } = useFrappeGetDocList<ReceptionRow>('Appointment', {
		fields: [
			'name',
			'patient',
			'patient_name',
			'patient_mobile',
			'doctor',
			'appointment_date',
			'appointment_time',
			'queue_status',
			'payment_status',
			'consultation_type',
			'consultation_type_name',
			'consultation_price',
			'amount_due',
			'queue_number',
			'is_walk_in',
			'clinic',
		],
		filters: [['appointment_date', '=', date]],
		orderBy: { field: 'appointment_time', order: 'asc' },
		limit: 200,
	})

	const { data: doctors } = useFrappeGetDocList<{ name: string; doctor_name?: string }>('Doctor', {
		fields: ['name', 'doctor_name'],
		limit: 100,
	})

	const { call: setQueueStatus } = useFrappePostCall('nobatgy.api.queue.set_queue_status')
	const { call: setPaymentStatus } = useFrappePostCall('nobatgy.api.queue.set_payment_status')

	const rows = useMemo(() => {
		const map = new Map((doctors || []).map((d) => [d.name, d.doctor_name || d.name]))
		return (data || []).map((row) => ({
			...row,
			doctor_name: map.get(row.doctor || '') || row.doctor,
		}))
	}, [data, doctors])

	async function onMove(appointment: string, queue_status: QueueStatus) {
		setBusy(true)
		setActionError(null)
		try {
			await setQueueStatus({ appointment, queue_status })
			await mutate()
		} catch (e) {
			setActionError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function onPayment(appointment: string, payment_status: string) {
		setBusy(true)
		setActionError(null)
		try {
			await setPaymentStatus({ appointment, payment_status })
			await mutate()
		} catch (e) {
			setActionError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	const dayLabel = new Date(`${date}T12:00:00`).toLocaleDateString(intlLocale(), {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
	})

	return (
		<div>
			<PageHeader
				eyebrow={t("Schedule")}
				title={t("Appointments")}
				subtitle={`${dayLabel} · ${rows.length} appointments`}
				actions={
					<>
						<input type="date" className="nb-input !w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							{t("Refresh")}
						</button>
						<button type="button" className="nb-btn-primary" onClick={() => setBookOpen(true)}>
							{t("Book")}
						</button>
					</>
				}
			/>

			{actionError ? (
				<div className="mb-3">
					<ErrorBlock message={actionError} />
				</div>
			) : null}
			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}

			{!isLoading && !error ? (
				<>
					<QueueGlance rows={rows} />
					<QueueKanban
						rows={rows}
						busy={busy}
						columnIds={['arriving', 'waiting', 'inside', 'done']}
						onMove={onMove}
						onPayment={(a, p) => void onPayment(a, p)}
					/>
				</>
			) : null}

			<BookAppointmentModal
				open={bookOpen}
				defaultDate={date}
				onClose={() => setBookOpen(false)}
				onCreated={() => void mutate()}
			/>
		</div>
	)
}
