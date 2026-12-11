import { useMemo, useState } from 'react'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import type { PatientInvestigationRow } from '@/lib/types'

import { t } from '@/lib/i18n'
const CATEGORIES = ['Laboratory', 'Radiology', 'Pathology', 'Other'] as const

export function InvestigationsPanel({ patientId }: { patientId: string }) {
	const [category, setCategory] = useState<string | null>(null)

	const { data: raw, isLoading, error } = useFrappeGetCall<
		PatientInvestigationRow[] | { message: PatientInvestigationRow[] }
	>(
		'nobatgy.api.clinical.list_patient_investigations',
		patientId ? { patient: patientId, limit: 50, ...(category ? { category } : {}) } : undefined,
		patientId ? `investigations-${patientId}-${category || 'all'}` : null,
		{ revalidateOnFocus: false }
	)
	const rows = unwrapMessage<PatientInvestigationRow[]>(raw) || []

	const chips = useMemo(
		() => [{ id: null as string | null, label: t("All") }, ...CATEGORIES.map((c) => ({ id: c as string | null, label: c }))],
		[]
	)

	return (
		<div>
			<div className="mb-3 flex flex-wrap gap-1.5">
				{chips.map((chip) => {
					const active = category === chip.id
					return (
						<button
							key={chip.label}
							type="button"
							onClick={() => setCategory(chip.id)}
							className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
								active ? 'bg-brand text-white' : 'bg-surface-muted text-ink/70 hover:bg-brand/10 hover:text-brand'
							}`}
						>
							{chip.label}
						</button>
					)
				})}
			</div>

			{isLoading ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !error && !rows.length ? (
				<EmptyState
					title={category ? `No ${category.toLowerCase()} files` : t("No investigations yet")}
					body={category ? t("Try another category or clear the filter.") : t("Uploads and clinic files for this patient will show here.")}
				/>
			) : null}

			{!isLoading && rows.length ? (
				<ul className="space-y-2">
					{rows.map((row) => {
						const href = row.file_url || row.attach || null
						const inner = (
							<>
								<div className="flex flex-wrap items-center gap-2">
									<p className="font-semibold text-brand-deep">{row.title || row.name}</p>
									{row.category ? <SoftBadge>{row.category}</SoftBadge> : null}
									{row.source ? <SoftBadge tone="muted">{row.source}</SoftBadge> : null}
								</div>
								<p className="mt-1 text-xs text-ink/55">{row.uploaded_on || '—'}</p>
								{row.notes ? <p className="mt-1 text-sm text-ink/70">{row.notes}</p> : null}
								{href ? <p className="mt-1 text-xs font-medium text-accent">{t("Open / preview")}</p> : null}
							</>
						)
						return (
							<li key={row.name}>
								{href ? (
									<a
										href={href}
										target="_blank"
										rel="noreferrer"
										className="nb-panel block px-4 py-3 transition hover:border-brand/30"
									>
										{inner}
									</a>
								) : (
									<div className="nb-panel px-4 py-3">{inner}</div>
								)}
							</li>
						)
					})}
				</ul>
			) : null}
		</div>
	)
}
