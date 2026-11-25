import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Alert, SuccessBlock } from '@/components/ui/Alert'
import { Drawer } from '@/components/ui/Drawer'
import { LoadingBlock } from '@/components/ui/PageHeader'
import { PaymentBadge, QueueBadge } from '@/components/ui/Badge'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { egp } from '@/lib/format'
import { canResendBookingWhatsApp, type PatientReceptionSummary, type ReceptionRow } from '@/lib/types'

type Props = {
	open: boolean
	patientId: string | null
	appointment?: ReceptionRow | null
	busy?: boolean
	message?: string | null
	onClose: () => void
	onQueueLink?: (appointment: string) => void
	onResendWhatsApp?: (appointment: string) => void
}

function formatWhen(date?: string, time?: string) {
	const d = date || ''
	const t = time ? String(time).slice(0, 5) : ''
	return [d, t].filter(Boolean).join(' · ') || '—'
}

export function PatientSidePanel({
	open,
	patientId,
	appointment,
	busy,
	message,
	onClose,
	onQueueLink,
	onResendWhatsApp,
}: Props) {
	const { data: raw, error, isLoading, mutate } = useFrappeGetCall<
		PatientReceptionSummary | { message: PatientReceptionSummary }
	>(
		'nobatgy.api.patient.get_patient_reception_summary',
		patientId ? { patient: patientId } : undefined,
		patientId ? `reception-patient-${patientId}` : null,
		{ revalidateOnFocus: false }
	)

	const summary = unwrapMessage<PatientReceptionSummary>(raw)

	useEffect(() => {
		if (open && patientId) void mutate()
	}, [open, patientId, mutate])

	if (!patientId) return null

	const contact = summary?.contact
	const showResend = appointment && canResendBookingWhatsApp(appointment)
	const title = contact?.patient_name || appointment?.patient_name || patientId

	return (
		<Drawer
			open={open}
			onClose={onClose}
			eyebrow="Patient"
			title={title}
			footer={
				<Link className="nb-btn-primary inline-flex w-full justify-center" to={`/patients/${patientId}`} onClick={onClose}>
					Open full profile
				</Link>
			}
		>
			{contact?.mobile ? <p className="-mt-2 mb-4 text-sm text-ink/55">{contact.mobile}</p> : null}
			{message ? (
				<div className="mb-3">
					<SuccessBlock message={message} />
				</div>
			) : null}
			{isLoading ? <LoadingBlock label="Loading patient…" rows={2} /> : null}
			{error ? (
				<div className="mb-3">
					<Alert tone="error">{errMessage(error)}</Alert>
				</div>
			) : null}

			{contact ? (
				<div className="space-y-5">
					<section className="space-y-2 text-sm">
						<div className="flex justify-between gap-3">
							<span className="text-ink/45">Status</span>
							<span>{contact.status || '—'}</span>
						</div>
						<div className="flex justify-between gap-3">
							<span className="text-ink/45">Sex / DOB</span>
							<span>
								{contact.sex || '—'}
								{contact.dob ? ` · ${contact.dob}` : ''}
							</span>
						</div>
						<div className="flex justify-between gap-3">
							<span className="text-ink/45">Clinic</span>
							<span>{contact.clinic || '—'}</span>
						</div>
						<div className="flex justify-between gap-3">
							<span className="text-ink/45">WhatsApp</span>
							<span>{contact.whatsapp_consent ? 'Consented' : 'No consent'}</span>
						</div>
						{contact.has_insurance ? (
							<div className="flex justify-between gap-3">
								<span className="text-ink/45">Insurance</span>
								<span>
									{contact.insurance_provider || 'Yes'}
									{contact.insurance_coverage_type === 'Fixed Amount' && contact.insurance_coverage_amount
										? ` · ${contact.insurance_coverage_amount} EGP`
										: contact.insurance_coverage_percent
											? ` · ${contact.insurance_coverage_percent}%`
											: ''}
								</span>
							</div>
						) : null}
						{summary.outstanding_payments > 0 ? (
							<div className="flex justify-between gap-3">
								<span className="text-ink/45">Outstanding</span>
								<span className="font-medium text-warning-text">{summary.outstanding_payments} visit(s)</span>
							</div>
						) : null}
					</section>

					{appointment ? (
						<section className="rounded-lg border border-surface-line bg-surface-muted/60 p-3">
							<p className="nb-label">This visit</p>
							<p className="mt-1 text-sm">
								{appointment.consultation_type || 'Appointment'}
								{appointment.queue_number ? (
									<span className="tabular"> · #{appointment.queue_number}</span>
								) : null}
							</p>
							<div className="mt-2 flex flex-wrap gap-1.5">
								<QueueBadge status={appointment.queue_status} />
								<PaymentBadge status={appointment.payment_status} />
							</div>
							<p className="mt-2 text-xs text-ink/55">
								WA: {appointment.patient_confirmation || '—'}
								{appointment.last_wa_status ? ` · ${appointment.last_wa_status}` : ''}
							</p>
							<div className="mt-3 flex flex-wrap gap-2">
								{onQueueLink ? (
									<button
										type="button"
										className="nb-btn-ghost !py-1.5 text-xs"
										disabled={busy}
										onClick={() => onQueueLink(appointment.name)}
									>
										Copy queue link
									</button>
								) : null}
								{showResend && onResendWhatsApp ? (
									<button
										type="button"
										className="nb-btn-ghost !py-1.5 text-xs"
										disabled={busy || !contact.whatsapp_consent}
										title={!contact.whatsapp_consent ? 'Patient has not consented to WhatsApp' : undefined}
										onClick={() => onResendWhatsApp(appointment.name)}
									>
										Resend confirmation
									</button>
								) : null}
							</div>
						</section>
					) : null}

					<section>
						<p className="nb-label mb-2">Family</p>
						{(summary.family || []).length === 0 ? (
							<p className="text-sm text-ink/45">No family linked</p>
						) : (
							<ul className="space-y-1.5">
								{summary.family.map((m) => (
									<li key={m.patient} className="flex justify-between gap-2 text-sm">
										<span className={m.is_self ? 'font-medium' : ''}>
											{m.patient_name || m.patient}
											{m.is_self ? ' (self)' : ''}
										</span>
										<span className="text-ink/45">{m.relationship || '—'}</span>
									</li>
								))}
							</ul>
						)}
					</section>

					<section>
						<p className="nb-label mb-2">Recent visits</p>
						{(summary.recent_appointments || []).length === 0 ? (
							<p className="text-sm text-ink/45">None</p>
						) : (
							<ul className="space-y-2">
								{summary.recent_appointments.map((a) => (
									<li key={a.name} className="rounded-lg border border-surface-line px-3 py-2 text-sm">
										<p className="font-medium">{formatWhen(a.appointment_date, a.appointment_time)}</p>
										<p className="text-xs text-ink/50">
											{a.queue_status} · {a.payment_status || '—'}
											{a.amount_due != null ? ` · ${egp(a.amount_due)}` : ''}
										</p>
									</li>
								))}
							</ul>
						)}
					</section>

					<section>
						<p className="nb-label mb-2">Upcoming</p>
						{(summary.upcoming_appointments || []).length === 0 ? (
							<p className="text-sm text-ink/45">None</p>
						) : (
							<ul className="space-y-2">
								{summary.upcoming_appointments.map((a) => (
									<li key={a.name} className="rounded-lg border border-surface-line px-3 py-2 text-sm">
										<p className="font-medium">{formatWhen(a.appointment_date, a.appointment_time)}</p>
										<p className="text-xs text-ink/50">
											{a.consultation_type || 'Visit'} · {a.queue_status}
										</p>
									</li>
								))}
							</ul>
						)}
					</section>
				</div>
			) : null}
		</Drawer>
	)
}
