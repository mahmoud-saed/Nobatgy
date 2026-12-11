import { useEffect, useMemo, useRef, useState } from 'react'
import { IconDoorOpen, IconUserPlus } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { BookAppointmentModal } from '@/features/reception/BookAppointmentModal'
import { EditAppointmentModal } from '@/features/reception/EditAppointmentModal'
import { PatientSidePanel } from '@/features/reception/PatientSidePanel'
import { PaymentModal } from '@/features/reception/PaymentModal'
import { IntakeLauncherProvider } from '@/features/clinical/intake'
import { columnIdsForBoard, QueueGlance, QueueKanban, showClosedLane } from '@/features/queue/QueueKanban'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import { copyText } from '@/lib/format'
import { playQueueAlert } from '@/lib/sound'
import type { BoardStatusFilter, QueueStatus, ReceptionRow } from '@/lib/types'

import { t, intlLocale } from '@/lib/i18n'
export function ReceptionPage() {
	const [doctor, setDoctor] = useState('')
	const [search, setSearch] = useState('')
	const [soundOn, setSoundOn] = useState(() => localStorage.getItem('nobatgy_reception_sound') !== '0')
	const [showClosed, setShowClosed] = useState(true)
	const [statusFilter, setStatusFilter] = useState<BoardStatusFilter>(null)
	const [modal, setModal] = useState<'walkin' | 'book' | null>(null)
	const [paymentRow, setPaymentRow] = useState<ReceptionRow | null>(null)
	const [editId, setEditId] = useState<string | null>(null)
	const [panelRow, setPanelRow] = useState<ReceptionRow | null>(null)
	const [panelMessage, setPanelMessage] = useState<string | null>(null)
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
	const { call: resendWhatsApp } = useFrappePostCall('nobatgy.api.messaging.resend_appointment_message')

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

	useEffect(() => {
		setPanelRow((cur) => {
			if (!cur) return cur
			return data.find((r) => r.name === cur.name) || cur
		})
	}, [data])

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase()
		return data.filter((row) => {
			if (statusFilter === 'closed') {
				if (!['Cancelled', 'No-show'].includes(String(row.queue_status))) return false
			} else if (statusFilter && row.queue_status !== statusFilter) {
				return false
			}
			if (!q) return true
			const hay = `${row.patient_name || ''} ${row.patient_mobile || ''} ${row.patient || ''}`.toLowerCase()
			return hay.includes(q)
		})
	}, [data, search, statusFilter])

	const columnIds = useMemo(() => columnIdsForBoard(showClosed, statusFilter), [showClosed, statusFilter])
	const closedRow = useMemo(() => showClosedLane(showClosed, statusFilter), [showClosed, statusFilter])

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
		setPanelMessage(null)
		try {
			const res = unwrapMessage<{ url?: string }>(await getQueueLink({ appointment }))
			if (res?.url) {
				await copyText(res.url)
				setPanelMessage('Queue link copied')
			}
		} catch (e) {
			setActionError(errMessage(e))
		}
	}

	async function onResendWhatsApp(appointment: string) {
		setBusy(true)
		setActionError(null)
		setPanelMessage(null)
		try {
			const res = unwrapMessage<{ queued?: boolean; status?: string; reason?: string; log?: string }>(
				await resendWhatsApp({ appointment, event_type: 'booking_confirmation' })
			)
			await mutate()
			if (res?.queued) setPanelMessage('WhatsApp confirmation queued')
			else if (res?.reason) setActionError(res.reason)
			else setPanelMessage(`WhatsApp ${res?.status || 'updated'}`)
		} catch (e) {
			setActionError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	const todayLabel = new Date().toLocaleDateString(intlLocale(), {
		weekday: 'long',
		month: 'short',
		day: 'numeric',
	})

	return (
		<IntakeLauncherProvider onSaved={() => void mutate()}>
		<div>
			<PageHeader
				eyebrow={todayLabel}
				title={t("Front desk")}
				subtitle={t('{n} appointments today', { n: data.length })}
				actions={
					<>
						<button
							type="button"
							className="nb-btn-ghost"
							onClick={() => {
								const next = !soundOn
								setSoundOn(next)
								localStorage.setItem('nobatgy_reception_sound', next ? '1' : '0')
								if (next) playQueueAlert()
							}}
						>
							{t("Sound")} {soundOn ? t('on') : t('off')}
						</button>
						<button type="button" className="nb-btn-ghost" onClick={() => void mutate()}>
							{t("Refresh")}
						</button>
						<button type="button" className="nb-btn-accent" onClick={() => setModal('walkin')}>
							<IconDoorOpen size={16} />
							{t("Walk-in")}
						</button>
						<button type="button" className="nb-btn-primary" onClick={() => setModal('book')}>
							<IconUserPlus size={16} />
							{t("Book")}
						</button>
					</>
				}
			/>

			<div className="mb-4 grid gap-2 md:grid-cols-[1fr_1.4fr_auto_auto]">
				<select className="nb-input" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
					<option value="">{t("All doctors")}</option>
					{(doctors || []).map((d) => (
						<option key={d.name} value={d.name}>
							{d.doctor_name || d.name}
						</option>
					))}
				</select>
				<input
					className="nb-input"
					placeholder={t("Filter today’s board, or type a name / phone to book")}
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === 'Enter' && search.trim() && filtered.length === 0) {
							e.preventDefault()
							setModal('book')
						}
					}}
				/>
				<button
					type="button"
					className={showClosed || statusFilter === 'closed' ? 'nb-btn-primary' : 'nb-btn-ghost'}
					onClick={() => {
						if (statusFilter === 'closed') setStatusFilter(null)
						setShowClosed((v) => !v)
					}}
				>
					{showClosed || statusFilter === 'closed' ? t("Hide closed") : t("Show closed")}
				</button>
				<button
					type="button"
					className="nb-btn-ghost"
					onClick={() => {
						setSearch('')
						setStatusFilter(null)
					}}
				>
					{t("Clear")}
				</button>
			</div>

			{actionError ? (
				<div className="mb-3">
					<ErrorBlock message={actionError} />
				</div>
			) : null}
			{isLoading ? <LoadingBlock label={t("Loading board…")} /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}

			{!isLoading && !error ? (
				<>
					<QueueGlance
						rows={data}
						active={statusFilter}
						onFilter={(next) => {
							setStatusFilter(next)
							if (next === 'closed') setShowClosed(true)
						}}
					/>
					{search.trim() && filtered.length === 0 ? (
						<div className="mb-4">
							<EmptyState
								title={`No one on today’s board matches “${search.trim()}”`}
								body={t("Use the same search to book or check in a walk-in — you will not need to type it again.")}
							/>
							<div className="mt-3 flex flex-wrap gap-2">
								<button type="button" className="nb-btn-primary" onClick={() => setModal('book')}>
									<IconUserPlus size={16} />
									{t("Book with this search")}
								</button>
								<button type="button" className="nb-btn-accent" onClick={() => setModal('walkin')}>
									<IconDoorOpen size={16} />
									{t("Walk-in with this search")}
								</button>
							</div>
						</div>
					) : (
						<QueueKanban
							rows={filtered}
							busy={busy}
							columnIds={columnIds}
							showClosedRow={closedRow}
							onMove={onMove}
							onPayment={(a, p) => void onPayment(a, p)}
							onOpenPayment={(row) => setPaymentRow(row)}
							onEdit={(row) => setEditId(row.name)}
							onPatient={(row) => {
								setPanelMessage(null)
								setPanelRow(row)
							}}
							onQueueLink={(a) => void onQueueLink(a)}
							onResendWhatsApp={(a) => void onResendWhatsApp(a)}
						/>
					)}
				</>
			) : null}

			<BookAppointmentModal
				open={modal === 'walkin' || modal === 'book'}
				walkIn={modal === 'walkin'}
				initialQuery={search}
				onClose={() => setModal(null)}
				onCreated={() => {
					setSearch('')
					void mutate()
				}}
			/>
			<PaymentModal
				open={!!paymentRow}
				row={paymentRow}
				onClose={() => setPaymentRow(null)}
				onSaved={() => void mutate()}
			/>
			{editId ? (
				<EditAppointmentModal
					open={!!editId}
					appointmentId={editId}
					onClose={() => setEditId(null)}
					onSaved={() => void mutate()}
				/>
			) : null}
			<PatientSidePanel
				open={!!panelRow}
				patientId={panelRow?.patient || null}
				appointment={panelRow}
				busy={busy}
				message={panelMessage}
				onClose={() => {
					setPanelRow(null)
					setPanelMessage(null)
				}}
				onQueueLink={(a) => void onQueueLink(a)}
				onResendWhatsApp={(a) => void onResendWhatsApp(a)}
			/>
		</div>
		</IntakeLauncherProvider>
	)
}
