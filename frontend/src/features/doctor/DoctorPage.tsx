import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { egp } from '@/lib/format'
import type { DoctorBoard, DoctorQueueRow, VisitCompletionStatus } from '@/lib/types'

function formatTime(value?: string) {
	if (!value) return '—'
	const m = String(value).match(/^(\d{1,2}):(\d{2})/)
	if (!m) return String(value).slice(0, 16)
	let h = Number(m[1])
	const min = m[2]
	const ampm = h >= 12 ? 'PM' : 'AM'
	h = h % 12 || 12
	return `${h}:${min} ${ampm}`
}

function SummaryGlance({ summary }: { summary: NonNullable<DoctorBoard['summary']> }) {
	const tiles = [
		{ label: 'Scheduled', count: summary.scheduled, className: 'bg-brand/10 text-brand' },
		{ label: 'Waiting', count: summary.waiting, className: 'bg-accent/10 text-accent' },
		{ label: 'Inside', count: summary.inside, className: 'bg-brand-deep/10 text-brand-deep' },
		{ label: 'Done', count: summary.done, className: 'bg-queue-done/10 text-queue-done' },
		{ label: 'Remaining', count: summary.remaining, className: 'bg-surface-muted text-ink/80' },
	]
	return (
		<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
			{tiles.map((tile) => (
				<div key={tile.label} className={`rounded-xl px-3 py-2.5 ${tile.className}`}>
					<p className="text-lg font-bold">{tile.count}</p>
					<p className="text-[11px] opacity-75">{tile.label}</p>
				</div>
			))}
		</div>
	)
}

export function DoctorPage() {
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	const { data: rawBoard, isLoading, error: loadError, mutate } = useFrappeGetCall<DoctorBoard | { message: DoctorBoard }>(
		'nobatgy.api.queue.get_doctor_board',
		undefined,
		'doctor-board',
		{ revalidateOnFocus: true }
	)
	const data = unwrapMessage<DoctorBoard>(rawBoard)

	const { call: callNext } = useFrappePostCall('nobatgy.api.queue.doctor_call_next')
	const { call: callPatient } = useFrappePostCall('nobatgy.api.queue.doctor_call_patient')
	const { call: finishCurrent } = useFrappePostCall('nobatgy.api.queue.doctor_finish_current')
	const { call: sendBack } = useFrappePostCall('nobatgy.api.queue.doctor_send_back_to_waiting')
	const { call: getCompletion } = useFrappePostCall('nobatgy.api.clinical.get_visit_completion_status')

	useFrappeEventListener('nobatgy_queue_update', () => {
		void mutate()
	})

	const queueControl = !!data?.doctor_can_call_next
	const canCallNext =
		queueControl && (data.waiting?.length || 0) > 0 && (data.allow_multiple_inside || !data.current)

	async function run(fn: () => Promise<unknown>) {
		setError(null)
		setBusy(true)
		try {
			await fn()
			await mutate()
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function onCallNext() {
		await run(() => callNext({}))
	}

	async function onCallPatient(appointment: string) {
		await run(() => callPatient({ appointment }))
	}

	async function onSendBack(appointment: string, patientName?: string) {
		const ok = window.confirm(`Send ${patientName || 'this patient'} back to waiting?`)
		if (!ok) return
		await run(() => sendBack({ appointment }))
	}

	async function onFinish(appointment: string, patientName?: string) {
		setError(null)
		setBusy(true)
		try {
			const status = unwrapMessage<VisitCompletionStatus>(await getCompletion({ appointment }))
			let message = `Finish visit for ${patientName || 'this patient'}?`
			if (status?.has_drafts) {
				const parts: string[] = []
				if (status.draft_notes?.length) parts.push(`${status.draft_notes.length} draft note(s)`)
				if (status.draft_prescriptions?.length) parts.push(`${status.draft_prescriptions.length} draft prescription(s)`)
				message = `Still open: ${parts.join(' and ')}. Finish visit for ${patientName || 'this patient'} anyway?`
			}
			if (!window.confirm(message)) return
			await finishCurrent({ appointment })
			await mutate()
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<div>
			<PageHeader
				eyebrow="Consulting room"
				title="Doctor board"
				subtitle="Call patients in, finish visits, and open the consultation workspace."
				actions={
					<>
						{canCallNext ? (
							<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void onCallNext()}>
								Call next
							</button>
						) : null}
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							Refresh
						</button>
					</>
				}
			/>

			{!queueControl ? (
				<div className="mb-4 rounded-panel border border-surface-line bg-paper px-4 py-3 text-sm text-ink/70">
					Reception controls the queue. Enable “Doctor Can Call Next Patient” in Clinic Settings to call, finish, or send back from here.
				</div>
			) : null}

			{error ? (
				<div className="mb-3">
					<ErrorBlock message={error} />
				</div>
			) : null}
			{loadError ? <ErrorBlock message={errMessage(loadError)} /> : null}
			{isLoading ? <LoadingBlock /> : null}

			{!isLoading && data ? (
				<div className="space-y-4">
					{data.summary ? <SummaryGlance summary={data.summary} /> : null}

					{/* Current patient */}
					<section className="nb-panel p-5">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<p className="nb-label">Current patient</p>
								{data.current ? (
									<>
										<h2 className="mt-1 text-3xl font-bold text-brand">{data.current.patient_name}</h2>
										<p className="mt-1 text-sm text-ink/60">{data.current.patient_mobile || '—'}</p>
										<p className="mt-2 text-sm text-ink/70">
											{data.current.consultation_type || '—'} · {egp(data.current.consultation_price)} · #
											{data.current.queue_number || '—'}
										</p>
									</>
								) : (
									<p className="mt-3 text-ink/55">No one Inside — call the next waiting patient when ready.</p>
								)}
							</div>
							{data.current ? <SoftBadge tone="accent">Inside</SoftBadge> : null}
						</div>

						{data.current ? (
							<div className="mt-4 flex flex-wrap gap-2">
								<Link className="nb-btn-primary" to={`/doctor/consult/${data.current.name}`}>
									Open consultation
								</Link>
								{queueControl ? (
									<>
										<button
											type="button"
											className="nb-btn-accent"
											disabled={busy}
											onClick={() => void onFinish(data.current!.name, data.current!.patient_name)}
										>
											Finish visit
										</button>
										<button
											type="button"
											className="nb-btn-ghost"
											disabled={busy}
											onClick={() => void onSendBack(data.current!.name, data.current!.patient_name)}
										>
											Send back
										</button>
									</>
								) : null}
								<Link className="nb-btn-ghost" to={`/patients/${data.current.patient}`}>
									Patient
								</Link>
							</div>
						) : queueControl && canCallNext ? (
							<div className="mt-4">
								<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void onCallNext()}>
									Call next
								</button>
							</div>
						) : null}
					</section>

					<div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
						{/* Waiting */}
						<section className="nb-panel p-4">
							<div className="mb-3 flex items-center justify-between gap-2">
								<h3 className="font-semibold text-brand">Waiting</h3>
								<SoftBadge>{data.waiting?.length || 0}</SoftBadge>
							</div>
							{(data.waiting || []).length === 0 ? <EmptyState title="Queue is empty" /> : null}
							<div className="space-y-2">
								{(data.waiting || []).map((row) => (
									<WaitingRow
										key={row.name}
										row={row}
										busy={busy}
										canCall={queueControl && (data.allow_multiple_inside || !data.current)}
										onCall={() => void onCallPatient(row.name)}
									/>
								))}
							</div>
						</section>

						{/* Recent notes — always visible */}
						<section className="nb-panel p-4">
							<h3 className="mb-3 font-semibold text-brand">Recent notes</h3>
							{(data.recent_notes || []).length === 0 ? <p className="text-sm text-ink/45">None yet</p> : null}
							<ul className="space-y-1.5">
								{(data.recent_notes || []).map((n) => (
									<li key={n.name}>
										<Link
											className="block rounded-lg px-2 py-1.5 hover:bg-surface-muted"
											to={`/clinical/notes/${n.name}`}
										>
											<p className="font-medium text-brand-deep">{n.patient_name || n.name}</p>
											<p className="text-xs text-ink/55">
												{n.consultation_date || '—'} · {n.note_status}
											</p>
										</Link>
									</li>
								))}
							</ul>
						</section>
					</div>

					{/* Completed today */}
					<section className="nb-panel p-4">
						<div className="mb-3 flex items-center justify-between gap-2">
							<h3 className="font-semibold text-brand">Completed today</h3>
							<SoftBadge tone="muted">{data.completed?.length || 0}</SoftBadge>
						</div>
						{(data.completed || []).length === 0 ? (
							<p className="text-sm text-ink/45">No finished visits yet.</p>
						) : (
							<div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
								{(data.completed || []).map((row) => (
									<Link
										key={row.name}
										to={`/doctor/consult/${row.name}`}
										className="min-w-[160px] shrink-0 rounded-xl border border-surface-line bg-surface px-3 py-2.5 hover:border-brand/30"
									>
										<p className="truncate font-semibold text-brand-deep">{row.patient_name}</p>
										<p className="mt-0.5 text-xs text-ink/55">
											#{row.queue_number || '—'} · {formatTime(row.completed_time || row.appointment_time)}
										</p>
									</Link>
								))}
							</div>
						)}
					</section>
				</div>
			) : null}
		</div>
	)
}

function WaitingRow({
	row,
	busy,
	canCall,
	onCall,
}: {
	row: DoctorQueueRow
	busy: boolean
	canCall: boolean
	onCall: () => void
}) {
	return (
		<div className="flex items-center gap-3 rounded-xl border border-surface-line bg-surface px-3 py-2.5">
			<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent">
				{row.queue_number || '—'}
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate font-semibold text-brand-deep">{row.patient_name}</p>
				<p className="text-xs text-ink/55">
					{formatTime(row.appointment_time)}
					{row.consultation_type ? ` · ${row.consultation_type}` : ''}
				</p>
			</div>
			<div className="flex shrink-0 flex-wrap gap-1.5">
				{canCall ? (
					<button type="button" className="nb-btn-accent !px-2.5 !py-1.5 text-xs" disabled={busy} onClick={onCall}>
						Call
					</button>
				) : null}
				<Link className="nb-btn-ghost !px-2.5 !py-1.5 text-xs" to={`/doctor/consult/${row.name}`}>
					Open
				</Link>
			</div>
		</div>
	)
}
