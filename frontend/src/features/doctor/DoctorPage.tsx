import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconArrowLeft, IconArrowRight, IconCheck, IconClipboard, IconPencil, IconUser } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { egp, todayISO } from '@/lib/format'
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

function ageFromDob(dob?: string | null): string | null {
	if (!dob) return null
	const d = new Date(dob)
	if (Number.isNaN(d.getTime())) return null
	const today = new Date()
	let age = today.getFullYear() - d.getFullYear()
	const m = today.getMonth() - d.getMonth()
	if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age -= 1
	return age >= 0 ? `${age}y` : null
}

function paymentLabel(row: DoctorQueueRow): { text: string; className: string } {
	const amount = egp(row.amount_due ?? row.consultation_price)
	const status = String(row.payment_status || 'Unpaid')
	if (status === 'Paid') {
		return { text: `${amount} (Paid)`, className: 'bg-queue-done/15 text-queue-done' }
	}
	if (status === 'Partial') {
		return { text: `${amount} (Partial)`, className: 'bg-accent/15 text-accent' }
	}
	return { text: `${amount} (Unpaid)`, className: 'bg-accent/15 text-accent' }
}

function noteDateLabel(value?: string): string {
	if (!value) return '—'
	const day = String(value).slice(0, 10)
	const today = todayISO()
	if (day === today) return `${day} · Today`
	return day
}

function NoteStatusPill({ status }: { status?: string }) {
	const s = String(status || 'Draft')
	const cls =
		s === 'Approved'
			? 'border-queue-done/35 bg-queue-done/10 text-queue-done'
			: 'border-amber-300/80 bg-amber-50 text-amber-700'
	return (
		<span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>
			{s}
		</span>
	)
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
	const { confirm, dialog: confirmDialog } = useConfirmDialog()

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
		const name = patientName || 'this patient'
		const ok = await confirm({
			title: 'Send back to waiting',
			message: (
				<p>
					Send <span className="font-semibold text-brand-deep">{name}</span> back to the waiting queue?
				</p>
			),
			confirmLabel: 'Send back',
			cancelLabel: 'Keep inside',
			tone: 'brand',
		})
		if (!ok) return
		await run(() => sendBack({ appointment }))
	}

	async function onFinish(appointment: string, patientName?: string) {
		const name = patientName || 'this patient'
		setError(null)
		setBusy(true)
		try {
			const status = unwrapMessage<VisitCompletionStatus>(await getCompletion({ appointment }))
			setBusy(false)
			const draftBits: string[] = []
			if (status?.draft_notes?.length) draftBits.push(`${status.draft_notes.length} draft note(s)`)
			if (status?.draft_prescriptions?.length) draftBits.push(`${status.draft_prescriptions.length} draft prescription(s)`)
			const ok = await confirm({
				title: 'Finish visit',
				message: draftBits.length ? (
					<div className="space-y-2">
						<p>
							Still open for <span className="font-semibold text-brand-deep">{name}</span>: {draftBits.join(' and ')}.
						</p>
						<p>Finish the visit anyway? Drafts will stay as drafts.</p>
					</div>
				) : (
					<p>
						Mark the visit for <span className="font-semibold text-brand-deep">{name}</span> as done?
					</p>
				),
				confirmLabel: 'Finish visit',
				cancelLabel: 'Not yet',
				tone: 'accent',
			})
			if (!ok) return
			setBusy(true)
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
			{confirmDialog}
			<PageHeader
				eyebrow="Today"
				title="Dashboard"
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

					{/* Left: Current + Waiting + Completed · Right: Notes + Up next */}
					<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
						<div className="flex min-w-0 flex-col gap-4">
							{/* Current patient */}
							<section className="nb-panel p-5 sm:p-6">
								<p className="nb-label">Current patient</p>
								{data.current ? (
									<>
										<div className="mt-2 flex flex-wrap items-center gap-2.5">
											<h2 className="text-2xl font-bold tracking-tight text-brand sm:text-3xl">
												{data.current.patient_name}
											</h2>
											{(() => {
												const age = ageFromDob(data.current!.patient_dob)
												const sex = data.current!.patient_sex
												const demo = [age, sex].filter(Boolean).join(' · ')
												return demo ? (
													<span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink/70">
														{demo}
													</span>
												) : null
											})()}
										</div>

										<div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-ink/60">
											<span>{data.current.patient_mobile || '—'}</span>
											<span className="text-ink/30" aria-hidden>
												·
											</span>
											<span>{data.current.consultation_type || 'Visit'}</span>
											<span className="text-ink/30" aria-hidden>
												·
											</span>
											{(() => {
												const pay = paymentLabel(data.current!)
												return (
													<span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${pay.className}`}>
														{pay.text}
													</span>
												)
											})()}
										</div>

										<div className="mt-5 flex flex-wrap gap-2">
											<Link className="nb-btn-primary !rounded-full" to={`/doctor/consult/${data.current.name}`}>
												<IconPencil size={16} />
												Open Consultation
											</Link>
											{queueControl ? (
												<>
													<button
														type="button"
														className="nb-btn-accent !rounded-full"
														disabled={busy}
														onClick={() => void onFinish(data.current!.name, data.current!.patient_name)}
													>
														<IconCheck size={16} />
														Finish Visit
													</button>
													<button
														type="button"
														className="nb-btn-ghost !rounded-full"
														disabled={busy}
														onClick={() => void onSendBack(data.current!.name, data.current!.patient_name)}
													>
														<IconArrowLeft size={16} />
														Send Back
													</button>
												</>
											) : null}
											<Link className="nb-btn-ghost !rounded-full" to={`/patients/${data.current.patient}`}>
												<IconUser size={16} />
												Patient Profile
											</Link>
										</div>
									</>
								) : (
									<>
										<p className="mt-3 text-ink/55">No one Inside — call the next waiting patient when ready.</p>
										{queueControl && canCallNext ? (
											<div className="mt-4">
												<button
													type="button"
													className="nb-btn-accent !rounded-full"
													disabled={busy}
													onClick={() => void onCallNext()}
												>
													Call next
												</button>
											</div>
										) : null}
									</>
								)}
							</section>

							{/* Waiting queue */}
							<section className="nb-panel p-4 sm:p-5">
								<div className="mb-3 flex items-center justify-between gap-2">
									<h3 className="text-base font-bold text-brand">Waiting Queue</h3>
									<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent/15 px-1.5 text-xs font-bold text-accent">
										{(data.waiting || []).length}
									</span>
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

							{/* Completed today */}
							<section className="nb-panel p-4 sm:p-5">
								<div className="mb-3 flex items-start justify-between gap-2">
									<div>
										<div className="flex items-center gap-2">
											<h3 className="text-base font-bold text-brand">Completed Today</h3>
											<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-queue-done/15 px-1.5 text-xs font-bold text-queue-done">
												{(data.completed || []).length}
											</span>
										</div>
										<p className="mt-0.5 text-xs text-ink/50">Finished encounters</p>
									</div>
								</div>
								{(data.completed || []).length === 0 ? (
									<p className="text-sm text-ink/45">No finished visits yet.</p>
								) : (
									<ul className="divide-y divide-surface-line">
										{(data.completed || []).map((row) => (
											<li key={row.name} className="flex items-center gap-3 py-3">
												<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-queue-done/15 text-queue-done">
													<IconCheck size={16} />
												</span>
												<div className="min-w-0 flex-1">
													<p className="truncate font-bold text-brand-deep">{row.patient_name}</p>
													<p className="mt-0.5 text-xs text-ink/50">
														Token #{row.queue_number || '—'}
														{' · '}
														Finished {formatTime(row.completed_time || row.appointment_time)}
														{row.consultation_type ? ` · ${row.consultation_type}` : ''}
													</p>
												</div>
												<Link
													className="nb-btn-ghost !rounded-full !px-3 !py-1.5 text-xs"
													to={`/doctor/consult/${row.name}`}
												>
													View
												</Link>
											</li>
										))}
									</ul>
								)}
							</section>
						</div>

						{/* Right column */}
						<div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
							{/* Recent notes */}
							<section className="nb-panel flex min-h-[280px] flex-col p-4 sm:p-5">
								<div className="mb-1 flex items-start justify-between gap-2">
									<div>
										<h3 className="text-base font-bold text-brand">Recent Notes</h3>
										<p className="mt-0.5 text-xs text-ink/50">Patient encounter documentation</p>
									</div>
									<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-brand/10 px-1.5 text-xs font-bold text-brand">
										{(data.recent_notes || []).length}
									</span>
								</div>

								{(data.recent_notes || []).length === 0 ? (
									<p className="mt-4 text-sm text-ink/45">None yet</p>
								) : (
									<ul className="mt-3 flex-1 divide-y divide-surface-line overflow-y-auto">
										{(data.recent_notes || []).map((n) => (
											<li key={n.name}>
												<Link
													className="flex items-center gap-3 py-3 transition hover:bg-surface-muted/60"
													to={`/clinical/notes/${n.name}`}
												>
													<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
														<IconClipboard size={16} />
													</span>
													<span className="min-w-0 flex-1">
														<p className="truncate font-bold text-brand-deep">{n.patient_name || n.name}</p>
														<p className="mt-0.5 text-xs text-ink/50">{noteDateLabel(n.consultation_date)}</p>
													</span>
													<NoteStatusPill status={n.note_status} />
												</Link>
											</li>
										))}
									</ul>
								)}

								{data.current?.patient ? (
									<Link
										className="nb-btn-ghost mt-auto w-full !rounded-full"
										to={`/patients/${data.current.patient}/timeline`}
									>
										View all medical records
										<IconArrowRight size={16} />
									</Link>
								) : null}
							</section>

							{/* Up next — actionable queue focus (replaces unused clinical shortcuts) */}
							<section className="rounded-panel bg-brand p-4 text-white shadow-soft sm:p-5">
								<div className="mb-3">
									<h3 className="text-base font-bold">Up next</h3>
									<p className="mt-0.5 text-xs text-white/65">Keep the waiting queue moving</p>
								</div>

								{(data.waiting || []).length > 0 ? (
									<div className="space-y-3">
										<div className="rounded-xl bg-white/10 px-3 py-3">
											<p className="text-xs text-white/60">Next in line</p>
											<p className="mt-1 text-lg font-bold">{data.waiting[0].patient_name}</p>
											<p className="mt-0.5 text-xs text-white/70">
												#{data.waiting[0].queue_number || '—'}
												{' · '}
												{formatTime(data.waiting[0].appointment_time)}
												{data.waiting[0].consultation_type ? ` · ${data.waiting[0].consultation_type}` : ''}
											</p>
										</div>
										<div className="flex items-center justify-between gap-3">
											{queueControl && (data.allow_multiple_inside || !data.current) ? (
												<button
													type="button"
													className="inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-3.5 py-2 text-sm font-medium text-white hover:brightness-95 disabled:opacity-50"
													disabled={busy}
													onClick={() => void onCallPatient(data.waiting[0].name)}
												>
													Call this patient
												</button>
											) : (
												<p className="min-w-0 flex-1 text-xs text-white/70">
													{data.current
														? 'Finish or send back the current patient before calling the next.'
														: 'Queue control is off — ask reception to call the next patient.'}
												</p>
											)}
											<Link
												className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/15"
												to={`/doctor/consult/${data.waiting[0].name}`}
											>
												Open
											</Link>
										</div>
										{data.summary ? (
											<p className="text-xs text-white/55">
												{data.summary.remaining} remaining today · {data.summary.done} done
											</p>
										) : null}
									</div>
								) : data.current ? (
									<div className="space-y-3">
										<p className="text-sm text-white/80">
											Waiting is clear. Finish the visit for{' '}
											<span className="font-semibold text-white">{data.current.patient_name}</span> when ready.
										</p>
										<Link
											className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-medium text-brand hover:bg-white/95"
											to={`/doctor/consult/${data.current.name}`}
										>
											<IconPencil size={16} />
											Back to consultation
										</Link>
									</div>
								) : (
									<p className="text-sm text-white/75">You&apos;re caught up — no one waiting right now.</p>
								)}
							</section>
						</div>
					</div>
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
