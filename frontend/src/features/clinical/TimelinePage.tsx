import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappeGetDoc } from '@/lib/frappe'
import type { TimelineEntry } from '@/lib/types'

function hrefFor(entry: TimelineEntry): string | null {
	if (entry.doctype === 'Clinical Note') return `/clinical/notes/${entry.name}`
	if (entry.doctype === 'Prescription') return `/prescriptions/${entry.name}`
	if (entry.doctype === 'Appointment') return `/appointments/${entry.name}`
	return null
}

export function TimelinePage() {
	const { patientId = '' } = useParams()
	const { data: patient } = useFrappeGetDoc<{ patient_name?: string }>('Patient', patientId)
	const { data: rawTimeline, isLoading, error } = useFrappeGetCall<TimelineEntry[] | { message: TimelineEntry[] }>(
		'nobatgy.api.timeline.get_patient_timeline',
		{ patient: patientId },
		`timeline-${patientId}`
	)
	const data = unwrapMessage<TimelineEntry[]>(rawTimeline) || []

	return (
		<div>
			<PageHeader
				eyebrow="Clinical history"
				title="Patient timeline"
				subtitle={patient?.patient_name || patientId}
				actions={
					<Link className="nb-btn-ghost" to={`/patients/${patientId}`}>
						Back to profile
					</Link>
				}
			/>
			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !data.length ? <EmptyState title="No timeline entries yet" /> : null}
			<ol className="relative space-y-3 border-l-2 border-brand/20 pl-5">
				{data.map((entry) => {
					const href = hrefFor(entry)
					const inner = (
						<>
							<div className="flex flex-wrap items-center gap-2">
								<span className="font-semibold text-brand-deep">{entry.title || entry.doctype}</span>
								<SoftBadge tone="muted">{entry.doctype}</SoftBadge>
								{entry.status ? <SoftBadge>{entry.status}</SoftBadge> : null}
							</div>
							<p className="mt-1 text-sm text-ink/60">
								{entry.date || '—'}
								{entry.doctor ? ` · ${entry.doctor}` : ''}
							</p>
							{entry.summary ? <p className="mt-1 text-sm text-ink/80">{entry.summary}</p> : null}
						</>
					)
					return (
						<li key={`${entry.doctype}-${entry.name}`} className="relative">
							<span className="absolute -left-[1.4rem] top-3 h-2.5 w-2.5 rounded-full bg-accent" />
							{href ? (
								<Link to={href} className="nb-panel block px-4 py-3 transition hover:border-brand/30">
									{inner}
								</Link>
							) : (
								<div className="nb-panel px-4 py-3">{inner}</div>
							)}
						</li>
					)
				})}
			</ol>
		</div>
	)
}
