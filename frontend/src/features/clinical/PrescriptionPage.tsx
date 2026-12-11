import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, SuccessBlock } from '@/components/ui/Alert'
import { SoftBadge } from '@/components/ui/Badge'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { ShareModal } from '@/features/messaging/ShareModal'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappeGetDocList, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import type { MedicineHit } from '@/lib/types'
import { dosageFor, MedicineFormModal } from '@/features/medicines/MedicineFormModal'
import { InvestigationOrders, type InvestigationOrder } from '@/features/clinical/InvestigationOrders'
import { InvestigationsPanel } from '@/features/doctor/InvestigationsPanel'
import { IconPrinter, IconRx, IconFolder } from '@/components/ui/Icons'
import { spaPath } from '@/lib/spa'

import { t } from '@/lib/i18n'
type RxItem = {
	name?: string
	medicine?: string
	medicine_name?: string
	route?: string
	dose?: string
	frequency?: string
	duration?: string
	timing?: string
	instructions?: string
}

type Rx = {
	name: string
	patient?: string
	patient_name?: string
	doctor?: string
	appointment?: string
	prescription_status?: string
	prescription_date?: string
	notes?: string
	items?: RxItem[]
	investigations?: InvestigationOrder[]
}

export function PrescriptionPage({
	prescriptionId: prescriptionIdProp,
	embedded = false,
}: {
	prescriptionId?: string
	embedded?: boolean
} = {}) {
	const { prescriptionId: paramId = '' } = useParams()
	const prescriptionId = prescriptionIdProp || paramId
	const { data, error, isLoading, mutate } = useFrappeGetDoc<Rx>('Prescription', prescriptionId)
	const { updateDoc, loading: saving } = useFrappeUpdateDoc()
	const { call: searchMedicines } = useFrappePostCall('nobatgy.api.medicine.search_medicines')
	const { call: toggleFavorite } = useFrappePostCall('nobatgy.api.medicine.toggle_favorite')
	const { call: applyTemplate } = useFrappePostCall('nobatgy.api.medicine.apply_prescription_template')
	const { data: templates } = useFrappeGetDocList<{ name: string; title?: string }>('Prescription Template', {
		fields: ['name', 'title'],
		limit: 50,
	})

	const [items, setItems] = useState<RxItem[]>([])
	const [orders, setOrders] = useState<InvestigationOrder[]>([])
	const [notes, setNotes] = useState('')
	const [query, setQuery] = useState('')
	const [hits, setHits] = useState<MedicineHit[]>([])
	const [favoritesOnly, setFavoritesOnly] = useState(false)
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [shareOpen, setShareOpen] = useState(false)
	const [newMedicineOpen, setNewMedicineOpen] = useState(false)

	useEffect(() => {
		if (!data) return
		setItems(data.items || [])
		setOrders(data.investigations || [])
		setNotes(data.notes || '')
	}, [data])

	useEffect(() => {
		const tItem = window.setTimeout(() => {
			void searchMedicines({ query: query || undefined, favorites_only: favoritesOnly ? 1 : 0, limit: 12 })
				.then((res) => setHits(unwrapMessage<MedicineHit[]>(res) || []))
				.catch(() => setHits([]))
		}, 200)
		return () => window.clearTimeout(tItem)
	}, [query, favoritesOnly, searchMedicines])

	async function save(extra?: Partial<Rx>) {
		setErr(null)
		try {
			await updateDoc('Prescription', prescriptionId, {
				notes,
				items: items.map((it) => ({
					medicine: it.medicine,
					medicine_name: it.medicine_name,
					route: it.route,
					dose: it.dose,
					frequency: it.frequency,
					duration: it.duration,
					timing: it.timing,
					instructions: it.instructions,
				})),
				investigations: orders.map((o) => ({
					investigation_type: o.investigation_type || 'Laboratory',
					test_name: o.test_name,
					urgent: o.urgent ? 1 : 0,
					notes: o.notes,
				})),
				...extra,
			})
			await mutate()
			setMsg(t("Prescription saved"))
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	function addMedicine(m: MedicineHit) {
		setItems((prev) => [
			...prev,
			{
				medicine: m.name,
				medicine_name: [m.brand_name || m.medicine_name || m.name, m.strength].filter(Boolean).join(' '),
				...dosageFor(m),
			},
		])
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <ErrorBlock message={t("Prescription not found")} />

	const approved = data.prescription_status === 'Approved'

	const actions = (
		<>
			{!embedded && data.patient ? (
				<Link className="nb-btn-ghost" to={`/patients/${data.patient}`}>
					{t("Patient")}
				</Link>
			) : null}
			<button
				type="button"
				className="nb-btn-ghost"
				disabled={saving}
				onClick={() => {
					const open = () => window.open(spaPath(`/print/rx/${encodeURIComponent(data.name)}`), '_blank', 'noopener')
					if (approved) open()
					else void save().then(open)
				}}
			>
				<IconPrinter size={16} />
				{t("Print prescription")}
			</button>
			{approved ? (
				<button type="button" className="nb-btn-accent" onClick={() => setShareOpen(true)}>
					{t("Share")}
				</button>
			) : null}
			<button type="button" className="nb-btn-primary" disabled={saving || approved} onClick={() => void save()}>
				{saving ? t("Saving…") : t("Save")}
			</button>
			{!approved ? (
				<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void save({ prescription_status: 'Approved' })}>
					{t("Approve")}
				</button>
			) : null}
		</>
	)

	return (
		<div>
			{embedded ? (
				<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
					<SoftBadge>{t(data.prescription_status || 'Draft')}</SoftBadge>
					<div className="flex flex-wrap gap-2">{actions}</div>
				</div>
			) : (
				<>
					<PageHeader
						eyebrow={t("Prescription")}
						title={data.patient_name || data.name}
						subtitle={`${data.prescription_date || ''} · ${data.doctor || ''}`}
						actions={actions}
					/>
					<div className="mb-3 flex flex-wrap items-center gap-2">
						<SoftBadge>{t(data.prescription_status || 'Draft')}</SoftBadge>
						{data.appointment ? (
							<Link className="text-sm font-semibold text-brand" to={`/appointments/${data.appointment}`}>
								{t("Open appointment")}
							</Link>
						) : null}
					</div>
				</>
			)}
			{msg ? (
				<div className="mb-3">
					<SuccessBlock message={msg} />
				</div>
			) : null}
			{err ? (
				<div className="mb-3">
					<Alert tone="error">{err}</Alert>
				</div>
			) : null}

			<div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
				<div className="space-y-4">
				<section className="nb-panel overflow-hidden">
					<header className="flex items-center justify-between gap-3 border-b border-surface-line px-4 py-3">
						<h2 className="flex items-center gap-2 font-bold text-brand">
							<span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-lg font-bold text-white" aria-hidden>
								℞
							</span>
							{t("Medicines")}
							<span className="nb-chip bg-surface-muted text-ink/60">{items.length}</span>
						</h2>
						<IconRx size={18} className="text-ink/25" />
					</header>
					<div className="divide-y divide-surface-line">
					{(items || []).length === 0 ? (
						<p className="px-4 py-6 text-sm text-ink/45">{t("No medicines yet. Add from the catalogue.")}</p>
					) : null}
					{(items || []).map((item, idx) => (
						<div key={`${item.medicine}-${idx}`} className="grid gap-2 p-4 sm:grid-cols-6">
							<div className="flex items-center justify-between gap-2 sm:col-span-6">
								<p className="flex items-center gap-2 font-semibold text-brand-deep">
									<span className="tabular inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand/10 text-xs text-brand">{idx + 1}</span>
									<span dir="auto">{item.medicine_name || item.medicine}</span>
								</p>
								{!approved ? (
									<button
										type="button"
										className="nb-btn-danger !py-1 text-xs"
										onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
									>
										{t("Remove")}
									</button>
								) : null}
							</div>
							{(
								[
									['route', 'Route'],
									['dose', 'Dose'],
									['frequency', 'Frequency'],
									['duration', 'Duration'],
									['timing', 'Timing'],
								] as const
							).map(([key, label]) => (
								<label key={key} className="text-sm sm:col-span-1">
									<span className="nb-label mb-1 block">{t(label)}</span>
									<input
										className="nb-input"
										disabled={approved}
										value={String(item[key] || '')}
										onChange={(e) =>
											setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: e.target.value } : row)))
										}
									/>
								</label>
							))}
							<label className="text-sm sm:col-span-6">
								<span className="nb-label mb-1 block">{t("Instructions")}</span>
								<input
									className="nb-input"
									disabled={approved}
									value={item.instructions || ''}
									onChange={(e) =>
										setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, instructions: e.target.value } : row)))
									}
								/>
							</label>
						</div>
					))}
					</div>
				</section>

				<section className="nb-panel overflow-hidden">
					<header className="flex items-center justify-between gap-3 border-b border-surface-line px-4 py-3">
						<h2 className="flex items-center gap-2 font-bold text-brand">
							<span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-info-surface text-info-text">
								<IconFolder size={16} />
							</span>
							{t("Requested tests & imaging")}
							<span className="nb-chip bg-surface-muted text-ink/60">{orders.length}</span>
						</h2>
					</header>
					<div className="p-4">
						<InvestigationOrders orders={orders} onChange={setOrders} disabled={approved} />
					</div>
				</section>

				<section className="nb-panel p-4">
					<label className="block">
						<span className="nb-label">{t("Advice & notes for the patient")}</span>
						<textarea className="nb-input mt-2 min-h-[80px]" disabled={approved} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("e.g. Drink plenty of fluids, rest for 3 days…")} />
					</label>
				</section>
				</div>

				<aside className="space-y-3">
					<div className="nb-panel p-4">
						<div className="mb-2 flex items-center justify-between gap-2">
							<p className="nb-label">{t("Add medicine")}</p>
							<button type="button" className="text-xs font-semibold text-accent hover:underline disabled:opacity-50" disabled={approved} onClick={() => setNewMedicineOpen(true)}>
								{t("+ New medicine")}
							</button>
						</div>
						<input className="nb-input mb-2" placeholder={t("Search catalogue")} disabled={approved} value={query} onChange={(e) => setQuery(e.target.value)} />
						<label className="mb-2 flex items-center gap-2 text-sm">
							<input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
							{t("Favorites only")}
						</label>
						<ul className="max-h-64 space-y-1 overflow-auto">
							{hits.map((m) => (
								<li key={m.name} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-muted">
									<button type="button" className="flex-1 text-start text-sm" disabled={approved} onClick={() => addMedicine(m)}>
										<span className="font-medium text-brand-deep">
											{m.brand_name || m.medicine_name || m.name}
											{m.strength ? <span className="ms-1 font-normal text-ink/55">{m.strength}</span> : null}
										</span>
										{m.generic_name ? <span className="block text-xs text-ink/45">{m.generic_name}</span> : null}
										{m.default_dose || m.last_used?.dose ? (
											<span className="block text-[11px] text-success-text">
												{[dosageFor(m).dose, dosageFor(m).frequency, dosageFor(m).duration].filter(Boolean).join(' · ')}
											</span>
										) : null}
									</button>
									<button
										type="button"
										className="text-xs font-semibold text-accent"
										onClick={() =>
											void toggleFavorite({ medicine: m.name })
												.then(() => setMsg(t("Favorite updated")))
												.catch((e) => setErr(errMessage(e)))
										}
									>
										★
									</button>
								</li>
							))}
						</ul>
						{query.trim().length >= 2 && hits.length === 0 && !approved ? (
							<div className="mt-2 rounded-lg border border-dashed border-surface-line p-3 text-center">
								<p className="text-xs text-ink/55">{t("Not in the catalogue?")}</p>
								<button type="button" className="nb-btn-accent mt-2 w-full !py-1.5 text-xs" onClick={() => setNewMedicineOpen(true)}>
									{t("Add “{name}” as a new medicine", { name: query.trim() })}
								</button>
							</div>
						) : null}
					</div>

					<div className="nb-panel p-4">
						<p className="nb-label mb-2">{t("Templates")}</p>
						<ul className="space-y-1">
							{(templates || []).map((tItem) => (
								<li key={tItem.name}>
									<button
										type="button"
										className="w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-surface-muted disabled:opacity-50"
										disabled={approved}
										onClick={() =>
											void applyTemplate({ template: tItem.name, prescription: prescriptionId })
												.then(async () => {
													await mutate()
													setMsg(t("Template applied"))
												})
												.catch((e) => setErr(errMessage(e)))
										}
									>
										{tItem.title || tItem.name}
									</button>
								</li>
							))}
						</ul>
					</div>
				</aside>
			</div>

			{data.patient ? (
				<section className="mt-6 space-y-3">
					<h2 className="flex items-center gap-2 text-base font-bold text-brand">
						<IconFolder size={17} />
						{t("Previous results & uploaded files")}
					</h2>
					<InvestigationsPanel patientId={data.patient} />
				</section>
			) : null}

			<ShareModal open={shareOpen} onClose={() => setShareOpen(false)} doctype="Prescription" name={prescriptionId} />
			{newMedicineOpen ? (
				<MedicineFormModal
					open
					initialName={query.trim()}
					onClose={() => setNewMedicineOpen(false)}
					onSaved={(m) => {
						setNewMedicineOpen(false)
						addMedicine(m)
						setQuery('')
						setMsg(t("Medicine added to the clinic catalogue and this prescription"))
					}}
				/>
			) : null}
		</div>
	)
}
