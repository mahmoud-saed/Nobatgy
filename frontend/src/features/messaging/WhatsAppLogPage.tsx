import { Link } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, useFrappeGetDocList } from '@/lib/frappe'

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
				eyebrow="Messaging"
				title="WhatsApp log"
				subtitle="Outbound and inbound message audit for this clinic."
			/>
			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !error && !(data || []).length ? <EmptyState title="No messages logged yet" /> : null}
			<div className="space-y-2">
				{(data || []).map((row) => (
					<div key={row.name} className="nb-panel flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<span className="font-semibold text-brand-deep">{row.event_type || row.name}</span>
								<SoftBadge tone="muted">{row.direction || '—'}</SoftBadge>
								<SoftBadge tone={row.status === 'Failed' ? 'accent' : 'brand'}>{row.status || '—'}</SoftBadge>
							</div>
							<p className="mt-1 text-sm text-ink/60">
								{row.creation}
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
							{row.error_message ? <p className="mt-1 text-xs text-accent">{row.error_message}</p> : null}
						</div>
					</div>
				))}
			</div>
		</div>
	)
}
