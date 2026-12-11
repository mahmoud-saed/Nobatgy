import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PaymentBadge, QueueBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappePostCall } from '@/lib/frappe'
import { copyText, egp } from '@/lib/format'

import { t } from '@/lib/i18n'
import { IntakeModal, IntakeSummary, type Intake } from '@/features/clinical/intake'
type Appt = {
	name: string
	patient?: string
	patient_name?: string
	patient_mobile?: string
	doctor?: string
	clinic?: string
	appointment_date?: string
	appointment_time?: string
	consultation_type?: string
	consultation_type_name?: string
	consultation_price?: number
	amount_due?: number
	payment_status?: string
	payment_method?: string
	queue_status?: string
	queue_number?: number
	is_walk_in?: number
	patient_confirmation?: string
	reminder_sent_on?: string
	no_show_recovery_sent_on?: string
	insurance_provider?: string
	notes?: string
} & Intake

export function AppointmentDetailPage() {
	const { appointmentId = '' } = useParams()
	const { data, error, isLoading, mutate } = useFrappeGetDoc<Appt>('Appointment', appointmentId)
	const { call: setQueueStatus } = useFrappePostCall('nobatgy.api.queue.set_queue_status')
	const { call: setPaymentStatus } = useFrappePostCall('nobatgy.api.queue.set_payment_status')
	const { call: getQueueLink } = useFrappePostCall('nobatgy.patient_services.queue_link.get_or_create_queue_link')
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [intakeOpen, setIntakeOpen] = useState(false)

	async function run(fn: () => Promise<unknown>, ok?: string) {
		setErr(null)
		try {
			await fn()
			await mutate()
			if (ok) setMsg(ok)
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <EmptyState title={t("Appointment not found")} />

	return (
		<div>
			<PageHeader
				eyebrow={t("Appointment")}
				title={data.patient_name || data.name}
				subtitle={`${data.appointment_date || ''} ${data.appointment_time || ''} · #${data.queue_number || '—'}`}
				actions={
					<>
						{data.patient ? (
							<Link className="nb-btn-ghost" to={`/patients/${data.patient}`}>
								{t("Patient")}
							</Link>
						) : null}
						<button
							type="button"
							className="nb-btn-accent"
							onClick={() =>
								void getQueueLink({ appointment: data.name })
									.then(async (res) => {
										const url = unwrapMessage<{ url?: string }>(res)?.url
										if (url) {
											await copyText(url)
											setMsg(t("Queue link copied"))
										}
									})
									.catch((e) => setErr(errMessage(e)))
							}
						>
							{t("Copy queue link")}
						</button>
					</>
				}
			/>

			{msg ? <p className="mb-3 text-sm text-brand">{msg}</p> : null}
			{err ? <div className="mb-3"><ErrorBlock message={err} /></div> : null}

			<div className="mb-4">
				<IntakeSummary intake={data} onEdit={() => setIntakeOpen(true)} />
			</div>
			{intakeOpen ? (
				<IntakeModal
					appointment={data.name}
					patientName={data.patient_name}
					onClose={() => setIntakeOpen(false)}
					onSaved={() => {
						setIntakeOpen(false)
						setMsg(t('Saved for the doctor'))
						void mutate()
					}}
				/>
			) : null}

			<div className="grid gap-4 lg:grid-cols-3">
				<section className="nb-panel space-y-3 p-4 lg:col-span-2">
					<div className="flex flex-wrap gap-2">
						<QueueBadge status={data.queue_status} />
						<PaymentBadge status={data.payment_status} />
						{data.is_walk_in ? <span className="nb-chip bg-brand/10 text-brand">{t("Walk-in")}</span> : null}
					</div>
					<dl className="grid gap-3 sm:grid-cols-2 text-sm">
						<div>
							<dt className="nb-label">{t("Doctor")}</dt>
							<dd>{data.doctor || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Clinic")}</dt>
							<dd>{data.clinic || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Type / fee")}</dt>
							<dd>
								{data.consultation_type_name || data.consultation_type || '—'} · {egp(data.amount_due ?? data.consultation_price)}
							</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Payment method")}</dt>
							<dd>{data.payment_method || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Mobile")}</dt>
							<dd>{data.patient_mobile || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Insurance")}</dt>
							<dd>{data.insurance_provider || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Patient confirmation")}</dt>
							<dd>{data.patient_confirmation || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">{t("Reminder / no-show WA")}</dt>
							<dd>
								{data.reminder_sent_on || '—'} / {data.no_show_recovery_sent_on || '—'}
							</dd>
						</div>
						<div className="sm:col-span-2">
							<dt className="nb-label">{t("Notes")}</dt>
							<dd className="whitespace-pre-wrap">{data.notes || '—'}</dd>
						</div>
					</dl>
				</section>

				<section className="nb-panel space-y-2 p-4">
					<p className="nb-label mb-2">{t("Quick actions")}</p>
					{['Waiting', 'Inside', 'Done', 'Cancelled', 'No-show', 'Booked'].map((s) => (
						<button
							key={s}
							type="button"
							className="nb-btn-ghost w-full justify-start"
							onClick={() => void run(() => setQueueStatus({ appointment: data.name, queue_status: s }), t('Moved to {status}', { status: t(s) }))}
						>
							{t("Set")} {s}
						</button>
					))}
					<hr className="border-surface-line" />
					{['Paid', 'Unpaid', 'Partial'].map((s) => (
						<button
							key={s}
							type="button"
							className="nb-btn-ghost w-full justify-start"
							onClick={() => void run(() => setPaymentStatus({ appointment: data.name, payment_status: s }), `Payment ${s}`)}
						>
							{t("Mark")} {s}
						</button>
					))}
				</section>
			</div>
		</div>
	)
}
