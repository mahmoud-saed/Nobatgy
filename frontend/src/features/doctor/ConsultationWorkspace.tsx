import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { ClinicalNotePage, PrescriptionPage, TimelinePage } from '@/features/clinical'
import { InvestigationsPanel } from '@/features/doctor/InvestigationsPanel'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import type { ConsultationContext, VisitCompletionStatus } from '@/lib/types'

type TabId = 'overview' | 'note' | 'prescription' | 'investigations' | 'timeline'

const TABS: Array<{ id: TabId; label: string }> = [
	{ id: 'overview', label: 'Overview' },
	{ id: 'note', label: 'Note' },
	{ id: 'prescription', label: 'Prescription' },
	{ id: 'investigations', label: 'Investigations' },
	{ id: 'timeline', label: 'Timeline' },
]

function ageFromDob(dob?: string | null): string | null {
	if (!dob) return null
	const d = new Date(dob)
	if (Number.isNaN(d.getTime())) return null
	const today = new Date()
	let age = today.getFullYear() - d.getFullYear()
	const m = today.getMonth() - d.getMonth()
	if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age -= 1
	if (age < 0) return null
	return `${age}y`
}

function snippet(text?: string | null, max = 140): string | null {
	if (!text) return null
	const t = text.trim()
	if (!t) return null
	return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

export function ConsultationWorkspace() {
	const { appointmentId = '' } = useParams()
	const navigate = useNavigate()
	const [searchParams, setSearchParams] = useSearchParams()
	const tab = (searchParams.get('tab') as TabId) || 'overview'

	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const [noteId, setNoteId] = useState<string | null>(null)
	const [rxId, setRxId] = useState<string | null>(null)
	const [ensuring, setEnsuring] = useState<'note' | 'rx' | null>(null)
	const { confirm, dialog: confirmDialog } = useConfirmDialog()

	const { data: raw, isLoading, error: loadError, mutate } = useFrappeGetCall<
		ConsultationContext | { message: ConsultationContext }
	>(
		'nobatgy.api.clinical.get_consultation_context',
		appointmentId ? { appointment: appointmentId } : undefined,
		appointmentId ? `consult-ctx-${appointmentId}` : null,
		{ revalidateOnFocus: true }
	)
	const ctx = unwrapMessage<ConsultationContext>(raw)

	const { call: getOrCreateNote } = useFrappePostCall('nobatgy.api.clinical.get_or_create_note_for_appointment')
	const { call: getOrCreateRx } = useFrappePostCall('nobatgy.api.clinical.get_or_create_prescription_for_appointment')
	const { call: getCompletion } = useFrappePostCall('nobatgy.api.clinical.get_visit_completion_status')
	const { call: finishCurrent } = useFrappePostCall('nobatgy.api.queue.doctor_finish_current')
	const { call: sendBack } = useFrappePostCall('nobatgy.api.queue.doctor_send_back_to_waiting')

	useEffect(() => {
		if (!ctx) return
		setNoteId(ctx.clinical_note?.name || null)
		setRxId(ctx.prescriptions?.[0]?.name || null)
	}, [ctx])

	const setTab = useCallback(
		(next: TabId) => {
			const params = new URLSearchParams(searchParams)
			if (next === 'overview') params.delete('tab')
			else params.set('tab', next)
			setSearchParams(params, { replace: true })
		},
		[searchParams, setSearchParams]
	)

	useEffect(() => {
		if (!appointmentId || !ctx) return
		if (tab !== 'note' && tab !== 'prescription') return

		let cancelled = false
		async function ensure() {
			try {
				if (tab === 'note' && !noteId) {
					setEnsuring('note')
					const name = unwrapMessage<string>(await getOrCreateNote({ appointment: appointmentId }))
					if (!cancelled && name) {
						setNoteId(name)
						await mutate()
					}
				}
				if (tab === 'prescription' && !rxId) {
					setEnsuring('rx')
					const name = unwrapMessage<string>(await getOrCreateRx({ appointment: appointmentId }))
					if (!cancelled && name) {
						setRxId(name)
						await mutate()
					}
				}
			} catch (e) {
				if (!cancelled) setError(errMessage(e))
			} finally {
				if (!cancelled) setEnsuring(null)
			}
		}
		void ensure()
		return () => {
			cancelled = true
		}
	}, [tab, appointmentId, ctx, noteId, rxId, getOrCreateNote, getOrCreateRx, mutate])

	const patientName = ctx?.appointment?.patient_name || ctx?.patient?.patient_name || 'Consultation'
	const age = ageFromDob(ctx?.patient?.dob)
	const historySnippet = snippet(ctx?.patient?.medical_history_summary)
	const inside = ctx?.appointment?.queue_status === 'Inside'

	const familyNames = useMemo(() => {
		const names = (ctx?.family || [])
			.map((m) => m.patient_name)
			.filter(Boolean) as string[]
		return names
	}, [ctx?.family])

	async function onSendBack() {
		if (!appointmentId) return
		const ok = await confirm({
			title: 'Send back to waiting',
			message: (
				<p>
					Send <span className="font-semibold text-brand-deep">{patientName}</span> back to the waiting queue?
				</p>
			),
			confirmLabel: 'Send back',
			cancelLabel: 'Keep inside',
			tone: 'brand',
		})
		if (!ok) return
		setBusy(true)
		setError(null)
		try {
			await sendBack({ appointment: appointmentId })
			navigate('/doctor')
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function onFinish() {
		if (!appointmentId) return
		setBusy(true)
		setError(null)
		try {
			const status = unwrapMessage<VisitCompletionStatus>(await getCompletion({ appointment: appointmentId }))
			setBusy(false)
			const draftBits: string[] = []
			if (status?.draft_notes?.length) draftBits.push(`${status.draft_notes.length} draft note(s)`)
			if (status?.draft_prescriptions?.length) draftBits.push(`${status.draft_prescriptions.length} draft prescription(s)`)
			const ok = await confirm({
				title: 'Finish visit',
				message: draftBits.length ? (
					<div className="space-y-2">
						<p>
							Still open for <span className="font-semibold text-brand-deep">{patientName}</span>: {draftBits.join(' and ')}.
						</p>
						<p>Finish the visit anyway? Drafts will stay as drafts.</p>
					</div>
				) : (
					<p>
						Mark the visit for <span className="font-semibold text-brand-deep">{patientName}</span> as done?
					</p>
				),
				confirmLabel: 'Finish visit',
				cancelLabel: 'Not yet',
				tone: 'accent',
			})
			if (!ok) return
			setBusy(true)
			await finishCurrent({ appointment: appointmentId })
			navigate('/doctor')
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<div>
			{confirmDialog}
			{/* Persistent header */}
			<section className="nb-panel mb-4 p-4 sm:p-5">
				<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
					<div className="min-w-0">
						<p className="nb-label">Consultation</p>
						<div className="mt-1 flex flex-wrap items-center gap-2">
							<h1 className="font-display text-3xl tracking-tight text-brand">{patientName}</h1>
							{age ? <SoftBadge tone="muted">{age}</SoftBadge> : null}
							{ctx?.appointment?.queue_status ? <SoftBadge tone="accent">{ctx.appointment.queue_status}</SoftBadge> : null}
						</div>
						<p className="mt-1 text-sm text-ink/65">
							{ctx?.appointment?.consultation_type || 'Visit'}
							{ctx?.appointment?.queue_number ? ` · #${ctx.appointment.queue_number}` : ''}
							{appointmentId ? ` · ${appointmentId}` : ''}
						</p>
						{historySnippet ? (
							<p className="mt-2 max-w-2xl text-sm text-ink/70">
								<span className="font-medium text-brand-deep">History · </span>
								{historySnippet}
							</p>
						) : null}
					</div>
					<div className="flex flex-wrap gap-2">
						{inside ? (
							<>
								<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void onFinish()}>
									Finish visit
								</button>
								<button type="button" className="nb-btn-ghost" disabled={busy} onClick={() => void onSendBack()}>
									Send back
								</button>
							</>
						) : null}
						<Link className="nb-btn-ghost" to="/doctor">
							Back to board
						</Link>
					</div>
				</div>
			</section>

			{error || loadError ? (
				<div className="mb-3">
					<ErrorBlock message={errMessage(error || loadError)} />
				</div>
			) : null}
			{isLoading ? <LoadingBlock /> : null}

			{!isLoading && ctx ? (
				<>
					<nav className="mb-4 flex flex-wrap gap-1 border-b border-surface-line pb-px">
						{TABS.map((t) => {
							const active = tab === t.id
							return (
								<button
									key={t.id}
									type="button"
									onClick={() => setTab(t.id)}
									className={`rounded-t-lg px-3.5 py-2 text-sm font-medium transition ${
										active
											? 'border border-b-paper border-surface-line bg-paper text-brand'
											: 'text-ink/60 hover:bg-surface-muted hover:text-brand'
									}`}
								>
									{t.label}
									{t.id === 'investigations' && ctx.investigation_count ? (
										<span className="ml-1.5 text-xs text-ink/45">{ctx.investigation_count}</span>
									) : null}
								</button>
							)
						})}
					</nav>

					{tab === 'overview' ? (
						<section className="grid gap-4 lg:grid-cols-2">
							<div className="nb-panel space-y-3 p-4">
								<p className="nb-label">This visit</p>
								<ul className="space-y-2 text-sm">
									<li className="flex justify-between gap-3">
										<span className="text-ink/55">Note</span>
										<button type="button" className="font-medium text-brand" onClick={() => setTab('note')}>
											{ctx.clinical_note ? `${ctx.clinical_note.note_status || 'Draft'} · open` : 'Create / open'}
										</button>
									</li>
									<li className="flex justify-between gap-3">
										<span className="text-ink/55">Prescription</span>
										<button type="button" className="font-medium text-brand" onClick={() => setTab('prescription')}>
											{ctx.prescriptions?.[0]
												? `${ctx.prescriptions[0].prescription_status || 'Draft'} · open`
												: 'Create / open'}
										</button>
									</li>
									<li className="flex justify-between gap-3">
										<span className="text-ink/55">Investigations</span>
										<button type="button" className="font-medium text-brand" onClick={() => setTab('investigations')}>
											{ctx.investigation_count || 0} · view
										</button>
									</li>
									<li className="flex justify-between gap-3">
										<span className="text-ink/55">Timeline</span>
										<button type="button" className="font-medium text-brand" onClick={() => setTab('timeline')}>
											Open
										</button>
									</li>
								</ul>
							</div>
							<div className="nb-panel p-4">
								<p className="nb-label mb-2">Family</p>
								{familyNames.length ? (
									<p className="text-sm text-ink/80">{familyNames.join(', ')}</p>
								) : (
									<p className="text-sm text-ink/45">No linked family members</p>
								)}
								{ctx.patient?.name ? (
									<p className="mt-4">
										<Link className="text-sm font-medium text-brand underline-offset-2 hover:underline" to={`/patients/${ctx.patient.name}`}>
											Full patient record
										</Link>
									</p>
								) : null}
							</div>
						</section>
					) : null}

					{tab === 'note' ? (
						ensuring === 'note' || !noteId ? (
							<LoadingBlock label="Opening note…" />
						) : (
							<ClinicalNotePage noteId={noteId} embedded />
						)
					) : null}

					{tab === 'prescription' ? (
						ensuring === 'rx' || !rxId ? (
							<LoadingBlock label="Opening prescription…" />
						) : (
							<PrescriptionPage prescriptionId={rxId} embedded />
						)
					) : null}

					{tab === 'investigations' && ctx.patient?.name ? <InvestigationsPanel patientId={ctx.patient.name} /> : null}

					{tab === 'timeline' && ctx.patient?.name ? (
						<TimelinePage patientId={ctx.patient.name} embedded highlightAppointmentId={appointmentId} />
					) : null}
				</>
			) : null}
		</div>
	)
}
