import { Link } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, useFrappeGetDocList } from '@/lib/frappe'

import { t } from '@/lib/i18n'
type LogRow = {
	name: string
	creation: string
	direction?: string
	status?: string
	event_type?: string
	patient?: string
	to_number?: string
	error_message?: string
}

export function WhatsAppLogPage() {
	const { data, isLoading, error } = useFrappeGetDocList<LogRow>('WhatsApp Message Log', {
		fields: ['name', 'creation', 'direction', 'status', 'event_type', 'patient', 'to_number', 'error_message'],
		orderBy: { field: 'creation', order: 'desc' },
		limit: 50,
	})

	return (
		<div>
			<PageHeader
				eyebrow={t("Messaging")}
				title={t("WhatsApp log")}
				subtitle={t("Outbound and inbound message audit for this clinic.")}
			/>
			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !error && !(data || []).length ? (
				<EmptyState title={t("No messages logged yet")} body={t("Booking confirmations and shares will appear here.")} />
			) : null}
			<div className="overflow-hidden rounded-panel border border-surface-line bg-paper shadow-soft">
				<ul className="divide-y divide-surface-line">
					{(data || []).map((row) => (
						<li key={row.name} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
							<div className="min-w-0">
								<div className="flex flex-wrap items-center gap-2">
									<span className="font-semibold text-brand-deep">{row.event_type || row.name}</span>
									<SoftBadge tone="muted">{row.direction || '—'}</SoftBadge>
									<SoftBadge tone={row.status === 'Failed' ? 'accent' : 'brand'}>{row.status || '—'}</SoftBadge>
								</div>
								<p className="mt-1 text-sm text-ink/60">
									<span className="tabular">{row.creation}</span>
									{row.to_number ? ` · ${row.to_number}` : ''}
									{row.patient ? (
										<>
											{' · '}
											<Link className="text-brand underline-offset-2 hover:underline" to={`/patients/${row.patient}`}>
												{row.patient}
											</Link>
										</>
									) : null}
								</p>
								{row.error_message ? <p className="mt-1 text-xs text-danger-text">{row.error_message}</p> : null}
							</div>
						</li>
					))}
				</ul>
			</div>
		</div>
	)
}
