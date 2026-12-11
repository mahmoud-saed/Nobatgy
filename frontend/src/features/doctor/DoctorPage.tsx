import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconArrowLeft, IconArrowRight, IconCheck, IconClipboard, IconPencil, IconUser } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { egp, todayISO } from '@/lib/format'
import type { DoctorBoard, DoctorQueueRow, VisitCompletionStatus } from '@/lib/types'

import { t } from '@/lib/i18n'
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

function paymentLabel(row: DoctorQueueRow): { text: string; tone: 'brand' | 'accent' | 'muted' } {
	const amount = egp(row.amount_due ?? row.consultation_price)
	const status = String(row.payment_status || 'Unpaid')
	if (status === 'Paid') return { text: `${amount} · Paid`, tone: 'muted' }
	if (status === 'Partial') return { text: `${amount} · Partial`, tone: 'accent' }
	return { text: `${amount} · Unpaid`, tone: 'accent' }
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
	if (s === 'Approved') return <SoftBadge tone="muted">{t(s)}</SoftBadge>
	return <SoftBadge tone="accent">{t(s)}</SoftBadge>
}

function SummaryGlance({
	summary,
	onFocusWaiting,
}: {
	summary: NonNullable<DoctorBoard['summary']>
	onFocusWaiting?: () => void
}) {
	const tiles = [
		{ label: t("Scheduled"), count: summary.scheduled, countClass: 'text-brand', action: undefined as (() => void) | undefined },
		{ label: t("Waiting"), count: summary.waiting, countClass: 'text-accent', action: onFocusWaiting },
		{ label: t("Inside"), count: summary.inside, countClass: 'text-brand-deep', action: undefined },
		{ label: t("Done"), count: summary.done, countClass: 'text-success', action: undefined },
		{ label: t("Remaining"), count: summary.remaining, countClass: 'text-ink/80', action: undefined },
	]
	return (
		<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
			{tiles.map((tile) => {
				const Tag = tile.action ? 'button' : 'div'
				return (
					<Tag
						key={tile.label}
						type={tile.action ? 'button' : undefined}
						onClick={tile.action}
						className={`nb-stat ${tile.action ? 'hover:border-brand/25' : ''}`}
					>
						<p className={`tabular text-lg font-bold ${tile.countClass}`}>{tile.count}</p>
						<p className="text-xs text-ink/55">{tile.label}</p>
					</Tag>
				)
			})}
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
	const nextWaiting = data?.waiting?.[0]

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
			title: t("Send back to waiting"),
			message: (
				<p>
					{t("Send")} <span className="font-semibold text-brand-deep">{name}</span> {t("back to the waiting queue?")}
				</p>
			),
			confirmLabel: t("Send back"),
			cancelLabel: t("Keep inside"),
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
				title: t("Finish visit"),
				message: draftBits.length ? (
					<div className="space-y-2">
						<p>
							{t("Still open for")} <span className="font-semibold text-brand-deep">{name}</span>: {draftBits.join(' and ')}.
						</p>
						<p>{t("Finish the visit anyway? Drafts will stay as drafts.")}</p>
					</div>
				) : (
					<p>
						{t("Mark the visit for")} <span className="font-semibold text-brand-deep">{name}</span> {t("as done?")}
					</p>
				),
				confirmLabel: t("Finish visit"),
				cancelLabel: t("Not yet"),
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

	function scrollToWaiting() {
		document.getElementById('doctor-waiting')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}

	return (
		<div>
			{confirmDialog}
			<PageHeader
				eyebrow={t("Today")}
				title={t("Consulting")}
				subtitle={t("Current patient, waiting queue, and recent notes")}
				actions={
					<>
						{canCallNext ? (
							<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void onCallNext()}>
								{t("Call next")}
								{nextWaiting?.patient_name ? (
									<span className="hidden sm:inline"> · {nextWaiting.patient_name}</span>
								) : null}
							</button>
						) : null}
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							{t("Refresh")}
						</button>
					</>
				}
			/>

			{!queueControl ? (
				<div className="mb-4 nb-alert-info">
					{t("Reception controls the queue. Enable “Doctor Can Call Next Patient” in Clinic Settings to call, finish, or send back from here.")}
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
					{data.summary ? <SummaryGlance summary={data.summary} onFocusWaiting={scrollToWaiting} /> : null}

					<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
						<div className="flex min-w-0 flex-col gap-4">
							<section className="nb-panel p-5 sm:p-6">
								<p className="nb-label">{t("Current patient")}</p>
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
												return demo ? <SoftBadge tone="muted">{demo}</SoftBadge> : null
											})()}
										</div>

										<div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-ink/60">
											<span>{data.current.patient_mobile || '—'}</span>
											<span className="text-ink/30" aria-hidden>
												·
											</span>
											<span>{t(data.current.consultation_type_name || data.current.consultation_type || 'Visit')}</span>
											<span className="text-ink/30" aria-hidden>
												·
											</span>
											{(() => {
												const pay = paymentLabel(data.current!)
												return <SoftBadge tone={pay.tone}>{pay.text}</SoftBadge>
											})()}
										</div>

										<div className="mt-5 flex flex-wrap gap-2">
											<Link className="nb-btn-primary" to={`/doctor/consult/${data.current.name}`}>
												<IconPencil size={16} />
												{t("Open consultation")}
											</Link>
											{queueControl ? (
												<>
													<button
														type="button"
														className="nb-btn-accent"
														disabled={busy}
														onClick={() => void onFinish(data.current!.name, data.current!.patient_name)}
													>
														<IconCheck size={16} />
														{t("Finish visit")}
													</button>
													<button
														type="button"
														className="nb-btn-ghost"
														disabled={busy}
														onClick={() => void onSendBack(data.current!.name, data.current!.patient_name)}
													>
														<IconArrowLeft size={16} />
														{t("Send back")}
													</button>
												</>
											) : null}
											<Link className="nb-btn-ghost" to={`/patients/${data.current.patient}`}>
												<IconUser size={16} />
												{t("Patient profile")}
											</Link>
										</div>
									</>
								) : (
									<>
										<p className="mt-3 text-ink/55">{t("No one inside. Call the next waiting patient when ready.")}</p>
										{queueControl && canCallNext ? (
											<div className="mt-4">
												<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void onCallNext()}>
													{t("Call next")}
													{nextWaiting?.patient_name ? ` · ${nextWaiting.patient_name}` : ''}
												</button>
											</div>
										) : null}
									</>
								)}
							</section>

							<section id="doctor-waiting" className="nb-panel p-4 sm:p-5 scroll-mt-4">
								<div className="mb-3 flex items-center justify-between gap-2">
									<h3 className="text-base font-bold text-brand">{t("Waiting queue")}</h3>
									<span className="tabular flex h-6 min-w-6 items-center justify-center rounded-md bg-warning-surface px-1.5 text-xs font-bold text-warning-text">
										{(data.waiting || []).length}
									</span>
								</div>
								{(data.waiting || []).length === 0 ? (
									<EmptyState title={t("Queue is empty")} body={t("New check-ins will appear here.")} />
								) : null}
								<div className="space-y-2">
									{(data.waiting || []).map((row, index) => (
										<WaitingRow
											key={row.name}
											row={row}
											busy={busy}
											isNext={index === 0}
											canCall={queueControl && (data.allow_multiple_inside || !data.current)}
											onCall={() => void onCallPatient(row.name)}
										/>
									))}
								</div>
							</section>

							<section className="nb-panel p-4 sm:p-5">
								<div className="mb-3 flex items-start justify-between gap-2">
									<div>
										<div className="flex items-center gap-2">
											<h3 className="text-base font-bold text-brand">{t("Completed today")}</h3>
											<span className="tabular flex h-6 min-w-6 items-center justify-center rounded-md bg-success-surface px-1.5 text-xs font-bold text-success-text">
												{(data.completed || []).length}
											</span>
										</div>
										<p className="mt-0.5 text-xs text-ink/50">{t("Finished encounters")}</p>
									</div>
								</div>
								{(data.completed || []).length === 0 ? (
									<EmptyState title={t("No finished visits yet")} />
								) : (
									<ul className="divide-y divide-surface-line">
										{(data.completed || []).map((row) => (
											<li key={row.name} className="flex items-center gap-3 py-3">
												<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success-surface text-success-text">
													<IconCheck size={16} />
												</span>
												<div className="min-w-0 flex-1">
													<p className="truncate font-semibold text-brand-deep">{row.patient_name}</p>
													<p className="mt-0.5 text-xs text-ink/50">
														<span className="tabular">{t("Token #")}{row.queue_number || '—'}</span>
														{' · '}
														{t("Finished")} {formatTime(row.completed_time || row.appointment_time)}
														{row.consultation_type ? ` · ${row.consultation_type_name || row.consultation_type}` : ''}
													</p>
												</div>
												<Link className="nb-btn-ghost !px-3 !py-1.5 text-xs" to={`/doctor/consult/${row.name}`}>
													{t("View")}
												</Link>
											</li>
										))}
									</ul>
								)}
							</section>
						</div>

						<div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
							<section className="nb-panel flex min-h-[280px] flex-col p-4 sm:p-5">
								<div className="mb-1 flex items-start justify-between gap-2">
									<div>
										<h3 className="text-base font-bold text-brand">{t("Recent notes")}</h3>
										<p className="mt-0.5 text-xs text-ink/50">{t("Patient encounter documentation")}</p>
									</div>
									<span className="tabular flex h-6 min-w-6 items-center justify-center rounded-md bg-brand/10 px-1.5 text-xs font-bold text-brand">
										{(data.recent_notes || []).length}
									</span>
								</div>

								{(data.recent_notes || []).length === 0 ? (
									<p className="mt-4 text-sm text-ink/45">{t("None yet")}</p>
								) : (
									<ul className="mt-3 flex-1 divide-y divide-surface-line overflow-y-auto">
										{(data.recent_notes || []).map((n) => (
											<li key={n.name}>
												<Link
													className="flex items-center gap-3 py-3 transition duration-300 ease-out hover:bg-surface-muted/60"
													to={`/clinical/notes/${n.name}`}
												>
													<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
														<IconClipboard size={16} />
													</span>
													<span className="min-w-0 flex-1">
														<p className="truncate font-semibold text-brand-deep">{n.patient_name || n.name}</p>
														<p className="mt-0.5 text-xs text-ink/50">{noteDateLabel(n.consultation_date)}</p>
													</span>
													<NoteStatusPill status={n.note_status} />
												</Link>
											</li>
										))}
									</ul>
								)}

								{data.current?.patient ? (
									<Link className="nb-btn-ghost mt-auto w-full" to={`/patients/${data.current.patient}/timeline`}>
										{t("View all medical records")}
										<IconArrowRight size={16} />
									</Link>
								) : null}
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
	isNext,
	onCall,
}: {
	row: DoctorQueueRow
	busy: boolean
	canCall: boolean
	isNext?: boolean
	onCall: () => void
}) {
	return (
		<div
			className={`flex items-center gap-3 rounded-lg border bg-surface px-3 py-2.5 ${
				isNext ? 'border-accent/40 ring-1 ring-accent/15' : 'border-surface-line'
			}`}
		>
			<div className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning-surface text-sm font-bold text-warning-text">
				{row.queue_number || '—'}
			</div>
			<div className="min-w-0 flex-1">
				<p className="truncate font-semibold text-brand-deep">
					{row.patient_name}
					{isNext ? <span className="ms-2 text-xs font-medium text-accent">{t("Next")}</span> : null}
				</p>
				<p className="text-xs text-ink/55">
					{formatTime(row.appointment_time)}
					{row.consultation_type ? ` · ${row.consultation_type_name || row.consultation_type}` : ''}
				</p>
				{row.chief_complaint ? (
					<p className="mt-1 line-clamp-1 text-xs text-accent" title={row.chief_complaint}>
						{row.chief_complaint}
					</p>
				) : null}
			</div>
			<div className="flex shrink-0 flex-wrap gap-1.5">
				{canCall ? (
					<button type="button" className="nb-btn-accent !px-2.5 !py-1.5 text-xs" disabled={busy} onClick={onCall}>
						{t("Call")}
					</button>
				) : null}
				<Link className="nb-btn-ghost !px-2.5 !py-1.5 text-xs" to={`/doctor/consult/${row.name}`}>
					{t("Open")}
				</Link>
			</div>
		</div>
	)
}
