import { useEffect, useState } from 'react'
import { IconPencil, IconPlus, IconRx, IconSearch } from '@/components/ui/Icons'
import { Section, Segmented, useToast } from '@/components/ui/kit'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { num } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { MedicineFormModal, type MedicineRecord } from './MedicineFormModal'

type Scope = 'clinic' | 'catalogue'
const PAGE = 50

export function MedicinesPage() {
	const toast = useToast()
	const [scope, setScope] = useState<Scope>('clinic')
	const [query, setQuery] = useState('')
	const [debounced, setDebounced] = useState('')
	const [page, setPage] = useState(0)
	const [editing, setEditing] = useState<MedicineRecord | 'new' | null>(null)

	useEffect(() => {
		const id = window.setTimeout(() => {
			setDebounced(query.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(id)
	}, [query])

	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: { rows: MedicineRecord[]; total: number } }>(
		'nobatgy.api.medicine.list_medicines',
		{ scope, query: debounced || undefined, start: page * PAGE, page_length: PAGE },
		`medicines-${scope}-${debounced}-${page}`
	)
	const res = unwrapMessage<{ rows: MedicineRecord[]; total: number }>(data)
	const rows = res?.rows || []
	const total = res?.total || 0

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Medicines')}
				subtitle={t('Your clinic’s own medicines with default dosages, plus the national catalogue of 6,000+ Egyptian medicines.')}
				actions={
					<button type="button" className="nb-btn-accent" onClick={() => setEditing('new')}>
						<IconPlus size={16} />
						{t('New medicine')}
					</button>
				}
			/>

			<div className="nb-panel flex flex-wrap items-center gap-3 px-4 py-3">
				<Segmented<Scope>
					value={scope}
					onChange={(v) => {
						setScope(v)
						setPage(0)
					}}
					options={[
						{ value: 'clinic', label: t('Clinic medicines') },
						{ value: 'catalogue', label: t('National catalogue') },
					]}
				/>
				<div className="relative min-w-[16rem] flex-1">
					<IconSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/40" />
					<input className="nb-input ps-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search by trade name, active ingredient or category')} />
				</div>
				<span className="text-xs text-ink/50">{t('{n} medicines', { n: num(total) })}</span>
			</div>

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading && !res ? <LoadingBlock /> : null}

			{res && !rows.length ? (
				<EmptyState
					title={scope === 'clinic' ? t('No clinic medicines yet') : t('No medicines match your search')}
					body={scope === 'clinic' ? t('Add medicines that are missing from the catalogue, with their usual dosage.') : undefined}
				/>
			) : null}

			{rows.length ? (
				<Section padded={false}>
					<div className="overflow-x-auto">
						<table className="nb-table">
							<thead>
								<tr>
									<th>{t('Medicine')}</th>
									<th>{t('Active ingredient')}</th>
									<th>{t('Form')}</th>
									<th>{t('Category')}</th>
									<th>{t('Default dosage')}</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{rows.map((m) => (
									<tr key={m.name} className={m.is_active === 0 ? 'opacity-50' : ''}>
										<td>
											<div className="flex items-center gap-3">
												<span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
													<IconRx size={16} />
												</span>
												<div className="min-w-0">
													<p className="font-semibold" dir="auto">
														{m.brand_name} {m.strength ? <span className="font-normal text-ink/55">{m.strength}</span> : null}
													</p>
													{m.brand_name_ar ? <p className="text-xs text-ink/50" dir="rtl">{m.brand_name_ar}</p> : null}
												</div>
											</div>
										</td>
										<td className="text-ink/70" dir="auto">{m.generic_name || '—'}</td>
										<td>{m.dosage_form ? t(m.dosage_form) : '—'}</td>
										<td className="text-ink/70">{m.category || '—'}</td>
										<td className="text-xs text-ink/70">
											{[m.default_dose, m.default_frequency, m.default_duration].filter(Boolean).join(' · ') || '—'}
										</td>
										<td className="text-end">
											{scope === 'clinic' ? (
												<button type="button" className="nb-btn-ghost !px-2 !py-1" aria-label={t('Edit')} onClick={() => setEditing(m)}>
													<IconPencil size={15} />
												</button>
											) : null}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{total > PAGE ? (
						<div className="flex items-center justify-between border-t border-surface-line px-4 py-3 text-sm">
							<button type="button" className="nb-btn-ghost !py-1.5" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
								{t('Previous')}
							</button>
							<span className="text-ink/55">
								{t('Page {page} of {pages}', { page: page + 1, pages: Math.ceil(total / PAGE) })}
							</span>
							<button type="button" className="nb-btn-ghost !py-1.5" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>
								{t('Next')}
							</button>
						</div>
					) : null}
				</Section>
			) : null}

			{editing ? (
				<MedicineFormModal
					open
					medicine={editing === 'new' ? null : editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null)
						setScope('clinic')
						toast.push(t('Medicine saved'))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}
