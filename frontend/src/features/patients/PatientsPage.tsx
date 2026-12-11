import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import type { PatientSearchHit } from '@/lib/types'

import { t, intlLocale } from '@/lib/i18n'
type PatientCard = {
	name: string
	patient_name?: string
	mobile?: string
	status?: string
	sex?: string
	dob?: string
	clinic?: string
	has_insurance?: number
	insurance_provider?: string
	family_account?: string
	whatsapp_consent?: number
	modified?: string
}

type FilterKey = 'all' | 'active' | 'insured' | 'family'

function initials(name?: string) {
	if (!name) return '?'
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((p) => p[0]?.toUpperCase() || '')
		.join('')
}

function ageFromDob(dob?: string) {
	if (!dob) return null
	const d = new Date(`${dob}T00:00:00`)
	if (Number.isNaN(d.getTime())) return null
	const now = new Date()
	let age = now.getFullYear() - d.getFullYear()
	const m = now.getMonth() - d.getMonth()
	if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
	return age
}

function formatUpdated(value?: string) {
	if (!value) return '—'
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value
	return d.toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric' })
}

export function PatientsPage() {
	const [query, setQuery] = useState('')
	const navigate = useNavigate()
	const [filter, setFilter] = useState<FilterKey>('all')
	const [hits, setHits] = useState<PatientSearchHit[] | null>(null)
	const [searchError, setSearchError] = useState<string | null>(null)
	const [openCreate, setOpenCreate] = useState(false)
	const [firstName, setFirstName] = useState('')
	const [mobile, setMobile] = useState('')
	const [clinic, setClinic] = useState('')
	const [creating, setCreating] = useState(false)
	const [createError, setCreateError] = useState<string | null>(null)

	const { call: searchPatients } = useFrappePostCall('nobatgy.api.patient.search_patients')
	const { call: createPatient } = useFrappePostCall('nobatgy.api.patient.create_patient_if_needed')
	const { call: checkDuplicates } = useFrappePostCall('nobatgy.api.patient.check_duplicates')

	const { data: recent, isLoading, error, mutate } = useFrappeGetDocList<PatientCard>('Patient', {
		fields: [
			'name',
			'patient_name',
			'mobile',
			'status',
			'sex',
			'dob',
			'clinic',
			'has_insurance',
			'insurance_provider',
			'family_account',
			'whatsapp_consent',
			'modified',
		],
		orderBy: { field: 'modified', order: 'desc' },
		limit: 48,
	})

	const { data: clinics } = useFrappeGetDocList<{ name: string; clinic_name?: string }>('Clinic', {
		fields: ['name', 'clinic_name'],
		limit: 20,
	})

	useEffect(() => {
		if (!query.trim()) {
			setHits(null)
			return
		}
		const tItem = window.setTimeout(() => {
			void searchPatients({ query, limit: 24 })
				.then((res) => setHits(unwrapMessage<PatientSearchHit[]>(res) || []))
				.catch((e) => setSearchError(errMessage(e)))
		}, 250)
		return () => window.clearTimeout(tItem)
	}, [query, searchPatients])

	const baseList: PatientCard[] = useMemo(() => {
		if (hits) {
			return hits.map((h) => {
				const full = (recent || []).find((r) => r.name === h.name)
				return {
					name: h.name,
					patient_name: h.patient_name || full?.patient_name,
					mobile: h.mobile || full?.mobile,
					sex: h.sex || full?.sex,
					dob: h.dob || full?.dob,
					status: full?.status || 'Active',
					clinic: full?.clinic,
					has_insurance: full?.has_insurance,
					insurance_provider: full?.insurance_provider,
					family_account: full?.family_account,
					whatsapp_consent: full?.whatsapp_consent,
					modified: full?.modified,
				}
			})
		}
		return recent || []
	}, [hits, recent])

	const counts = useMemo(() => {
		const all = recent || []
		return {
			all: all.length,
			active: all.filter((p) => (p.status || 'Active') === 'Active').length,
			insured: all.filter((p) => !!p.has_insurance).length,
			family: all.filter((p) => !!p.family_account).length,
		}
	}, [recent])

	const list = useMemo(() => {
		return baseList.filter((p) => {
			if (filter === 'active') return (p.status || 'Active') === 'Active'
			if (filter === 'insured') return !!p.has_insurance
			if (filter === 'family') return !!p.family_account
			return true
		})
	}, [baseList, filter])

	async function onCreate() {
		setCreating(true)
		setCreateError(null)
		try {
			const dup = unwrapMessage<{ matches?: { exact?: unknown[]; mobile?: unknown[] } }>(
				await checkDuplicates({
					mobile,
					patient_name: firstName,
				})
			)
			const matches = dup?.matches || {}
			const hitCount = (matches.exact?.length || 0) + (matches.mobile?.length || 0)
			if (hitCount > 0) {
				setCreateError('Possible duplicate found — search existing patients first or confirm the mobile is unique.')
				setCreating(false)
				return
			}
			const name = unwrapMessage<string>(
				await createPatient({
					payload: { first_name: firstName, mobile, clinic: clinic || undefined },
				})
			)
			setOpenCreate(false)
			setFirstName('')
			setMobile('')
			await mutate()
			if (name) navigate(`/patients/${name}`)
		} catch (e) {
			setCreateError(errMessage(e))
		} finally {
			setCreating(false)
		}
	}

	const filters: Array<{ key: FilterKey; label: string; count: number }> = [
		{ key: 'all', label: t("All"), count: counts.all },
		{ key: 'active', label: t("Active"), count: counts.active },
		{ key: 'insured', label: t("Insured"), count: counts.insured },
		{ key: 'family', label: t("Family"), count: counts.family },
	]

	return (
		<div>
			<PageHeader
				eyebrow={t("Registry")}
				title={t("Patients")}
				subtitle={`${counts.active} active · search by name or phone`}
				actions={
					<button type="button" className="nb-btn-primary" onClick={() => setOpenCreate(true)}>
						{t("+ New patient")}
					</button>
				}
			/>

			<div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
				<input
					className="nb-input max-w-xl"
					placeholder={t("Search name / phone…")}
					value={query}
					onChange={(e) => {
						setSearchError(null)
						setQuery(e.target.value)
					}}
				/>
				<div className="flex flex-wrap gap-2">
					{filters.map((f) => (
						<button
							key={f.key}
							type="button"
							onClick={() => setFilter(f.key)}
							className={filter === f.key ? 'nb-tab-active' : 'nb-tab border border-surface-line bg-paper'}
						>
							{f.label}
							<span className="tabular ms-1 text-xs opacity-70">{f.count}</span>
						</button>
					))}
				</div>
			</div>

			{searchError ? <ErrorBlock message={searchError} /> : null}
			{isLoading && !hits ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !list.length ? (
				<EmptyState title={t("No patients found")} body={t("Try another search or register a new patient.")} />
			) : null}

			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
				{list.map((p) => {
					const age = ageFromDob(p.dob)
					const active = (p.status || 'Active') === 'Active'
					return (
						<article key={p.name} className="nb-panel flex flex-col p-4">
							<div className="flex items-start gap-3">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-sm font-bold text-brand">
									{initials(p.patient_name)}
								</div>
								<div className="min-w-0 flex-1">
									<Link to={`/patients/${p.name}`} className="block truncate text-sm font-semibold text-ink hover:text-brand">
										{p.patient_name || p.name}
									</Link>
									<p className="mt-0.5 truncate text-xs text-ink/45">{p.mobile || t("No mobile")}</p>
								</div>
								<span className={`nb-chip shrink-0 ${active ? 'bg-success-surface text-success-text' : 'bg-surface-muted text-ink/50'}`}>
									{t(p.status || 'Active')}
								</span>
							</div>

							<div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-surface-muted px-3 py-2.5">
								<div>
									<p className="nb-label">{t("Sex / age")}</p>
									<p className="mt-0.5 text-sm font-semibold text-ink">
										{p.sex || '—'}
										{age != null ? ` · ${age}` : ''}
									</p>
								</div>
								<div>
									<p className="nb-label">{t("Insurance")}</p>
									<p className="mt-0.5 truncate text-sm font-semibold text-ink">
										{p.has_insurance ? p.insurance_provider || t("Yes") : t("None")}
									</p>
								</div>
								<div>
									<p className="nb-label">{t("Updated")}</p>
									<p className="mt-0.5 text-sm font-semibold text-ink">{formatUpdated(p.modified)}</p>
								</div>
							</div>

							<div className="mt-3 flex flex-wrap gap-1.5">
								{p.clinic ? <span className="nb-chip bg-brand/10 text-brand">{p.clinic}</span> : null}
								{p.family_account ? <span className="nb-chip bg-info-surface text-info-text">{t("Family")}</span> : null}
								{p.whatsapp_consent ? <span className="nb-chip bg-warning-surface text-warning-text">{t("WhatsApp")}</span> : null}
							</div>

							<div className="mt-4 grid grid-cols-2 gap-2">
								<Link to={`/patients/${p.name}/timeline`} className="nb-btn-ghost !py-2 text-xs">
									{t("Timeline")}
								</Link>
								<Link to={`/patients/${p.name}`} className="nb-btn-primary !py-2 text-xs">
									{t("Open profile")}
								</Link>
							</div>
						</article>
					)
				})}
			</div>

			<Modal
				open={openCreate}
				onClose={() => setOpenCreate(false)}
				title={t("Register patient")}
				footer={
					<div className="flex justify-end gap-2">
						<button type="button" className="nb-btn-ghost" onClick={() => setOpenCreate(false)}>
							{t("Cancel")}
						</button>
						<button type="button" className="nb-btn-accent" disabled={!firstName || !mobile || creating} onClick={() => void onCreate()}>
							{creating ? t("Saving…") : t("Create")}
						</button>
					</div>
				}
			>
				<div className="space-y-3">
					{createError ? <div className="nb-alert-error">{createError}</div> : null}
					<input className="nb-input" placeholder={t("First name")} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
					<input className="nb-input" placeholder={t("Mobile")} value={mobile} onChange={(e) => setMobile(e.target.value)} />
					<select className="nb-input" value={clinic} onChange={(e) => setClinic(e.target.value)}>
						<option value="">{t("Clinic (optional)")}</option>
						{(clinics || []).map((c) => (
							<option key={c.name} value={c.name}>
								{c.clinic_name || c.name}
							</option>
						))}
					</select>
				</div>
			</Modal>
		</div>
	)
}
