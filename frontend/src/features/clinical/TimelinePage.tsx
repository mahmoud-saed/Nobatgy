import { useMemo, useState, type ComponentType } from 'react'
import { Link, useParams } from 'react-router-dom'
import { IconArrowLeft, IconCalendar, IconCaretDown, IconClipboard, IconFolder, IconRx, IconSearch, IconStethoscope } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { egp, fmtDate, fmtTime, fmtWeekday, num } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappeGetDoc } from '@/lib/frappe'
import { intlLocale, t } from '@/lib/i18n'
import type { TimelineEntry, TimelineKind } from '@/lib/types'

type Filter = 'all' | TimelineKind

const KIND: Record<TimelineKind, { label: string; icon: ComponentType<{ size?: number; className?: string }>; dot: string; chip: string }> = {
	visit: { label: 'Visits', icon: IconCalendar, dot: 'bg-brand', chip: 'bg-brand/10 text-brand' },
	note: { label: 'Clinical notes', icon: IconStethoscope, dot: 'bg-accent', chip: 'bg-warning-surface text-warning-text' },
	prescription: { label: 'Prescriptions', icon: IconRx, dot: 'bg-success', chip: 'bg-success-surface text-success-text' },
	investigation: { label: 'Investigations', icon: IconFolder, dot: 'bg-info', chip: 'bg-info-surface text-info-text' },
}

function kindOf(e: TimelineEntry): TimelineKind {
	if (e.kind) return e.kind
	if (e.doctype === 'Clinical Note') return 'note'
	if (e.doctype === 'Prescription') return 'prescription'
	if (e.doctype === 'Patient Investigation') return 'investigation'
	return 'visit'
}

function hrefFor(e: TimelineEntry): string | null {
	if (e.doctype === 'Clinical Note') return `/clinical/notes/${encodeURIComponent(e.name)}`
	if (e.doctype === 'Prescription') return `/prescriptions/${encodeURIComponent(e.name)}`
	if (e.doctype === 'Appointment') return `/appointments/${encodeURIComponent(e.name)}`
	if (e.doctype === 'Patient Investigation' && e.file_url) return e.file_url
	return null
}

/** Everything searchable about an entry, flattened. */
function haystack(e: TimelineEntry): string {
	const d = e.details || {}
	return [
		e.title,
		e.summary,
		e.status ? t(e.status) : '',
		e.status,
		e.doctor_name,
		e.name,
		d.chief_complaint,
		d.examination,
		d.diagnosis,
		d.treatment_plan,
		d.insurance,
		d.category,
		...(d.items || []).map((i) => `${i.medicine_name} ${i.dose} ${i.frequency} ${i.duration}`),
	]
		.filter(Boolean)
		.join(' ')
		.toLowerCase()
}

function Highlight({ text, q }: { text?: string | null; q: string }) {
	if (!text) return null
	if (!q) return <>{text}</>
	const i = text.toLowerCase().indexOf(q)
	if (i < 0) return <>{text}</>
	return (
		<>
			{text.slice(0, i)}
			<mark className="rounded bg-accent-soft/40 px-0.5 text-ink">{text.slice(i, i + q.length)}</mark>
			{text.slice(i + q.length)}
		</>
	)
}

function monthKey(date?: string) {
	return (date || '').slice(0, 7) || 'unknown'
}

function monthLabel(key: string) {
	if (key === 'unknown') return t('Undated')
	return new Date(`${key}-01T00:00:00`).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' })
}

function EntryCard({ e, q, highlight }: { e: TimelineEntry; q: string; highlight?: boolean }) {
	const [open, setOpen] = useState(false)
	const kind = kindOf(e)
	const meta = KIND[kind]
	const d = e.details || {}
	const href = hrefFor(e)
	const external = e.doctype === 'Patient Investigation'
	const hasDetails =
		(kind === 'note' && (d.chief_complaint || d.examination || d.diagnosis || d.treatment_plan)) ||
		(kind === 'prescription' && (d.items || []).length) ||
		(kind === 'visit' && d.price != null)
	const day = e.date ? new Date(`${e.date}T00:00:00`) : null

	return (
		<li className="relative ps-14">
			<span className="absolute start-0 top-1 flex w-10 flex-col items-center">
				<span className="tabular text-lg font-bold leading-none text-brand">{day ? day.getDate() : '—'}</span>
				<span className="mt-0.5 text-[10px] font-medium text-ink/45">{day ? day.toLocaleDateString(intlLocale(), { weekday: 'short' }) : ''}</span>
			</span>
			<span className={`absolute start-[2.65rem] top-2 h-3 w-3 rounded-full ring-4 ring-surface ${meta.dot}`} />
			<article className={`nb-panel overflow-hidden transition ${highlight ? 'ring-2 ring-accent/40' : ''}`}>
				<div className="flex items-start gap-3 px-4 py-3">
					<span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${meta.chip}`}>
						<meta.icon size={17} />
					</span>
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<p className="font-semibold text-brand-deep">
								<Highlight text={kind === 'visit' ? t(e.title || 'Visit') : e.title} q={q} />
							</p>
							{e.status ? <span className="nb-chip bg-surface-muted text-ink/60">{t(e.status)}</span> : null}
							{highlight ? <span className="nb-chip bg-warning-surface text-warning-text">{t('This visit')}</span> : null}
						</div>
						<p className="mt-0.5 text-xs text-ink/55">
							{[t(meta.label.replace(/s$/, '')), e.doctor_name, e.time ? fmtTime(e.time) : '', kind === 'investigation' && d.category ? t(d.category) : ''].filter(Boolean).join(' · ')}
						</p>
						{e.summary && kind !== 'note' ? (
							<p className="mt-1.5 line-clamp-2 text-sm text-ink/75">
								<Highlight text={e.summary} q={q} />
							</p>
						) : null}
						{kind === 'note' && d.chief_complaint ? (
							<p className="mt-1.5 text-sm text-ink/75">
								<span className="text-ink/45">{t('Complaint')}: </span>
								<Highlight text={d.chief_complaint} q={q} />
							</p>
						) : null}
					</div>
					<div className="flex shrink-0 items-center gap-1">
						{href ? (
							external ? (
								<a href={href} target="_blank" rel="noreferrer" className="nb-btn-ghost !px-2.5 !py-1 text-xs">
									{t('Open file')}
								</a>
							) : (
								<Link to={href} className="nb-btn-ghost !px-2.5 !py-1 text-xs">
									{t('Open')}
								</Link>
							)
						) : null}
						{hasDetails ? (
							<button type="button" className="nb-btn-ghost !px-2 !py-1" aria-expanded={open} aria-label={t('Details')} onClick={() => setOpen((v) => !v)}>
								<IconCaretDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} />
							</button>
						) : null}
					</div>
				</div>

				{open ? (
					<div className="border-t border-surface-line bg-surface/50 px-4 py-3 text-sm">
						{kind === 'note' ? (
							<dl className="grid gap-3 sm:grid-cols-2">
								{(
									[
										['Chief complaint', d.chief_complaint],
										['Examination', d.examination],
										['Diagnosis', d.diagnosis],
										['Treatment plan', d.treatment_plan],
									] as const
								)
									.filter(([, v]) => v)
									.map(([label, v]) => (
										<div key={label}>
											<dt className="text-[11px] font-semibold text-ink/50">{t(label)}</dt>
											<dd className="mt-0.5 whitespace-pre-wrap text-ink/85">
												<Highlight text={v} q={q} />
											</dd>
										</div>
									))}
								{d.follow_up_date ? (
									<div>
										<dt className="text-[11px] font-semibold text-ink/50">{t('Follow-up date')}</dt>
										<dd className="mt-0.5 font-semibold text-brand">{fmtDate(d.follow_up_date)}</dd>
									</div>
								) : null}
							</dl>
						) : null}
						{kind === 'prescription' ? (
							<ol className="space-y-1.5">
								{(d.items || []).map((it, i) => (
									<li key={i} className="flex flex-wrap items-baseline gap-x-2">
										<span className="tabular text-xs text-ink/40">{i + 1}.</span>
										<span className="font-semibold" dir="auto">
											<Highlight text={it.medicine_name} q={q} />
										</span>
										<span className="text-xs text-ink/60">{[it.dose, it.frequency, it.duration, it.timing].filter(Boolean).join(' · ')}</span>
									</li>
								))}
							</ol>
						) : null}
						{kind === 'visit' ? (
							<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
								<div>
									<dt className="text-[11px] text-ink/50">{t('Visit total')}</dt>
									<dd className="tabular font-semibold">{egp(d.price)}</dd>
								</div>
								<div>
									<dt className="text-[11px] text-ink/50">{t('Paid')}</dt>
									<dd className="tabular font-semibold">{egp(d.amount_paid)}</dd>
								</div>
								{d.insurance_covered ? (
									<div>
										<dt className="text-[11px] text-ink/50">{d.insurance || t('Insurance')}</dt>
										<dd className="tabular font-semibold text-success-text">{egp(d.insurance_covered)}</dd>
									</div>
								) : null}
								<div>
									<dt className="text-[11px] text-ink/50">{t('Payment')}</dt>
									<dd className="font-semibold">{d.payment_status ? t(d.payment_status) : '—'}</dd>
								</div>
							</dl>
						) : null}
					</div>
				) : null}
			</article>
		</li>
	)
}

export function TimelineList({ entries, highlightAppointmentId, query = '' }: { entries: TimelineEntry[]; highlightAppointmentId?: string | null; query?: string }) {
	const groups = useMemo(() => {
		const map = new Map<string, TimelineEntry[]>()
		for (const e of entries) {
			const k = monthKey(e.date)
			map.set(k, [...(map.get(k) || []), e])
		}
		return [...map.entries()]
	}, [entries])

	return (
		<div className="space-y-6">
			{groups.map(([key, rows]) => (
				<section key={key}>
					<h3 className="sticky top-0 z-10 mb-3 flex items-center gap-3 bg-surface/95 py-1 text-sm font-bold text-brand backdrop-blur">
						{monthLabel(key)}
						<span className="h-px flex-1 bg-surface-line" />
						<span className="text-xs font-medium text-ink/45">{t('{n} entries', { n: rows.length })}</span>
					</h3>
					<ol className="relative space-y-3 before:absolute before:bottom-2 before:start-[3.02rem] before:top-2 before:w-px before:bg-surface-line">
						{rows.map((e) => (
							<EntryCard
								key={`${e.doctype}-${e.name}`}
								e={e}
								q={query}
								highlight={!!highlightAppointmentId && (e.name === highlightAppointmentId || e.appointment === highlightAppointmentId)}
							/>
						))}
					</ol>
				</section>
			))}
		</div>
	)
}

export function TimelinePage({
	patientId: patientIdProp,
	embedded = false,
	highlightAppointmentId,
}: { patientId?: string; embedded?: boolean; highlightAppointmentId?: string | null } = {}) {
	const { patientId: paramId = '' } = useParams()
	const patientId = patientIdProp || paramId
	const [filter, setFilter] = useState<Filter>('all')
	const [query, setQuery] = useState('')
	const [year, setYear] = useState('all')
	const { data: patient } = useFrappeGetDoc<{ name: string; patient_name?: string; dob?: string; sex?: string }>('Patient', patientId)
	const { data, error, isLoading } = useFrappeGetCall<{ message: TimelineEntry[] }>('nobatgy.api.timeline.get_patient_timeline', { patient: patientId }, `timeline-${patientId}`)
	const entries = unwrapMessage<TimelineEntry[]>(data) || []
	const q = query.trim().toLowerCase()

	const years = useMemo(() => [...new Set(entries.map((e) => (e.date || '').slice(0, 4)).filter(Boolean))].sort().reverse(), [entries])
	const counts = useMemo(() => {
		const c: Record<Filter, number> = { all: entries.length, visit: 0, note: 0, prescription: 0, investigation: 0 }
		entries.forEach((e) => (c[kindOf(e)] += 1))
		return c
	}, [entries])
	const filtered = useMemo(
		() =>
			entries.filter(
				(e) => (filter === 'all' || kindOf(e) === filter) && (year === 'all' || (e.date || '').startsWith(year)) && (!q || haystack(e).includes(q))
			),
		[entries, filter, year, q]
	)
	const diagnoses = useMemo(
		() => [...new Set(entries.filter((e) => kindOf(e) === 'note' && e.details?.diagnosis).map((e) => e.details!.diagnosis!.trim()))].slice(0, 8),
		[entries]
	)
	const lastVisit = entries.find((e) => kindOf(e) === 'visit' && e.status === 'Done')

	return (
		<div className="space-y-5">
			{!embedded ? (
				<Link to={`/patients/${encodeURIComponent(patientId)}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-deep hover:underline">
					<IconArrowLeft size={15} />
					{t('Back to profile')}
				</Link>
			) : null}

			<header className={`flex flex-wrap items-end justify-between gap-4 ${embedded ? 'hidden' : ''}`}>
				<div>
					<p className="nb-label">{t('Patient timeline')}</p>
					<h1 className="mt-1 text-3xl font-bold tracking-tight text-brand">{patient?.patient_name || patientId}</h1>
					<p className="mt-1 text-sm text-ink/55">
						{t('{n} records', { n: num(entries.length) })}
						{lastVisit?.date ? ` · ${t('Last visit {date}', { date: `${fmtWeekday(lastVisit.date)} ${fmtDate(lastVisit.date)}` })}` : ''}
					</p>
				</div>
			</header>

			{diagnoses.length ? (
				<div className="nb-panel flex flex-wrap items-center gap-2 px-4 py-3">
					<span className="flex items-center gap-1.5 text-xs font-semibold text-ink/55">
						<IconClipboard size={14} />
						{t('Diagnoses on record')}:
					</span>
					{diagnoses.map((dx) => (
						<button key={dx} type="button" className="nb-chip bg-warning-surface text-warning-text hover:brightness-95" onClick={() => setQuery(dx)}>
							{dx}
						</button>
					))}
				</div>
			) : null}

			<div className="nb-panel space-y-3 px-4 py-3">
				<div className="flex flex-wrap items-center gap-3">
					<div className="relative min-w-[14rem] flex-1">
						<IconSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/40" />
						<input
							className="nb-input ps-9"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							placeholder={t('Search diagnosis, complaint, medicine, doctor…')}
						/>
					</div>
					<select className="nb-select w-36" value={year} onChange={(e) => setYear(e.target.value)} aria-label={t('Year')}>
						<option value="all">{t('All years')}</option>
						{years.map((y) => (
							<option key={y} value={y}>
								{y}
							</option>
						))}
					</select>
					{query || filter !== 'all' || year !== 'all' ? (
						<button
							type="button"
							className="text-xs font-semibold text-accent hover:underline"
							onClick={() => {
								setQuery('')
								setFilter('all')
								setYear('all')
							}}
						>
							{t('Clear filters')}
						</button>
					) : null}
				</div>
				<div className="flex flex-wrap gap-1.5">
					{(['all', 'visit', 'note', 'prescription', 'investigation'] as Filter[]).map((f) => {
						const on = filter === f
						const meta = f === 'all' ? null : KIND[f]
						return (
							<button
								key={f}
								type="button"
								onClick={() => setFilter(f)}
								className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
									on ? 'border-brand bg-brand text-white' : 'border-surface-line bg-paper text-ink/70 hover:border-brand/40'
								}`}
							>
								{meta ? <span className={`h-2 w-2 rounded-full ${meta.dot}`} /> : null}
								{f === 'all' ? t('All') : t(meta!.label)}
								<span className={`tabular rounded-full px-1.5 ${on ? 'bg-white/20' : 'bg-surface-muted'}`}>{counts[f]}</span>
							</button>
						)
					})}
				</div>
			</div>

			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !entries.length ? <EmptyState title={t('No timeline entries yet')} /> : null}
			{entries.length && !filtered.length ? <EmptyState title={t('Nothing matches your search')} body={t('Try another word or clear the filters.')} /> : null}
			{filtered.length ? <TimelineList entries={filtered} query={q} highlightAppointmentId={highlightAppointmentId} /> : null}
		</div>
	)
}
