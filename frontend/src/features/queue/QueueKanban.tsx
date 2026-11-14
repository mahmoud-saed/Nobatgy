import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { egp } from '@/lib/format'
import { canResendBookingWhatsApp, type BoardStatusFilter, type QueueStatus, type ReceptionRow } from '@/lib/types'

export type KanbanColumn = {
	id: string
	title: string
	statuses: string[]
	dropStatus: QueueStatus
	dotClass: string
}

export const FRONT_DESK_COLUMNS: KanbanColumn[] = [
	{ id: 'arriving', title: 'Arriving soon', statuses: ['Booked'], dropStatus: 'Booked', dotClass: 'bg-queue-booked' },
	{ id: 'waiting', title: 'Waiting', statuses: ['Waiting'], dropStatus: 'Waiting', dotClass: 'bg-queue-waiting' },
	{ id: 'inside', title: 'In session', statuses: ['Inside'], dropStatus: 'Inside', dotClass: 'bg-queue-inside' },
	{ id: 'done', title: 'Checkout', statuses: ['Done'], dropStatus: 'Done', dotClass: 'bg-queue-done' },
	{ id: 'closed', title: 'Cancelled / No-show', statuses: ['Cancelled', 'No-show'], dropStatus: 'Cancelled', dotClass: 'bg-queue-closed' },
]

export function columnIdsForBoard(showClosed: boolean, statusFilter: BoardStatusFilter): string[] {
	if (statusFilter === 'Booked') return ['arriving']
	if (statusFilter === 'Waiting') return ['waiting']
	if (statusFilter === 'Inside') return ['inside']
	if (statusFilter === 'Done') return ['done']
	if (statusFilter === 'closed') return ['closed']
	return showClosed
		? ['arriving', 'waiting', 'inside', 'done', 'closed']
		: ['arriving', 'waiting', 'inside', 'done']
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
	if (!value) return '—'
	const m = String(value).match(/^(\d{1,2}):(\d{2})/)
	if (!m) return String(value)
	let h = Number(m[1])
	const min = m[2]
	const ampm = h >= 12 ? 'PM' : 'AM'
	h = h % 12 || 12
	return `${h}:${min} ${ampm}`
}

function paymentChip(row: ReceptionRow): { label: string; className: string } | null {
	const status = String(row.payment_status || 'Unpaid')
	if (status === 'Paid') {
		return { label: `Paid ${egp(row.amount_due ?? row.consultation_price)}`, className: 'bg-[#e7f6f2] text-queue-done' }
	}
	if (status === 'Partial') {
		const remaining = Math.max(0, Number(row.amount_due || 0) - Number(row.amount_paid || 0))
		return { label: `Partial · ${egp(remaining)} left`, className: 'bg-[#fff1e8] text-accent' }
	}
	return {
		label: `Unpaid ${egp(row.amount_due ?? row.consultation_price)}`,
		className: 'bg-[#fff1e8] text-accent',
	}
}

function whatsappChip(row: ReceptionRow): { label: string; className: string } | null {
	const conf = row.patient_confirmation
	if (conf === 'Confirmed') return { label: 'WA confirmed', className: 'bg-[#e7f6f2] text-queue-done' }
	if (conf === 'Cancelled by Patient') return { label: 'WA cancelled', className: 'bg-[#fff1e8] text-accent' }
	if (row.last_wa_status === 'Failed') return { label: 'WA failed', className: 'bg-[#fff1e8] text-accent' }
	if (conf === 'Pending' && row.last_wa_status) {
		return { label: `WA ${String(row.last_wa_status).toLowerCase()}`, className: 'bg-[#eef3f5] text-brand' }
	}
	return null
}

function dropTargetFor(column: KanbanColumn, rowStatus: string): QueueStatus {
	if (column.id === 'closed') return rowStatus === 'No-show' ? 'No-show' : 'Cancelled'
	return column.dropStatus
}

function primaryAction(colId: string): { label: string; next: QueueStatus } | null {
	if (colId === 'arriving') return { label: 'Check in', next: 'Waiting' }
	if (colId === 'waiting') return { label: 'Start session', next: 'Inside' }
	if (colId === 'inside') return { label: 'Finish visit', next: 'Done' }
	return null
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

	useEffect(() => {
		if (!open) return
		const onDoc = (e: MouseEvent) => {
			if (!ref.current?.contains(e.target as Node)) setOpen(false)
		}
		document.addEventListener('mousedown', onDoc)
		return () => document.removeEventListener('mousedown', onDoc)
	}, [open])

	return (
		<div className="relative shrink-0" ref={ref} onMouseDown={(e) => e.stopPropagation()}>
			<button
				type="button"
				className="flex h-7 w-7 items-center justify-center rounded-full text-ink/30 hover:bg-[#f2f2f2] hover:text-ink"
				aria-label="More actions"
				onClick={() => setOpen((v) => !v)}
			>
				⋯
			</button>
			{open ? (
				<div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-surface-line bg-paper shadow-soft">
					<Link to={`/appointments/${row.name}`} className="block px-3 py-2 text-sm hover:bg-surface-muted" onClick={() => setOpen(false)}>
						Open appointment
					</Link>
					<Link to={`/patients/${row.patient}`} className="block px-3 py-2 text-sm hover:bg-surface-muted" onClick={() => setOpen(false)}>
						Patient profile
					</Link>
					{onEdit ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onEdit(row)
								setOpen(false)
							}}
						>
							Edit
						</button>
					) : null}
					{onOpenPayment ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onOpenPayment(row)
								setOpen(false)
							}}
						>
							Payment…
						</button>
					) : null}
					{onPayment && row.payment_status !== 'Paid' ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onPayment(row.name, 'Paid')
								setOpen(false)
							}}
						>
							Mark paid
						</button>
					) : null}
					{onQueueLink ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onQueueLink(row.name)
								setOpen(false)
							}}
						>
							Copy queue link
						</button>
					) : null}
					{onResendWhatsApp && canResendBookingWhatsApp(row) ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onResendWhatsApp(row.name)
								setOpen(false)
							}}
						>
							Resend confirmation
						</button>
					) : null}
					{String(row.queue_status) === 'Booked' ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm text-accent hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onMove(row.name, 'No-show')
								setOpen(false)
							}}
						>
							Mark no-show
						</button>
					) : null}
					{['Booked', 'Waiting'].includes(String(row.queue_status)) ? (
						<button
							type="button"
							className="block w-full px-3 py-2 text-left text-sm text-ink/60 hover:bg-surface-muted disabled:opacity-50"
							disabled={busy}
							onClick={() => {
								onMove(row.name, 'Cancelled')
								setOpen(false)
							}}
						>
							Cancel visit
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
}: Props) {
	const [dragging, setDragging] = useState<string | null>(null)
	const [overCol, setOverCol] = useState<string | null>(null)
	const [activeCard, setActiveCard] = useState<string | null>(null)

	const columns = columnIds?.length
		? FRONT_DESK_COLUMNS.filter((c) => columnIds.includes(c.id))
		: FRONT_DESK_COLUMNS.filter((c) => c.id !== 'closed')

	const colCount = columns.length
	const gridClass =
		colCount <= 1
			? 'grid-cols-1'
			: colCount <= 3
				? 'grid-cols-1 sm:grid-cols-3'
				: colCount === 5
					? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-5'
					: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'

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
		await onMove(name, next)
	}

	return (
		<div className={`grid w-full gap-4 ${gridClass}`}>
			{columns.map((col) => {
				const list = rows.filter((r) => col.statuses.includes(String(r.queue_status)))
				const isOver = overCol === col.id
				const action = primaryAction(col.id)

				return (
					<section
						key={col.id}
						className={`flex min-h-[280px] min-w-0 flex-col rounded-2xl bg-[#eef1f3] p-3 transition ${isOver ? 'ring-2 ring-accent/30' : ''}`}
						onDragOver={(e) => {
							e.preventDefault()
							e.dataTransfer.dropEffect = 'move'
							setOverCol(col.id)
						}}
						onDragLeave={() => setOverCol((cur) => (cur === col.id ? null : cur))}
						onDrop={(e) => void onDrop(e, col)}
					>
						<header className="mb-3 flex items-center justify-between gap-2 px-1">
							<div className="flex min-w-0 items-center gap-2">
								<span className={`h-2 w-2 shrink-0 rounded-full ${col.dotClass}`} />
								<h2 className="truncate text-sm font-semibold text-ink">{col.title}</h2>
							</div>
							<span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-semibold text-ink/55">
								{list.length}
							</span>
						</header>

						<div className="flex flex-1 flex-col gap-2.5">
							{list.length === 0 ? (
								<div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#d9dee2] bg-white/50 px-3 py-8 text-center text-xs text-ink/35">
									Drop here
								</div>
							) : null}

							{list.map((row) => {
								const pay = paymentChip(row)
								const wa = whatsappChip(row)
								const showAction = action && (activeCard === row.name || col.id === 'waiting')
								return (
									<article
										key={row.name}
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
										onClick={() => setActiveCard((cur) => (cur === row.name ? null : row.name))}
										className={`w-full min-w-0 rounded-2xl bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_14px_rgba(33,37,41,0.06)] transition ${
											dragging === row.name ? 'opacity-40' : 'hover:shadow-[0_6px_18px_rgba(33,37,41,0.08)]'
										} cursor-grab active:cursor-grabbing`}
									>
										<div className="flex items-start gap-2.5">
											<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[11px] font-bold text-brand">
												{initials(row.patient_name)}
											</div>
											<div className="min-w-0 flex-1">
												<div className="flex items-start justify-between gap-1">
													<div className="min-w-0">
														{onPatient ? (
															<button
																type="button"
																className="block max-w-full truncate text-left text-[13px] font-semibold leading-tight text-ink hover:text-brand"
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
																className="block truncate text-[13px] font-semibold leading-tight text-ink hover:text-brand"
																onClick={(e) => e.stopPropagation()}
																onMouseDown={(e) => e.stopPropagation()}
															>
																{row.patient_name || row.patient}
															</Link>
														)}
														<p className="mt-0.5 truncate text-[11px] text-ink/45">
															Dr. {row.doctor_name || row.doctor || '—'}
															{row.queue_number ? ` · #${row.queue_number}` : ''}
														</p>
														{row.consultation_type ? (
															<p className="mt-0.5 truncate text-[11px] text-ink/40">{row.consultation_type}</p>
														) : null}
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

										<div className="mt-3 flex items-center justify-between gap-2">
											<p className="flex min-w-0 items-center gap-1 text-[11px] text-ink/50">
												<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 opacity-50">
													<circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
													<path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
												</svg>
												<span className="truncate">{formatTime(row.appointment_time)}</span>
												{row.is_walk_in ? <span className="text-brand">· Walk-in</span> : null}
											</p>
										</div>

										<div className="mt-2 flex flex-wrap gap-1.5">
											{pay ? (
												<span className={`nb-chip max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium ${pay.className}`}>
													{pay.label}
												</span>
											) : null}
											{wa ? (
												<span className={`nb-chip max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium ${wa.className}`}>
													{wa.label}
												</span>
											) : null}
											{col.id === 'closed' ? (
												<span className="nb-chip rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink/55">
													{row.queue_status}
												</span>
											) : null}
										</div>

										{showAction ? (
											<div className="mt-3" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
												<button
													type="button"
													className="w-full rounded-xl bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
													disabled={busy}
													onClick={() => void onMove(row.name, action.next)}
												>
													{action.label}
												</button>
											</div>
										) : null}
									</article>
								)
							})}
						</div>
					</section>
				)
			})}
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
		className: string
		countClass: string
		labelClass: string
	}> = [
		{ key: 'Booked', label: 'Arriving', count: booked, className: 'bg-brand/10', countClass: 'text-brand', labelClass: 'text-brand/75' },
		{ key: 'Waiting', label: 'Waiting', count: waiting, className: 'bg-accent/10', countClass: 'text-accent', labelClass: 'text-accent/75' },
		{ key: 'Inside', label: 'In session', count: inside, className: 'bg-brand-deep/10', countClass: 'text-brand-deep', labelClass: 'text-brand-deep/75' },
		{ key: 'Done', label: 'Checkout', count: done, className: 'bg-queue-done/10', countClass: 'text-queue-done', labelClass: 'text-queue-done/75' },
		{ key: 'closed', label: 'Closed', count: closed, className: 'bg-surface-muted', countClass: 'text-ink/70', labelClass: 'text-ink/45' },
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
						className={`rounded-xl px-3 py-2.5 text-left transition ${tile.className} ${
							clickable ? 'hover:brightness-[0.98]' : ''
						} ${isActive ? 'ring-2 ring-ink/20' : ''}`}
					>
						<p className={`text-lg font-bold ${tile.countClass}`}>{tile.count}</p>
						<p className={`text-[11px] ${tile.labelClass}`}>{tile.label}</p>
					</Tag>
				)
			})}
		</div>
	)
}
