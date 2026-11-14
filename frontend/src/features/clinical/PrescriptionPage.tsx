import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { ShareModal } from '@/features/messaging/ShareModal'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappeGetDocList, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import { printUrl } from '@/lib/format'
import type { MedicineHit } from '@/lib/types'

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
	const [notes, setNotes] = useState('')
	const [query, setQuery] = useState('')
	const [hits, setHits] = useState<MedicineHit[]>([])
	const [favoritesOnly, setFavoritesOnly] = useState(false)
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [shareOpen, setShareOpen] = useState(false)

	useEffect(() => {
		if (!data) return
		setItems(data.items || [])
		setNotes(data.notes || '')
	}, [data])

	useEffect(() => {
		const t = window.setTimeout(() => {
			void searchMedicines({ query: query || undefined, favorites_only: favoritesOnly ? 1 : 0, limit: 12 })
				.then((res) => setHits(unwrapMessage<MedicineHit[]>(res) || []))
				.catch(() => setHits([]))
		}, 200)
		return () => window.clearTimeout(t)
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
				...extra,
			})
			await mutate()
			setMsg('Prescription saved')
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	function addMedicine(m: MedicineHit) {
		setItems((prev) => [
			...prev,
			{
				medicine: m.name,
				medicine_name: m.brand_name || m.medicine_name || m.name,
				route: 'Oral',
				dose: '',
				frequency: '',
				duration: '',
				timing: '',
				instructions: '',
			},
		])
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <ErrorBlock message="Prescription not found" />

	const approved = data.prescription_status === 'Approved'

	const actions = (
		<>
			{!embedded && data.patient ? (
				<Link className="nb-btn-ghost" to={`/patients/${data.patient}`}>
					Patient
				</Link>
			) : null}
			<a className="nb-btn-ghost" href={printUrl('Prescription', data.name, 'Prescription Print')} target="_blank" rel="noreferrer">
				Print
			</a>
			{approved ? (
				<button type="button" className="nb-btn-accent" onClick={() => setShareOpen(true)}>
					Share
				</button>
			) : null}
			<button type="button" className="nb-btn-primary" disabled={saving || approved} onClick={() => void save()}>
				{saving ? 'Saving…' : 'Save'}
			</button>
			{!approved ? (
				<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void save({ prescription_status: 'Approved' })}>
					Approve
				</button>
			) : null}
		</>
	)

	return (
		<div>
			{embedded ? (
				<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap items-center gap-2">
						<SoftBadge>{data.prescription_status || 'Draft'}</SoftBadge>
						<span className="text-sm text-ink/55">{data.name}</span>
					</div>
					<div className="flex flex-wrap gap-2">{actions}</div>
				</div>
			) : (
				<>
					<PageHeader
						eyebrow="Roshta"
						title={data.patient_name || data.name}
						subtitle={`${data.prescription_date || ''} · ${data.doctor || ''}`}
						actions={actions}
					/>
					<div className="mb-3 flex flex-wrap items-center gap-2">
						<SoftBadge>{data.prescription_status || 'Draft'}</SoftBadge>
						{data.appointment ? (
							<Link className="text-sm font-semibold text-brand" to={`/appointments/${data.appointment}`}>
								{data.appointment}
							</Link>
						) : null}
					</div>
				</>
			)}
			{msg ? <p className="mb-3 text-sm text-brand">{msg}</p> : null}
			{err ? <div className="mb-3"><ErrorBlock message={err} /></div> : null}

			<div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
				<section className="space-y-3">
					{(items || []).map((item, idx) => (
						<div key={`${item.medicine}-${idx}`} className="nb-panel grid gap-2 p-4 sm:grid-cols-2">
							<div className="sm:col-span-2 flex items-center justify-between gap-2">
								<p className="font-semibold text-brand-deep">{item.medicine_name || item.medicine}</p>
								{!approved ? (
									<button
										type="button"
										className="nb-btn-danger !py-1 text-xs"
										onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
									>
										Remove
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
								<label key={key} className="text-sm">
									<span className="mb-1 block text-xs font-semibold text-ink/55">{label}</span>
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
							<label className="text-sm sm:col-span-2">
								<span className="mb-1 block text-xs font-semibold text-ink/55">How to take / instructions</span>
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
					<label className="nb-panel block p-4">
						<span className="nb-label">Notes</span>
						<textarea className="nb-input mt-2" disabled={approved} value={notes} onChange={(e) => setNotes(e.target.value)} />
					</label>
				</section>

				<aside className="space-y-3">
					<div className="nb-panel p-4">
						<p className="nb-label mb-2">Add medicine</p>
						<input className="nb-input mb-2" placeholder="Search catalogue" disabled={approved} value={query} onChange={(e) => setQuery(e.target.value)} />
						<label className="mb-2 flex items-center gap-2 text-sm">
							<input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
							Favorites only
						</label>
						<ul className="max-h-64 space-y-1 overflow-auto">
							{hits.map((m) => (
								<li key={m.name} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-muted">
									<button type="button" className="flex-1 text-left text-sm" disabled={approved} onClick={() => addMedicine(m)}>
										<span className="font-medium text-brand-deep">{m.brand_name || m.medicine_name || m.name}</span>
										{m.generic_name ? <span className="block text-xs text-ink/45">{m.generic_name}</span> : null}
									</button>
									<button
										type="button"
										className="text-xs font-semibold text-accent"
										onClick={() =>
											void toggleFavorite({ medicine: m.name })
												.then(() => setMsg('Favorite updated'))
												.catch((e) => setErr(errMessage(e)))
										}
									>
										★
									</button>
								</li>
							))}
						</ul>
					</div>

					<div className="nb-panel p-4">
						<p className="nb-label mb-2">Templates</p>
						<ul className="space-y-1">
							{(templates || []).map((t) => (
								<li key={t.name}>
									<button
										type="button"
										className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
										disabled={approved}
										onClick={() =>
											void applyTemplate({ template: t.name, prescription: prescriptionId })
												.then(async () => {
													await mutate()
													setMsg('Template applied')
												})
												.catch((e) => setErr(errMessage(e)))
										}
									>
										{t.title || t.name}
									</button>
								</li>
							))}
						</ul>
					</div>
				</aside>
			</div>

			<ShareModal open={shareOpen} onClose={() => setShareOpen(false)} doctype="Prescription" name={prescriptionId} />
		</div>
	)
}
