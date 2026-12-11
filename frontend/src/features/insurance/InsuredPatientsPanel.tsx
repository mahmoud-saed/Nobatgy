import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { IconShield } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { errMessage, useFrappeGetDocList, useFrappeUpdateDoc } from '@/lib/frappe'
import { egp } from '@/lib/format'
import { coverageBadgeText, splitInsuranceCoverage } from '@/lib/insurance'
import { InsuranceCompanySelect } from './InsuranceCompanySelect'

import { t } from '@/lib/i18n'
type InsuredPatient = {
	name: string
	patient_name?: string
	mobile?: string
	status?: string
	has_insurance?: number
	insurance_provider?: string
	insurance_company?: string
	insurance_policy_number?: string
	insurance_member_id?: string
	insurance_notes?: string
	insurance_coverage_type?: string
	insurance_coverage_percent?: number
	insurance_coverage_amount?: number
	clinic?: string
}

type Draft = {
	has_insurance: number
	insurance_provider: string
	insurance_company: string
	insurance_policy_number: string
	insurance_member_id: string
	insurance_notes: string
	insurance_coverage_type: 'Percent' | 'Fixed Amount'
	insurance_coverage_percent: string
	insurance_coverage_amount: string
}

const emptyDraft = (): Draft => ({
	has_insurance: 1,
	insurance_provider: '',
	insurance_company: '',
	insurance_policy_number: '',
	insurance_member_id: '',
	insurance_notes: '',
	insurance_coverage_type: 'Percent',
	insurance_coverage_percent: '80',
	insurance_coverage_amount: '0',
})

function draftFrom(row: InsuredPatient): Draft {
	return {
		has_insurance: row.has_insurance ? 1 : 0,
		insurance_provider: row.insurance_provider || '',
		insurance_company: row.insurance_company || '',
		insurance_policy_number: row.insurance_policy_number || '',
		insurance_member_id: row.insurance_member_id || '',
		insurance_notes: row.insurance_notes || '',
		insurance_coverage_type: row.insurance_coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent',
		insurance_coverage_percent: String(row.insurance_coverage_percent ?? 80),
		insurance_coverage_amount: String(row.insurance_coverage_amount ?? 0),
	}
}

export function InsuredPatientsPanel() {
	const [params, setParams] = useSearchParams()
	const focusPatient = params.get('patient') || ''
	const [query, setQuery] = useState('')
	const [previewTotal, setPreviewTotal] = useState('300')
	const [editing, setEditing] = useState<InsuredPatient | null>(null)
	const [draft, setDraft] = useState<Draft>(emptyDraft())
	const [error, setError] = useState<string | null>(null)
	const [msg, setMsg] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)
	const [pickOpen, setPickOpen] = useState(false)
	const [pickQuery, setPickQuery] = useState('')

	const { updateDoc } = useFrappeUpdateDoc()

	const { data, isLoading, error: loadError, mutate } = useFrappeGetDocList<InsuredPatient>('Patient', {
		fields: [
			'name',
			'patient_name',
			'mobile',
			'status',
			'has_insurance',
			'insurance_provider',
			'insurance_company',
			'insurance_policy_number',
			'insurance_member_id',
			'insurance_notes',
			'insurance_coverage_type',
			'insurance_coverage_percent',
			'insurance_coverage_amount',
			'clinic',
		],
		filters: [['status', '=', 'Active']],
		orderBy: { field: 'modified', order: 'desc' },
		limit: 200,
	})

	const rows = useMemo(() => {
		const all = data || []
		const q = query.trim().toLowerCase()
		return all
			.filter((p) => !!p.has_insurance || p.name === focusPatient)
			.filter((p) => {
				if (!q) return true
				return [p.patient_name, p.mobile, p.insurance_provider, p.name, p.insurance_policy_number]
					.filter(Boolean)
					.some((v) => String(v).toLowerCase().includes(q))
			})
	}, [data, query, focusPatient])

	const candidates = useMemo(() => {
		const all = data || []
		const q = pickQuery.trim().toLowerCase()
		return all
			.filter((p) => !p.has_insurance)
			.filter((p) => {
				if (!q) return true
				return [p.patient_name, p.mobile, p.name].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
			})
			.slice(0, 12)
	}, [data, pickQuery])

	useEffect(() => {
		if (!focusPatient || !data?.length) return
		const hit = data.find((p) => p.name === focusPatient)
		if (hit) {
			setEditing(hit)
			setDraft(draftFrom({ ...hit, has_insurance: 1 }))
		}
	}, [focusPatient, data])

	function openEdit(row: InsuredPatient) {
		setEditing(row)
		setDraft(draftFrom(row.has_insurance ? row : { ...row, has_insurance: 1 }))
		setError(null)
		setMsg(null)
		setParams(row.name ? { patient: row.name } : {})
	}

	async function save() {
		if (!editing) return
		setBusy(true)
		setError(null)
		try {
			const payload = {
				has_insurance: draft.has_insurance ? 1 : 0,
				insurance_company: draft.has_insurance ? draft.insurance_company || null : null,
				insurance_policy_number: draft.insurance_policy_number.trim() || undefined,
				insurance_member_id: draft.insurance_member_id.trim() || undefined,
				insurance_notes: draft.insurance_notes.trim() || undefined,
				insurance_coverage_type: draft.insurance_coverage_type,
				insurance_coverage_percent:
					draft.insurance_coverage_type === 'Percent' ? Number(draft.insurance_coverage_percent) || 0 : 0,
				insurance_coverage_amount:
					draft.insurance_coverage_type === 'Fixed Amount' ? Number(draft.insurance_coverage_amount) || 0 : 0,
			}
			if (payload.has_insurance && !payload.insurance_company) {
				setError(t('Choose the insurance company'))
				setBusy(false)
				return
			}
			await updateDoc('Patient', editing.name, payload)
			setMsg(t("Insurance saved"))
			await mutate()
			if (!payload.has_insurance) {
				setEditing(null)
				setParams({})
			}
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	const preview = splitInsuranceCoverage(Number(previewTotal) || 0, {
		has_insurance: draft.has_insurance,
		insurance_coverage_type: draft.insurance_coverage_type,
		insurance_coverage_percent: draft.insurance_coverage_percent,
		insurance_coverage_amount: draft.insurance_coverage_amount,
	})

	return (
		<div>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<p className="text-sm text-ink/60">{t("Set how much of each visit the insurer covers — by percent or fixed amount.")}</p>
				<button type="button" className="nb-btn-primary" onClick={() => setPickOpen(true)}>
					<IconShield size={16} />
					{t("Add insurance to patient")}
				</button>
			</div>

			{msg ? <div className="mb-3 nb-alert-success">{msg}</div> : null}
			{error ? (
				<div className="mb-3">
					<ErrorBlock message={error} />
				</div>
			) : null}
			{loadError ? <ErrorBlock message={errMessage(loadError)} /> : null}
			{isLoading ? <LoadingBlock label={t("Loading insurance…")} /> : null}

			{!isLoading ? (
				<div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
					<section className="nb-panel p-4">
						<input
							className="nb-input mb-3"
							placeholder={t("Search insured patients / provider / policy")}
							value={query}
							onChange={(e) => setQuery(e.target.value)}
						/>
						{rows.length === 0 ? (
							<EmptyState
								title={t("No insured patients yet")}
								body={t("Add insurance for a patient to track coverage of visit totals.")}
							/>
						) : (
							<ul className="divide-y divide-surface-line">
								{rows.map((row) => {
									const badge = coverageBadgeText(row)
									const active = editing?.name === row.name
									return (
										<li key={row.name}>
											<button
												type="button"
												className={`flex w-full items-start justify-between gap-3 px-2 py-3 text-start transition hover:bg-surface-muted ${
													active ? 'bg-surface-muted' : ''
												}`}
												onClick={() => openEdit(row)}
											>
												<div>
													<p className="font-semibold text-ink">{row.patient_name || row.name}</p>
													<p className="text-sm text-ink/55">
														{row.insurance_provider || t("No provider")} · {row.mobile || '—'}
													</p>
												</div>
												{badge ? <SoftBadge tone="muted">{badge}</SoftBadge> : <SoftBadge>{t("Not insured")}</SoftBadge>}
											</button>
										</li>
									)
								})}
							</ul>
						)}
					</section>

					<section className="nb-panel p-5">
						{!editing ? (
							<EmptyState title={t("Select a patient")} body={t("Choose someone on the left, or add insurance to a new patient.")} />
						) : (
							<div className="space-y-4">
								<div className="flex items-start justify-between gap-2">
									<div>
										<p className="nb-label">{t("Editing")}</p>
										<p className="text-lg font-semibold text-brand">{editing.patient_name || editing.name}</p>
										<Link className="text-sm text-accent hover:underline" to={`/patients/${editing.name}`}>
											{t("Open profile")}
										</Link>
									</div>
									<label className="flex items-center gap-2 text-sm">
										<input
											type="checkbox"
											checked={!!draft.has_insurance}
											onChange={(e) => setDraft({ ...draft, has_insurance: e.target.checked ? 1 : 0 })}
										/>
										{t("Has insurance")}
									</label>
								</div>

								<div className="grid gap-3 sm:grid-cols-2">
									<label className="block text-sm sm:col-span-2">
										<span className="nb-label mb-1 block">{t("Insurance company")}</span>
										<InsuranceCompanySelect
											value={draft.insurance_company}
											disabled={!draft.has_insurance}
											onChange={(c) =>
												setDraft({
													...draft,
													insurance_company: c?.name || '',
													insurance_provider: c?.company_name || '',
													...(c
														? {
																insurance_coverage_type: c.coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent',
																insurance_coverage_percent: String(c.coverage_percent ?? 80),
																insurance_coverage_amount: String(c.coverage_amount ?? 0),
															}
														: {}),
												})
											}
										/>
									</label>
									<label className="block text-sm">
										<span className="nb-label mb-1 block">{t("Policy number")}</span>
										<input
											className="nb-input"
											value={draft.insurance_policy_number}
											onChange={(e) => setDraft({ ...draft, insurance_policy_number: e.target.value })}
											disabled={!draft.has_insurance}
										/>
									</label>
									<label className="block text-sm">
										<span className="nb-label mb-1 block">{t("Member ID")}</span>
										<input
											className="nb-input"
											value={draft.insurance_member_id}
											onChange={(e) => setDraft({ ...draft, insurance_member_id: e.target.value })}
											disabled={!draft.has_insurance}
										/>
									</label>
									<label className="block text-sm sm:col-span-2">
										<span className="nb-label mb-1 block">{t("Coverage of visit total")}</span>
										<select
											className="nb-input"
											value={draft.insurance_coverage_type}
											onChange={(e) =>
												setDraft({
													...draft,
													insurance_coverage_type: e.target.value as Draft['insurance_coverage_type'],
												})
											}
											disabled={!draft.has_insurance}
										>
											<option value="Percent">{t("Percent of total")}</option>
											<option value="Fixed Amount">{t("Fixed amount")}</option>
										</select>
									</label>
									{draft.insurance_coverage_type === 'Percent' ? (
										<label className="block text-sm sm:col-span-2">
											<span className="nb-label mb-1 block">{t("Insurance covers %")}</span>
											<input
												className="nb-input tabular"
												type="number"
												min={0}
												max={100}
												value={draft.insurance_coverage_percent}
												onChange={(e) => setDraft({ ...draft, insurance_coverage_percent: e.target.value })}
												disabled={!draft.has_insurance}
											/>
										</label>
									) : (
										<label className="block text-sm sm:col-span-2">
											<span className="nb-label mb-1 block">{t("Insurance covers (EGP)")}</span>
											<input
												className="nb-input tabular"
												type="number"
												min={0}
												value={draft.insurance_coverage_amount}
												onChange={(e) => setDraft({ ...draft, insurance_coverage_amount: e.target.value })}
												disabled={!draft.has_insurance}
											/>
										</label>
									)}
									<label className="block text-sm sm:col-span-2">
										<span className="nb-label mb-1 block">{t("Notes")}</span>
										<textarea
											className="nb-input min-h-[72px]"
											value={draft.insurance_notes}
											onChange={(e) => setDraft({ ...draft, insurance_notes: e.target.value })}
											disabled={!draft.has_insurance}
										/>
									</label>
								</div>

								<div className="rounded-xl border border-surface-line bg-surface-muted/50 p-4">
									<div className="mb-2 flex flex-wrap items-end justify-between gap-2">
										<p className="text-sm font-semibold text-brand">{t("Coverage preview")}</p>
										<label className="flex items-center gap-2 text-xs text-ink/55">
											{t("Visit total")}
											<input
												className="nb-input !w-24 !py-1 tabular"
												type="number"
												min={0}
												value={previewTotal}
												onChange={(e) => setPreviewTotal(e.target.value)}
											/>
										</label>
									</div>
									<div className="mb-2 h-3 overflow-hidden rounded-full bg-paper">
										<div
											className="h-full rounded-full bg-success transition-all duration-300"
											style={{ width: `${Math.min(100, preview.coveredPct)}%` }}
										/>
									</div>
									<div className="grid gap-1 text-sm sm:grid-cols-3">
										<div>
											<p className="nb-label">{t("Visit")}</p>
											<p className="tabular font-semibold">{egp(preview.total)}</p>
										</div>
										<div>
											<p className="nb-label">{t("Insurance pays")}</p>
											<p className="tabular font-semibold text-success">{egp(preview.covered)}</p>
										</div>
										<div>
											<p className="nb-label">{t("Patient pays")}</p>
											<p className="tabular font-semibold">{egp(preview.patientPays)}</p>
										</div>
									</div>
									<p className="mt-2 text-xs text-ink/55">{preview.label}</p>
								</div>

								<div className="flex flex-wrap justify-end gap-2">
									<button
										type="button"
										className="nb-btn-ghost"
										onClick={() => {
											setEditing(null)
											setParams({})
										}}
									>
										{t("Close")}
									</button>
									<button type="button" className="nb-btn-primary" disabled={busy} onClick={() => void save()}>
										{busy ? t("Saving…") : t("Save insurance")}
									</button>
								</div>
							</div>
						)}
					</section>
				</div>
			) : null}

			<Modal
				open={pickOpen}
				onClose={() => setPickOpen(false)}
				title={t("Add insurance to patient")}
				footer={
					<button type="button" className="nb-btn-ghost" onClick={() => setPickOpen(false)}>
						{t("Cancel")}
					</button>
				}
			>
				<input
					className="nb-input mb-3"
					placeholder={t("Search uninsured patients")}
					value={pickQuery}
					onChange={(e) => setPickQuery(e.target.value)}
				/>
				{candidates.length === 0 ? (
					<p className="text-sm text-ink/55">{t("No uninsured active patients match.")}</p>
				) : (
					<ul className="max-h-64 divide-y divide-surface-line overflow-auto rounded-lg border border-surface-line">
						{candidates.map((row) => (
							<li key={row.name}>
								<button
									type="button"
									className="flex w-full flex-col items-start px-3 py-2 text-start hover:bg-surface-muted"
									onClick={() => {
										setPickOpen(false)
										openEdit({ ...row, has_insurance: 1 })
									}}
								>
									<span className="font-medium">{row.patient_name || row.name}</span>
									<span className="text-xs text-ink/55">{row.mobile || row.name}</span>
								</button>
							</li>
						))}
					</ul>
				)}
			</Modal>
		</div>
	)
}
