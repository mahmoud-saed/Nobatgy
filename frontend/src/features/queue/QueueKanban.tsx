import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PaymentBadge, QueueBadge, SoftBadge, WhatsAppBadge } from '@/components/ui/Badge'
import { IconCheck, IconClock, IconDots, IconPulse } from '@/components/ui/Icons'
import { useIntakeLauncher } from '@/features/clinical/intake'
import { egp, fmtTime } from '@/lib/format'
import { canResendBookingWhatsApp, type BoardStatusFilter, type QueueStatus, type ReceptionRow } from '@/lib/types'

import { t } from '@/lib/i18n'
export type KanbanColumn = {
	id: string
	title: string
	statuses: string[]
	dropStatus: QueueStatus
	dotClass: string
}

export const FRONT_DESK_COLUMNS: KanbanColumn[] = [
	{
		id: 'arriving',
		title: t("Arriving soon"),
		statuses: ['Booked'],
		dropStatus: 'Booked',
		dotClass: 'bg-queue-booked',
	},
	{
		id: 'waiting',
		title: t("Waiting"),
		statuses: ['Waiting'],
		dropStatus: 'Waiting',
		dotClass: 'bg-queue-waiting',
	},
	{
		id: 'inside',
		title: t("In session"),
		statuses: ['Inside'],
		dropStatus: 'Inside',
		dotClass: 'bg-queue-inside',
	},
	{
		id: 'done',
		title: t("Checkout"),
		statuses: ['Done'],
		dropStatus: 'Done',
		dotClass: 'bg-queue-done',
	},
	{
		id: 'closed',
		title: t("Closed"),
		statuses: ['Cancelled', 'No-show'],
		dropStatus: 'Cancelled',
		dotClass: 'bg-queue-closed',
	},
]

const MAIN_COLUMN_IDS = ['arriving', 'waiting', 'inside', 'done'] as const

/** Active-lane columns only — Closed always renders on a second row. */
export function columnIdsForBoard(_showClosed: boolean, statusFilter: BoardStatusFilter): string[] {
	if (statusFilter === 'Booked') return ['arriving']
	if (statusFilter === 'Waiting') return ['waiting']
	if (statusFilter === 'Inside') return ['inside']
	if (statusFilter === 'Done') return ['done']
	if (statusFilter === 'closed') return []
	return [...MAIN_COLUMN_IDS]
}

export function showClosedLane(showClosed: boolean, statusFilter: BoardStatusFilter): boolean {
	if (statusFilter === 'closed') return true
	if (statusFilter) return false
	return showClosed
}

function columnHint(colId: string): string | null {
	if (colId === 'arriving') return t('Booked visits — check in when they arrive')
	if (colId === 'waiting') return t('Pay at the desk before starting the doctor session')
	if (colId === 'inside') return t('With the doctor now')
	if (colId === 'done') return t('Visit finished — payment was taken before the session')
	if (colId === 'closed') return t("Cancelled or no-show — not part of today’s live queue")
	return null
}

function isPaid(row: ReceptionRow): boolean {
	return String(row.payment_status || 'Unpaid') === 'Paid'
}

function initials(name?: string) {
	if (!name) return '?'
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((p) => p[0]?.toUpperCase() || '')
		.join('')
}

function formatTime(value?: string) {
	return fmtTime(value)
}

function paymentLabel(row: ReceptionRow): string {
	const status = String(row.payment_status || 'Unpaid')
	if (status === 'Paid') return `${t('Paid')} ${egp(row.amount_due ?? row.consultation_price)}`
	if (status === 'Partial') {
		const remaining = Math.max(0, Number(row.amount_due || 0) - Number(row.amount_paid || 0))
		return t('Partial · {amount} left', { amount: egp(remaining) })
	}
	return `${t('Unpaid')} ${egp(row.amount_due ?? row.consultation_price)}`
}

function whatsappStatus(row: ReceptionRow): string | null {
	const conf = row.patient_confirmation
	if (conf === 'Confirmed') return 'Confirmed'
	if (conf === 'Cancelled by Patient') return 'Cancelled by Patient'
	if (row.last_wa_status === 'Failed') return 'Pending'
	if (conf === 'Pending' && row.last_wa_status) return 'Pending'
	return conf || null
}

function dropTargetFor(column: KanbanColumn, rowStatus: string): QueueStatus {
	if (column.id === 'closed') return rowStatus === 'No-show' ? 'No-show' : 'Cancelled'
	return column.dropStatus
}

function primaryAction(colId: string): { label: string; next: QueueStatus } | null {
	if (colId === 'arriving') return { label: t("Check in"), next: 'Waiting' }
	if (colId === 'waiting') return { label: t("Start session"), next: 'Inside' }
	if (colId === 'inside') return { label: t("Finish visit"), next: 'Done' }
	return null
}

/** Payment CTAs for Arriving / Waiting — before the doctor session. */
function PaymentActions({
	row,
	busy,
	onOpenPayment,
	onPayment,
}: {
	row: ReceptionRow
	busy?: boolean
	onOpenPayment?: (row: ReceptionRow) => void
	onPayment?: (appointment: string, payment: string) => void
}) {
	if (isPaid(row)) {
		return (
			<div className="mt-2 space-y-1.5" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
				<p className="rounded-md bg-success/10 px-2 py-1.5 text-center text-[11px] font-medium text-success">
					{t("Paid — ready for doctor")}
				</p>
				{onPayment ? (
					<button
						type="button"
						className="nb-btn-ghost w-full !py-1.5 text-[11px] text-warning-text"
						disabled={busy}
						onClick={() => onPayment(row.name, 'Unpaid')}
					>
						{t("Undo payment")}
					</button>
				) : null}
				{onOpenPayment ? (
					<button
						type="button"
						className="nb-btn-ghost w-full !py-1 text-[10px] text-ink/50"
						disabled={busy}
						onClick={() => onOpenPayment(row)}
					>
						{t("Edit payment…")}
					</button>
				) : null}
			</div>
		)
	}
	return (
		<div className="mt-2 space-y-1.5" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
			{onOpenPayment ? (
				<button
					type="button"
					className="nb-btn-primary w-full !py-1.5 text-[11px]"
					disabled={busy}
					onClick={() => onOpenPayment(row)}
				>
					{t("Collect payment")}
				</button>
			) : null}
			{onPayment ? (
				<button
					type="button"
					className="nb-btn-ghost w-full !py-1.5 text-[11px]"
					disabled={busy}
					onClick={() => onPayment(row.name, 'Paid')}
				>
					{t("Mark paid")}
				</button>
			) : null}
		</div>
	)
}

function CardMenu({
	row,
	busy,
	onPayment,
	onOpenPayment,
	onEdit,
	onQueueLink,
	onResendWhatsApp,
	onMove,
	extraActions,
}: {
	row: ReceptionRow
	busy?: boolean
	onPayment?: (appointment: string, payment: string) => void
	onOpenPayment?: (row: ReceptionRow) => void
	onEdit?: (row: ReceptionRow) => void
	onQueueLink?: (appointment: string) => void
	onResendWhatsApp?: (appointment: string) => void
	onMove: (appointment: string, next: QueueStatus) => void
	extraActions?: (row: ReceptionRow) => ReactNode
}) {
	const [open, setOpen] = useState(false)
	const ref = useRef<HTMLDivElement | null>(null)
	const intake = useIntakeLauncher()

	useEffect(() => {
		if (!open) return
		const onDoc = (e: MouseEvent) => {
			if (!ref.current?.contains(e.target as Node)) setOpen(false)
		}
		document.addEventListener('mousedown', onDoc)
		return () => document.removeEventListener('mousedown', onDoc)
	}, [open])

	const itemCls = 'block w-full px-3 py-2 text-start text-sm hover:bg-surface-muted disabled:opacity-50'

	return (
		<div className="relative shrink-0" ref={ref} onMouseDown={(e) => e.stopPropagation()}>
			<button
				type="button"
				className="flex h-7 w-7 items-center justify-center rounded-lg text-ink/40 transition duration-300 ease-out hover:bg-surface-muted hover:text-ink"
				aria-label={t("More actions")}
				onClick={() => setOpen((v) => !v)}
			>
				<IconDots size={16} />
			</button>
			{open ? (
				<div className="absolute end-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-surface-line bg-paper shadow-soft">
					<Link to={`/appointments/${row.name}`} className={itemCls} onClick={() => setOpen(false)}>
						{t("Open appointment")}
					</Link>
					<Link to={`/patients/${row.patient}`} className={itemCls} onClick={() => setOpen(false)}>
						{t("Patient profile")}
					</Link>
					{intake ? (
						<button
							type="button"
							className={itemCls}
							onClick={() => {
								intake.open(row)
								setOpen(false)
							}}
						>
							{t("Complaint & vital signs")}
						</button>
					) : null}
					{onEdit ? (
						<button
							type="button"
							className={itemCls}
							disabled={busy}
							onClick={() => {
								onEdit(row)
								setOpen(false)
							}}
						>
							{t("Edit")}
						</button>
					) : null}
					{onOpenPayment ? (
						<button
							type="button"
							className={itemCls}
							disabled={busy}
							onClick={() => {
								onOpenPayment(row)
								setOpen(false)
							}}
						>
							{t("Payment…")}
						</button>
					) : null}
					{onPayment && row.payment_status !== 'Paid' ? (
						<button
							type="button"
							className={itemCls}
							disabled={busy}
							onClick={() => {
								onPayment(row.name, 'Paid')
								setOpen(false)
							}}
						>
							{t("Mark paid")}
						</button>
					) : null}
					{onPayment && row.payment_status === 'Paid' ? (
						<button
							type="button"
							className={`${itemCls} text-warning-text`}
							disabled={busy}
							onClick={() => {
								onPayment(row.name, 'Unpaid')
								setOpen(false)
							}}
						>
							{t("Undo payment")}
						</button>
					) : null}
					{onQueueLink ? (
						<button
							type="button"
							className={itemCls}
							disabled={busy}
							onClick={() => {
								onQueueLink(row.name)
								setOpen(false)
							}}
						>
							{t("Copy queue link")}
						</button>
					) : null}
					{onResendWhatsApp && canResendBookingWhatsApp(row) ? (
						<button
							type="button"
							className={itemCls}
							disabled={busy}
							onClick={() => {
								onResendWhatsApp(row.name)
								setOpen(false)
							}}
						>
							{t("Resend confirmation")}
						</button>
					) : null}
					{String(row.queue_status) === 'Booked' ? (
						<button
							type="button"
							className={`${itemCls} text-warning-text`}
							disabled={busy}
							onClick={() => {
								onMove(row.name, 'No-show')
								setOpen(false)
							}}
						>
							{t("Mark no-show")}
						</button>
					) : null}
					{['Booked', 'Waiting'].includes(String(row.queue_status)) ? (
						<button
							type="button"
							className={`${itemCls} text-ink/60`}
							disabled={busy}
							onClick={() => {
								onMove(row.name, 'Cancelled')
								setOpen(false)
							}}
						>
							{t("Cancel visit")}
						</button>
					) : null}
					{extraActions ? <div className="border-t border-surface-line px-1 py-1">{extraActions(row)}</div> : null}
				</div>
			) : null}
		</div>
	)
}

type Props = {
	rows: ReceptionRow[]
	onMove: (appointment: string, next: QueueStatus) => Promise<void> | void
	onPayment?: (appointment: string, payment: string) => void
	onOpenPayment?: (row: ReceptionRow) => void
	onEdit?: (row: ReceptionRow) => void
	onPatient?: (row: ReceptionRow) => void
	onQueueLink?: (appointment: string) => void
	onResendWhatsApp?: (appointment: string) => void
	busy?: boolean
	columnIds?: string[]
	extraActions?: (row: ReceptionRow) => ReactNode
}

function VisitCard({
	row,
	colId,
	busy,
	dragging,
	setDragging,
	setOverCol,
	onMove,
	onPayment,
	onOpenPayment,
	onEdit,
	onPatient,
	onQueueLink,
	onResendWhatsApp,
	extraActions,
	compact,
}: {
	row: ReceptionRow
	colId: string
	busy?: boolean
	dragging: string | null
	setDragging: (id: string | null) => void
	setOverCol: (id: string | null) => void
	onMove: (appointment: string, next: QueueStatus) => Promise<void> | void
	onPayment?: (appointment: string, payment: string) => void
	onOpenPayment?: (row: ReceptionRow) => void
	onEdit?: (row: ReceptionRow) => void
	onPatient?: (row: ReceptionRow) => void
	onQueueLink?: (appointment: string) => void
	onResendWhatsApp?: (appointment: string) => void
	extraActions?: (row: ReceptionRow) => ReactNode
	compact?: boolean
}) {
	const wa = whatsappStatus(row)
	const action = primaryAction(colId)
	const intake = useIntakeLauncher()
	const intakeDone = !!(row.intake_on || row.chief_complaint)
	const showIntake = !!intake && ['arriving', 'waiting', 'inside'].includes(colId)

	return (
		<article
			draggable={!busy}
			onDragStart={(e) => {
				e.dataTransfer.setData('text/appointment', row.name)
				e.dataTransfer.effectAllowed = 'move'
				setDragging(row.name)
			}}
			onDragEnd={() => {
				setDragging(null)
				setOverCol(null)
			}}
			className={`w-full min-w-0 rounded-lg border border-surface-line bg-paper px-2.5 py-2.5 shadow-soft transition duration-300 ease-out ${
				dragging === row.name ? 'opacity-40' : 'hover:border-brand/20'
			} cursor-grab active:cursor-grabbing ${compact ? 'max-w-[16rem] shrink-0' : ''}`}
		>
			<div className="flex items-start gap-2">
				<div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand/10 text-[10px] font-bold text-brand">
					{initials(row.patient_name)}
				</div>
				<div className="min-w-0 flex-1">
					<div className="flex items-start justify-between gap-1">
						<div className="min-w-0">
							{onPatient ? (
								<button
									type="button"
									className="block max-w-full truncate text-start text-xs font-semibold leading-tight text-ink hover:text-brand"
									onClick={(e) => {
										e.stopPropagation()
										onPatient(row)
									}}
									onMouseDown={(e) => e.stopPropagation()}
								>
									{row.patient_name || row.patient}
								</button>
							) : (
								<Link
									to={`/patients/${row.patient}`}
									className="block truncate text-xs font-semibold leading-tight text-ink hover:text-brand"
									onClick={(e) => e.stopPropagation()}
									onMouseDown={(e) => e.stopPropagation()}
								>
									{row.patient_name || row.patient}
								</Link>
							)}
							<p className="mt-0.5 truncate text-[11px] text-ink/45">
								{t("Dr.")} {row.doctor_name || row.doctor || '—'}
								{row.queue_number ? <span className="tabular"> · #{row.queue_number}</span> : null}
							</p>
						</div>
						<CardMenu
							row={row}
							busy={busy}
							onPayment={onPayment}
							onOpenPayment={onOpenPayment}
							onEdit={onEdit}
							onQueueLink={onQueueLink}
							onResendWhatsApp={onResendWhatsApp}
							onMove={(a, s) => void onMove(a, s)}
							extraActions={extraActions}
						/>
					</div>
				</div>
			</div>

			{row.chief_complaint ? (
				<p className="mt-2 line-clamp-2 rounded-md bg-accent/5 px-2 py-1 text-[11px] leading-snug text-ink/75" title={row.chief_complaint}>
					{row.chief_complaint}
				</p>
			) : null}
			{showIntake ? (
				<button
					type="button"
					onMouseDown={(e) => e.stopPropagation()}
					onClick={(e) => {
						e.stopPropagation()
						intake?.open(row)
					}}
					className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
						intakeDone ? 'border-success/30 bg-success-surface text-success-text' : 'border-dashed border-accent/40 text-accent hover:bg-accent/5'
					}`}
				>
					{intakeDone ? <IconCheck size={12} /> : <IconPulse size={12} />}
					{intakeDone
						? row.bp_systolic
							? `${t('Vitals')} · ${row.bp_systolic}/${row.bp_diastolic || '—'}`
							: t('Complaint recorded')
						: t('+ Complaint & vitals')}
				</button>
			) : null}

			<div className="mt-2 flex items-center gap-1 text-[11px] text-ink/50">
				<IconClock size={11} className="shrink-0 opacity-60" />
				<span className="tabular truncate">{formatTime(row.appointment_time)}</span>
				{row.is_walk_in ? <SoftBadge tone="brand">{t("Walk-in")}</SoftBadge> : null}
			</div>

			<div className="mt-1.5 flex flex-wrap gap-1">
				<span className="nb-chip !px-1.5 !py-0.5 !text-[10px] bg-surface-muted text-ink/70">{paymentLabel(row)}</span>
				{row.payment_status ? <PaymentBadge status={row.payment_status} /> : null}
				{wa ? <WhatsAppBadge status={wa} /> : null}
				{colId === 'closed' ? <QueueBadge status={row.queue_status} /> : null}
			</div>

			{/* Pay at desk while Arriving / Waiting — not after the doctor */}
			{colId === 'arriving' || colId === 'waiting' ? (
				<PaymentActions row={row} busy={busy} onOpenPayment={onOpenPayment} onPayment={onPayment} />
			) : null}

			{colId === 'arriving' ? (
				<div className="mt-1.5" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
					<button
						type="button"
						className="nb-btn-accent w-full !py-1.5 text-[11px]"
						disabled={busy}
						onClick={() => void onMove(row.name, 'Waiting')}
					>
						{t("Check in")}
					</button>
				</div>
			) : null}

			{colId === 'waiting' ? (
				<div className="mt-1.5" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
					{isPaid(row) ? (
						<button
							type="button"
							className="nb-btn-primary w-full !py-1.5 text-[11px]"
							disabled={busy}
							onClick={() => void onMove(row.name, 'Inside')}
						>
							{t("Start session")}
						</button>
					) : (
						<p className="rounded-md bg-warning/10 px-2 py-1.5 text-center text-[11px] font-medium text-warning-text">
							{t("Pay first — then start session")}
						</p>
					)}
				</div>
			) : null}

			{colId === 'inside' && action ? (
				<div className="mt-2" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
					<button
						type="button"
						className="nb-btn-primary w-full !py-1.5 text-[11px]"
						disabled={busy}
						onClick={() => void onMove(row.name, action.next)}
					>
						{action.label}
					</button>
				</div>
			) : null}

			{colId === 'done' ? (
				<p className="mt-2 rounded-md bg-surface-muted px-2 py-1.5 text-center text-[11px] text-ink/50">
					{isPaid(row) ? t("Visit complete") : t("Visit complete — payment still outstanding")}
				</p>
			) : null}
		</article>
	)
}

function LaneColumn({
	col,
	list,
	isOver,
	busy,
	dragging,
	setDragging,
	setOverCol,
	onDrop,
	onMove,
	onPayment,
	onOpenPayment,
	onEdit,
	onPatient,
	onQueueLink,
	onResendWhatsApp,
	extraActions,
}: {
	col: KanbanColumn
	list: ReceptionRow[]
	isOver: boolean
	busy?: boolean
	dragging: string | null
	setDragging: (id: string | null) => void
	setOverCol: (id: string | null) => void
	onDrop: (e: DragEvent, column: KanbanColumn) => void
	onMove: (appointment: string, next: QueueStatus) => Promise<void> | void
	onPayment?: (appointment: string, payment: string) => void
	onOpenPayment?: (row: ReceptionRow) => void
	onEdit?: (row: ReceptionRow) => void
	onPatient?: (row: ReceptionRow) => void
	onQueueLink?: (appointment: string) => void
	onResendWhatsApp?: (appointment: string) => void
	extraActions?: (row: ReceptionRow) => ReactNode
}) {
	const hint = columnHint(col.id)
	return (
		<section
			className={`flex min-w-0 flex-col rounded-panel bg-surface-muted p-2.5 transition duration-300 ease-out ${
				isOver ? 'ring-2 ring-accent/30' : ''
			}`}
			style={{ minHeight: '16rem' }}
			onDragOver={(e) => {
				e.preventDefault()
				e.dataTransfer.dropEffect = 'move'
				setOverCol(col.id)
			}}
			onDragLeave={() => {
				if (isOver) setOverCol(null)
			}}
			onDrop={(e) => onDrop(e, col)}
		>
			<header className="mb-2 px-0.5">
				<div className="flex items-center justify-between gap-2">
					<div className="flex min-w-0 items-center gap-1.5">
						<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${col.dotClass}`} />
						<h2 className="truncate text-xs font-semibold text-ink">{col.title}</h2>
					</div>
					<span className="tabular inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-paper px-1.5 text-[10px] font-semibold text-ink/55">
						{list.length}
					</span>
				</div>
				{hint ? <p className="mt-1 text-[10px] leading-snug text-ink/40">{hint}</p> : null}
			</header>

			<div className="flex flex-1 flex-col gap-2">
				{list.length === 0 ? (
					<div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-surface-line bg-paper/60 px-3 py-6 text-center text-[11px] text-ink/35">
						{t("Drop here")}
					</div>
				) : null}
				{list.map((row) => (
					<VisitCard
						key={row.name}
						row={row}
						colId={col.id}
						busy={busy}
						dragging={dragging}
						setDragging={setDragging}
						setOverCol={setOverCol}
						onMove={onMove}
						onPayment={onPayment}
						onOpenPayment={onOpenPayment}
						onEdit={onEdit}
						onPatient={onPatient}
						onQueueLink={onQueueLink}
						onResendWhatsApp={onResendWhatsApp}
						extraActions={extraActions}
					/>
				))}
			</div>
		</section>
	)
}

export function QueueKanban({
	rows,
	onMove,
	onPayment,
	onOpenPayment,
	onEdit,
	onPatient,
	onQueueLink,
	onResendWhatsApp,
	busy,
	columnIds,
	extraActions,
	showClosedRow = false,
}: Props & { showClosedRow?: boolean }) {
	const [dragging, setDragging] = useState<string | null>(null)
	const [overCol, setOverCol] = useState<string | null>(null)

	const mainColumns = FRONT_DESK_COLUMNS.filter((c) => {
		if (c.id === 'closed') return false
		if (!columnIds?.length) return MAIN_COLUMN_IDS.includes(c.id as (typeof MAIN_COLUMN_IDS)[number])
		return columnIds.includes(c.id)
	})
	const closedCol = FRONT_DESK_COLUMNS.find((c) => c.id === 'closed')!
	const closedList = rows.filter((r) => closedCol.statuses.includes(String(r.queue_status)))

	async function onDrop(e: DragEvent, column: KanbanColumn) {
		e.preventDefault()
		const name = e.dataTransfer.getData('text/appointment') || dragging
		setOverCol(null)
		setDragging(null)
		if (!name) return
		const row = rows.find((r) => r.name === name)
		if (!row) return
		const next = dropTargetFor(column, String(row.queue_status))
		if (String(row.queue_status) === next) return
		// Must pay before entering the doctor session
		if (next === 'Inside' && !isPaid(row)) return
		await onMove(name, next)
	}

	const cardProps = {
		busy,
		dragging,
		setDragging,
		setOverCol,
		onMove,
		onPayment,
		onOpenPayment,
		onEdit,
		onPatient,
		onQueueLink,
		onResendWhatsApp,
		extraActions,
	}

	const gridCols =
		mainColumns.length <= 1
			? 'grid-cols-1'
			: mainColumns.length === 2
				? 'grid-cols-1 sm:grid-cols-2'
				: mainColumns.length === 3
					? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
					: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'

	return (
		<div className="space-y-3 pb-2">
			{mainColumns.length ? (
				<div className={`grid gap-3 ${gridCols}`}>
					{mainColumns.map((col) => (
						<LaneColumn
							key={col.id}
							col={col}
							list={rows.filter((r) => col.statuses.includes(String(r.queue_status)))}
							isOver={overCol === col.id}
							onDrop={(e, c) => void onDrop(e, c)}
							{...cardProps}
						/>
					))}
				</div>
			) : null}

			{showClosedRow ? (
				<section
					className={`rounded-panel bg-surface-muted/80 p-2.5 transition duration-300 ease-out ${
						overCol === 'closed' ? 'ring-2 ring-accent/30' : ''
					}`}
					onDragOver={(e) => {
						e.preventDefault()
						e.dataTransfer.dropEffect = 'move'
						setOverCol('closed')
					}}
					onDragLeave={() => {
						if (overCol === 'closed') setOverCol(null)
					}}
					onDrop={(e) => void onDrop(e, closedCol)}
				>
					<header className="mb-2 flex flex-wrap items-end justify-between gap-2 px-0.5">
						<div>
							<div className="flex items-center gap-1.5">
								<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${closedCol.dotClass}`} />
								<h2 className="text-xs font-semibold text-ink">{t("Closed")}</h2>
								<span className="tabular inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-paper px-1.5 text-[10px] font-semibold text-ink/55">
									{closedList.length}
								</span>
							</div>
							<p className="mt-1 text-[10px] text-ink/40">{columnHint('closed')}</p>
						</div>
					</header>
					{closedList.length === 0 ? (
						<div className="rounded-lg border border-dashed border-surface-line bg-paper/60 px-3 py-4 text-center text-[11px] text-ink/35">
							{t("No cancelled or no-show visits — drop here to close a card")}
						</div>
					) : (
						<div className="flex gap-2 overflow-x-auto pb-1">
							{closedList.map((row) => (
								<VisitCard key={row.name} row={row} colId="closed" compact {...cardProps} />
							))}
						</div>
					)}
				</section>
			) : null}
		</div>
	)
}

type GlanceProps = {
	rows: ReceptionRow[]
	active?: BoardStatusFilter
	onFilter?: (next: BoardStatusFilter) => void
}

export function QueueGlance({ rows, active = null, onFilter }: GlanceProps) {
	const booked = rows.filter((r) => r.queue_status === 'Booked').length
	const waiting = rows.filter((r) => r.queue_status === 'Waiting').length
	const inside = rows.filter((r) => r.queue_status === 'Inside').length
	const done = rows.filter((r) => r.queue_status === 'Done').length
	const closed = rows.filter((r) => ['Cancelled', 'No-show'].includes(String(r.queue_status))).length

	const tiles: Array<{
		key: BoardStatusFilter
		label: string
		count: number
		countClass: string
		labelClass: string
	}> = [
		{ key: 'Booked', label: t("Arriving"), count: booked, countClass: 'text-brand', labelClass: 'text-brand/75' },
		{ key: 'Waiting', label: t("Waiting"), count: waiting, countClass: 'text-accent', labelClass: 'text-accent/75' },
		{ key: 'Inside', label: t("In session"), count: inside, countClass: 'text-brand-deep', labelClass: 'text-brand-deep/75' },
		{ key: 'Done', label: t("Checkout"), count: done, countClass: 'text-success', labelClass: 'text-success/75' },
		{ key: 'closed', label: t("Closed"), count: closed, countClass: 'text-ink/70', labelClass: 'text-ink/45' },
	]

	function toggle(key: BoardStatusFilter) {
		if (!onFilter || !key) return
		onFilter(active === key ? null : key)
	}

	return (
		<div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
			{tiles.map((tile) => {
				const isActive = active === tile.key
				const clickable = Boolean(onFilter)
				const Tag = clickable ? 'button' : 'div'
				return (
					<Tag
						key={String(tile.key)}
						type={clickable ? 'button' : undefined}
						onClick={clickable ? () => toggle(tile.key) : undefined}
						className={`nb-stat ${isActive ? 'nb-stat-active' : ''} ${clickable ? 'hover:border-brand/25' : ''}`}
					>
						<p className={`tabular text-lg font-bold ${tile.countClass}`}>{tile.count}</p>
						<p className={`text-xs ${tile.labelClass}`}>{tile.label}</p>
					</Tag>
				)
			})}
		</div>
	)
}
