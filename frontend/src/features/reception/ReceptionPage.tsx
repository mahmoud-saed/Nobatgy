import { useEffect, useMemo, useRef, useState } from 'react'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { BookAppointmentModal } from '@/features/reception/BookAppointmentModal'
import { QueueGlance, QueueKanban } from '@/features/queue/QueueKanban'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import { copyText } from '@/lib/format'
import { playQueueAlert } from '@/lib/sound'
import type { QueueStatus, ReceptionRow } from '@/lib/types'

export function ReceptionPage() {
	const [doctor, setDoctor] = useState('')
	const [search, setSearch] = useState('')
	const [soundOn, setSoundOn] = useState(() => localStorage.getItem('nobatgy_reception_sound') !== '0')
	const [modal, setModal] = useState<'walkin' | 'book' | null>(null)
	const [actionError, setActionError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const prevWaiting = useRef<Set<string>>(new Set())
	const initialized = useRef(false)

	const { data: doctors } = useFrappeGetDocList<{ name: string; doctor_name?: string }>('Doctor', {
		fields: ['name', 'doctor_name'],
		filters: [['status', '=', 'Active']],
		limit: 50,
	})

	const { data: rawBoard, error, isLoading, mutate } = useFrappeGetCall<ReceptionRow[] | { message: ReceptionRow[] }>(
		'nobatgy.api.queue.get_reception_board',
		{ doctor: doctor || undefined },
		`reception-board-${doctor || 'all'}`,
		{ revalidateOnFocus: true }
	)
	const data = unwrapMessage<ReceptionRow[]>(rawBoard) || []

	const { call: setQueueStatus } = useFrappePostCall('nobatgy.api.queue.set_queue_status')
	const { call: setPaymentStatus } = useFrappePostCall('nobatgy.api.queue.set_payment_status')
	const { call: getQueueLink } = useFrappePostCall('nobatgy.patient_services.queue_link.get_or_create_queue_link')

	useFrappeEventListener('nobatgy_queue_update', (event: { doctor?: string; queue_status?: string }) => {
		if (doctor && event?.doctor && event.doctor !== doctor) return
		void mutate().then((next) => {
			const rows = unwrapMessage<ReceptionRow[]>(next) || []
			const waiting = new Set(rows.filter((r) => r.queue_status === 'Waiting').map((r) => r.name))
			if (initialized.current && soundOn) {
				const added = [...waiting].some((n) => !prevWaiting.current.has(n))
				if (event?.queue_status === 'Waiting' || added) playQueueAlert()
			}
			prevWaiting.current = waiting
			initialized.current = true
		})
	})

	useEffect(() => {
		prevWaiting.current = new Set(data.filter((r) => r.queue_status === 'Waiting').map((r) => r.name))
		initialized.current = true
	}, [data])

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase()
		if (!q) return data
		return data.filter((row) => {
			const hay = `${row.patient_name || ''} ${row.patient_mobile || ''} ${row.patient || ''}`.toLowerCase()
			return hay.includes(q)
		})
	}, [data, search])

	async function onMove(appointment: string, queue_status: QueueStatus) {
		setBusy(true)
		setActionError(null)
		try {
			await setQueueStatus({ appointment, queue_status })
			await mutate()
		} catch (e) {
			setActionError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function onPayment(appointment: string, payment_status: string) {
		setBusy(true)
		setActionError(null)
		try {
			await setPaymentStatus({ appointment, payment_status })
			await mutate()
		} catch (e) {
			setActionError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function onQueueLink(appointment: string) {
		setActionError(null)
		try {
			const res = unwrapMessage<{ url?: string }>(await getQueueLink({ appointment }))
			if (res?.url) await copyText(res.url)
		} catch (e) {
			setActionError(errMessage(e))
		}
	}

	const todayLabel = new Date().toLocaleDateString(undefined, {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
	})

	return (
		<div>
			<PageHeader
				eyebrow="Front desk"
				title="Reception board"
				subtitle={`${todayLabel} · ${data.length} appointments · drag cards between columns to update status`}
				actions={
					<>
						<button
							type="button"
							className={soundOn ? 'nb-btn-primary' : 'nb-btn-ghost'}
							onClick={() => {
								const next = !soundOn
								setSoundOn(next)
								localStorage.setItem('nobatgy_reception_sound', next ? '1' : '0')
								if (next) playQueueAlert()
							}}
						>
							Sound: {soundOn ? 'On' : 'Off'}
						</button>
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							Refresh
						</button>
						<button type="button" className="nb-btn-accent" onClick={() => setModal('walkin')}>
							Walk-in
						</button>
						<button type="button" className="nb-btn-primary" onClick={() => setModal('book')}>
							Check in / Book
						</button>
					</>
				}
			/>

			<div className="mb-4 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
				<select className="nb-input" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
					<option value="">All doctors</option>
					{(doctors || []).map((d) => (
						<option key={d.name} value={d.name}>
							{d.doctor_name || d.name}
						</option>
					))}
				</select>
				<input className="nb-input" placeholder="Search name / phone" value={search} onChange={(e) => setSearch(e.target.value)} />
				<button type="button" className="nb-btn-ghost" onClick={() => setSearch('')}>
					Clear
				</button>
			</div>

			{actionError ? (
				<div className="mb-3">
					<ErrorBlock message={actionError} />
				</div>
			) : null}
			{isLoading ? <LoadingBlock label="Loading board…" /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}

			{!isLoading && !error ? (
				<>
					<QueueGlance rows={data} />
					<QueueKanban
						rows={filtered}
						busy={busy}
						columnIds={['arriving', 'waiting', 'inside', 'done']}
						onMove={onMove}
						onPayment={(a, p) => void onPayment(a, p)}
						onQueueLink={(a) => void onQueueLink(a)}
					/>
				</>
			) : null}

			<BookAppointmentModal
				open={modal === 'walkin' || modal === 'book'}
				walkIn={modal === 'walkin'}
				onClose={() => setModal(null)}
				onCreated={() => void mutate()}
			/>
		</div>
	)
}
