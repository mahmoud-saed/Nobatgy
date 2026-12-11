import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { PaymentBadge, QueueBadge } from '@/components/ui/Badge'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { useSession } from '@/lib/session'

import { t } from '@/lib/i18n'
type VisitPayload = {
	patient?: { name: string; patient_name?: string; mobile?: string }
	date?: string
	appointments?: Array<{
		name: string
		appointment_time?: string
		doctor_name?: string
		doctor?: string
		queue_status?: string
		queue_number?: number
		consultation_type?: string
		consultation_type_name?: string
		payment_status?: string
		queue_url?: string | null
	}>
}

export function PatientPortalPage() {
	const { session } = useSession()
	const { data: rawVisits, isLoading, error, mutate } = useFrappeGetCall<VisitPayload | { message: VisitPayload }>(
		'nobatgy.api.portal.get_my_visits',
		undefined,
		'my-visits',
		{ revalidateOnFocus: true }
	)
	const data = unwrapMessage<VisitPayload>(rawVisits)

	const patientName = data?.patient?.patient_name || session?.patient?.patient_name || 'Patient'

	return (
		<div>
			<PageHeader
				eyebrow={t("Patient portal")}
				title={`Hello, ${patientName}`}
				subtitle={t("Your visits for today — queue position and payment status.")}
				actions={
					<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
						{t("Refresh")}
					</button>
				}
			/>

			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !(data?.appointments || []).length ? (
				<EmptyState title={t("No visits today")} body={t("When reception books you in, your appointments will show here.")} />
			) : null}

			<div className="space-y-3">
				{(data?.appointments || []).map((row) => (
					<article key={row.name} className="nb-panel px-4 py-4">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
							<div>
								<p className="tabular text-sm text-ink/55">
									{row.appointment_time || '—'}
									{row.queue_number ? ` · #${row.queue_number}` : ''}
								</p>
								<h2 className="mt-1 text-xl font-semibold text-brand">{t("Dr.")} {row.doctor_name || row.doctor || '—'}</h2>
								<p className="text-sm text-ink/60">{t(row.consultation_type_name || row.consultation_type || 'Consultation')}</p>
								<div className="mt-2 flex flex-wrap gap-2">
									<QueueBadge status={row.queue_status} />
									<PaymentBadge status={row.payment_status} />
								</div>
							</div>
							{row.queue_url ? (
								<a className="nb-btn-primary" href={row.queue_url} target="_blank" rel="noreferrer">
									{t("Open live queue")}
								</a>
							) : null}
						</div>
					</article>
				))}
			</div>
		</div>
	)
}
