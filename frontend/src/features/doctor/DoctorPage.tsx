import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { QueueKanban } from '@/features/queue/QueueKanban'
import { errMessage, unwrapMessage, useFrappeCreateDoc, useFrappeEventListener, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { egp } from '@/lib/format'
import type { DoctorBoard, QueueStatus, ReceptionRow } from '@/lib/types'

export function DoctorPage() {
	const navigate = useNavigate()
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
	const { call: setQueueStatus } = useFrappePostCall('nobatgy.api.queue.set_queue_status')
	const { call: getOrCreateNote } = useFrappePostCall('nobatgy.api.clinical.get_or_create_note_for_appointment')
	const { createDoc } = useFrappeCreateDoc()

	useFrappeEventListener('nobatgy_queue_update', () => {
		void mutate()
	})

	const boardRows: ReceptionRow[] = useMemo(() => {
		if (!data) return []
		const rows: ReceptionRow[] = []
		if (data.current) {
			rows.push({ ...data.current, queue_status: 'Inside' })
		}
		for (const w of data.waiting || []) {
			rows.push({
				name: w.name,
				patient: w.patient,
				patient_name: w.patient_name,
				queue_number: w.queue_number,
				appointment_time: w.appointment_time,
				doctor: w.doctor,
				clinic: w.clinic,
				queue_status: 'Waiting',
			})
		}
		return rows
	}, [data])

	const canCallNext =
		!!data?.doctor_can_call_next &&
		(data.waiting?.length || 0) > 0 &&
		(data.allow_multiple_inside || !data.current)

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

	async function onMove(appointment: string, queue_status: QueueStatus) {
		await run(() => setQueueStatus({ appointment, queue_status }))
	}

	async function openNote(appointment: string) {
		setError(null)
		try {
			const name = unwrapMessage<string>(await getOrCreateNote({ appointment }))
			if (name) navigate(`/clinical/notes/${name}`)
		} catch (e) {
			setError(errMessage(e))
		}
	}

	async function openRx(row: NonNullable<DoctorBoard['current']>) {
		setError(null)
		try {
			const doc = await createDoc('Prescription', {
				patient: row.patient,
				doctor: row.doctor,
				clinic: row.clinic,
				appointment: row.name,
				prescription_status: 'Draft',
			})
			if (doc?.name) navigate(`/prescriptions/${doc.name}`)
		} catch (e) {
			setError(errMessage(e))
		}
	}

	return (
		<div>
			<PageHeader
				eyebrow="Consulting room"
				title="Doctor board"
				subtitle="Drag Waiting → With doctor → Checkout, or use the buttons. Reception can still move anyone on the full board."
				actions={
					<>
						{canCallNext ? (
							<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void run(() => callNext({}))}>
								Call next
							</button>
						) : null}
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							Refresh
						</button>
					</>
				}
			/>

			<div
				className={`mb-4 rounded-panel border px-4 py-3 text-sm ${
					data?.doctor_can_call_next ? 'border-brand/20 bg-brand/5 text-brand' : 'border-surface-line bg-paper text-ink/70'
				}`}
			>
				{data?.doctor_can_call_next
					? 'You can drag patients or tap Call next / Start session. Reception still manages Arriving soon and payments.'
					: 'Reception controls most of the queue. Enable “Doctor Can Call Next Patient” in Clinic Settings to drag Waiting ↔ Inside ↔ Done yourself.'}
			</div>

			{error ? (
				<div className="mb-3">
					<ErrorBlock message={error} />
				</div>
			) : null}
			{loadError ? <ErrorBlock message={errMessage(loadError)} /> : null}
			{isLoading ? <LoadingBlock /> : null}

			{!isLoading && data ? (
				<div className="space-y-4">
					<section className="nb-panel p-5">
						<p className="nb-label">Current patient</p>
						{data.current ? (
							<>
								<h2 className="mt-1 text-3xl font-bold text-brand">{data.current.patient_name}</h2>
								<p className="mt-1 text-sm text-ink/60">{data.current.patient_mobile}</p>
								<p className="mt-2 text-sm text-ink/70">
									{data.current.consultation_type || '—'} · {egp(data.current.consultation_price)} · #{data.current.queue_number || '—'}
								</p>
								<div className="mt-4 flex flex-wrap gap-2">
									{data.doctor_can_call_next ? (
										<>
											<button
												type="button"
												className="nb-btn-primary"
												disabled={busy}
												onClick={() => void onMove(data.current!.name, 'Done')}
											>
												Finish visit
											</button>
											<button
												type="button"
												className="nb-btn-ghost"
												disabled={busy}
												onClick={() => void onMove(data.current!.name, 'Waiting')}
											>
												Send back to waiting
											</button>
										</>
									) : null}
									<button type="button" className="nb-btn-accent" onClick={() => void openNote(data.current!.name)}>
										Open note
									</button>
									<button type="button" className="nb-btn-ghost" onClick={() => void openRx(data.current!)}>
										Prescription
									</button>
									<Link className="nb-btn-ghost" to={`/patients/${data.current.patient}/timeline`}>
										Timeline
									</Link>
									<Link className="nb-btn-ghost" to={`/patients/${data.current.patient}`}>
										Patient
									</Link>
								</div>
							</>
						) : (
							<p className="mt-3 text-ink/55">No patient currently Inside — drag someone from Waiting, or tap Call next.</p>
						)}
					</section>

					{data.doctor_can_call_next ? (
						<QueueKanban
							rows={boardRows}
							busy={busy}
							columnIds={['waiting', 'inside', 'done']}
							onMove={onMove}
							extraActions={(row) =>
								row.queue_status === 'Inside' ? (
									<button
										type="button"
										className="nb-btn-ghost !px-2 !py-1 text-xs"
										onClick={() => void openNote(row.name)}
									>
										Note
									</button>
								) : null
							}
						/>
					) : (
						<div className="grid gap-4 lg:grid-cols-2">
							<div className="nb-panel p-4">
								<div className="mb-3 flex items-center justify-between">
									<h3 className="font-semibold text-brand">Waiting</h3>
									<SoftBadge>{data.waiting?.length || 0}</SoftBadge>
								</div>
								{(data.waiting || []).length === 0 ? <EmptyState title="Queue is empty" /> : null}
								<div className="space-y-2">
									{(data.waiting || []).map((row) => (
										<div key={row.name} className="rounded-xl border border-surface-line bg-surface px-3 py-2">
											<p className="font-semibold text-brand-deep">{row.patient_name}</p>
											<p className="text-xs text-ink/55">
												#{row.queue_number || '—'} · {row.appointment_time || '—'}
											</p>
										</div>
									))}
								</div>
							</div>
							<div className="nb-panel p-4">
								<h3 className="mb-3 font-semibold text-brand">Recent notes</h3>
								{(data.recent_notes || []).length === 0 ? <p className="text-sm text-ink/45">None yet</p> : null}
								<ul className="space-y-2">
									{(data.recent_notes || []).map((n) => (
										<li key={n.name}>
											<Link className="block rounded-lg px-2 py-1.5 hover:bg-surface-muted" to={`/clinical/notes/${n.name}`}>
												<p className="font-medium text-brand-deep">{n.patient_name || n.name}</p>
												<p className="text-xs text-ink/55">
													{n.consultation_date || '—'} · {n.note_status}
												</p>
											</Link>
										</li>
									))}
								</ul>
							</div>
						</div>
					)}
				</div>
			) : null}
		</div>
	)
}
