import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappeGetDoc } from '@/lib/frappe'
import type { TimelineEntry } from '@/lib/types'

import { t } from '@/lib/i18n'
function hrefFor(entry: TimelineEntry): string | null {
	if (entry.doctype === 'Clinical Note') return `/clinical/notes/${entry.name}`
	if (entry.doctype === 'Prescription') return `/prescriptions/${entry.name}`
	if (entry.doctype === 'Appointment') return `/appointments/${entry.name}`
	if (entry.doctype === 'Patient Investigation' && entry.file_url) return entry.file_url
	return null
}

export function TimelineList({
	entries,
	highlightAppointmentId,
}: {
	entries: TimelineEntry[]
	highlightAppointmentId?: string | null
}) {
	return (
		<ol className="relative space-y-3 border-s-2 border-brand/20 ps-5">
			{entries.map((entry) => {
				const href = hrefFor(entry)
				const external = entry.doctype === 'Patient Investigation'
				const isCurrent =
					!!highlightAppointmentId && entry.doctype === 'Appointment' && entry.name === highlightAppointmentId
				const panelClass = `nb-panel block px-4 py-3 transition ${
					isCurrent ? 'border-accent/40 bg-accent/5 ring-1 ring-accent/25' : 'hover:border-brand/30'
				}`

				const inner = (
					<>
						<div className="flex flex-wrap items-center gap-2">
							<span className="font-semibold text-brand-deep">{entry.title || entry.doctype}</span>
							<SoftBadge tone="muted">{entry.doctype}</SoftBadge>
							{entry.status ? <SoftBadge>{entry.status}</SoftBadge> : null}
							{isCurrent ? <SoftBadge tone="accent">{t("This visit")}</SoftBadge> : null}
						</div>
						<p className="mt-1 text-sm text-ink/60">
							{entry.date || '—'}
							{entry.doctor ? ` · ${entry.doctor}` : ''}
						</p>
						{entry.summary ? <p className="mt-1 text-sm text-ink/80">{entry.summary}</p> : null}
						{external && entry.file_url ? <p className="mt-1 text-xs font-medium text-accent">{t("Open file")}</p> : null}
					</>
				)

				return (
					<li key={`${entry.doctype}-${entry.name}`} className="relative">
						<span
							className={`absolute -start-[1.4rem] top-3 h-2.5 w-2.5 rounded-full ${
								isCurrent ? 'bg-accent ring-2 ring-accent/30' : 'bg-accent'
							}`}
						/>
						{href && external ? (
							<a href={href} target="_blank" rel="noreferrer" className={panelClass}>
								{inner}
							</a>
						) : href ? (
							<Link to={href} className={panelClass}>
								{inner}
							</Link>
						) : (
							<div className={`${panelClass} ${isCurrent ? '' : ''}`}>{inner}</div>
						)}
					</li>
				)
			})}
		</ol>
	)
}

export function TimelinePage({
	patientId: patientIdProp,
	embedded = false,
	highlightAppointmentId,
}: {
	patientId?: string
	embedded?: boolean
	highlightAppointmentId?: string | null
} = {}) {
	const { patientId: paramId = '' } = useParams()
	const patientId = patientIdProp || paramId
	const { data: patient } = useFrappeGetDoc<{ patient_name?: string }>('Patient', patientId)
	const { data: rawTimeline, isLoading, error } = useFrappeGetCall<TimelineEntry[] | { message: TimelineEntry[] }>(
		'nobatgy.api.timeline.get_patient_timeline',
		patientId ? { patient: patientId } : undefined,
		patientId ? `timeline-${patientId}` : null
	)
	const data = unwrapMessage<TimelineEntry[]>(rawTimeline) || []

	return (
		<div>
			{embedded ? null : (
				<PageHeader
					eyebrow={t("Clinical history")}
					title={t("Patient timeline")}
					subtitle={patient?.patient_name || patientId}
					actions={
						<Link className="nb-btn-ghost" to={`/patients/${patientId}`}>
							{t("Back to profile")}
						</Link>
					}
				/>
			)}
			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !data.length ? <EmptyState title={t("No timeline entries yet")} /> : null}
			{!isLoading && data.length ? (
				<TimelineList entries={data} highlightAppointmentId={highlightAppointmentId} />
			) : null}
		</div>
	)
}
