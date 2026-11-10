import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeGetDocList, useFrappePostCall } from '@/lib/frappe'
import type { PatientSearchHit } from '@/lib/types'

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
	national_id?: string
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
	return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function PatientsPage() {
	const [query, setQuery] = useState('')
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
			'national_id',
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
		const t = window.setTimeout(() => {
			void searchPatients({ query, limit: 24 })
				.then((res) => setHits(unwrapMessage<PatientSearchHit[]>(res) || []))
				.catch((e) => setSearchError(errMessage(e)))
		}, 250)
		return () => window.clearTimeout(t)
	}, [query, searchPatients])

	const baseList: PatientCard[] = useMemo(() => {
		if (hits) {
			return hits.map((h) => {
				const full = (recent || []).find((r) => r.name === h.name)
				return {
					name: h.name,
					patient_name: h.patient_name || full?.patient_name,
					mobile: h.mobile || full?.mobile,
					national_id: h.national_id || full?.national_id,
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
			const dup = unwrapMessage<{ matches?: { exact?: unknown[]; national_id?: unknown[]; mobile?: unknown[] } }>(
				await checkDuplicates({
					mobile,
					patient_name: firstName,
				})
			)
			const matches = dup?.matches || {}
			const hitCount = (matches.exact?.length || 0) + (matches.national_id?.length || 0) + (matches.mobile?.length || 0)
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
			if (name) window.location.href = `/frontend/patients/${name}`
		} catch (e) {
			setCreateError(errMessage(e))
		} finally {
			setCreating(false)
		}
	}

	const filters: Array<{ key: FilterKey; label: string; count: number }> = [
		{ key: 'all', label: 'All', count: counts.all },
		{ key: 'active', label: 'Active', count: counts.active },
		{ key: 'insured', label: 'Insured', count: counts.insured },
		{ key: 'family', label: 'Family', count: counts.family },
	]

	return (
		<div>
			<PageHeader
				eyebrow="Registry"
				title="Patients"
				subtitle={`${counts.active} active · search by name, phone, or national ID`}
				actions={
					<button type="button" className="nb-btn-primary" onClick={() => setOpenCreate(true)}>
						+ New patient
					</button>
				}
			/>

			<div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
				<input
					className="nb-input max-w-xl"
					placeholder="Search name / phone / NID…"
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
							className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition ${
								filter === f.key ? 'bg-brand text-white' : 'bg-white text-ink/70 shadow-sm hover:bg-surface-muted'
							}`}
						>
							{f.label}
							<span
								className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] ${
									filter === f.key ? 'bg-white/20 text-white' : 'bg-surface-muted text-ink/55'
								}`}
							>
								{f.count}
							</span>
						</button>
					))}
				</div>
			</div>

			{searchError ? <ErrorBlock message={searchError} /> : null}
			{isLoading && !hits ? <LoadingBlock /> : null}
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{!isLoading && !list.length ? (
				<EmptyState title="No patients found" body="Try another search or register a new patient." />
			) : null}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
				{list.map((p) => {
					const age = ageFromDob(p.dob)
					const active = (p.status || 'Active') === 'Active'
					return (
						<article
							key={p.name}
							className="flex flex-col rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_6px_18px_rgba(33,37,41,0.06)]"
						>
							<div className="flex items-start gap-3">
								<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand/10 text-sm font-bold text-brand">
									{initials(p.patient_name)}
								</div>
								<div className="min-w-0 flex-1">
									<Link to={`/patients/${p.name}`} className="block truncate text-[15px] font-semibold text-ink hover:text-brand">
										{p.patient_name || p.name}
									</Link>
									<p className="mt-0.5 truncate text-xs text-ink/45">{p.mobile || 'No mobile'}</p>
								</div>
								<span
									className={`nb-chip shrink-0 rounded-full px-2 py-0.5 text-[10px] ${
										active ? 'bg-[#e7f6f2] text-queue-done' : 'bg-surface-muted text-ink/50'
									}`}
								>
									<span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${active ? 'bg-queue-done' : 'bg-ink/30'}`} />
									{p.status || 'Active'}
								</span>
							</div>

							<div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#f6f8f9] px-3 py-2.5">
								<div>
									<p className="text-[10px] uppercase tracking-wide text-ink/40">Sex / age</p>
									<p className="mt-0.5 text-sm font-semibold text-ink">
										{p.sex || '—'}
										{age != null ? ` · ${age}` : ''}
									</p>
								</div>
								<div>
									<p className="text-[10px] uppercase tracking-wide text-ink/40">Insurance</p>
									<p className="mt-0.5 truncate text-sm font-semibold text-ink">
										{p.has_insurance ? p.insurance_provider || 'Yes' : 'None'}
									</p>
								</div>
								<div>
									<p className="text-[10px] uppercase tracking-wide text-ink/40">Updated</p>
									<p className="mt-0.5 text-sm font-semibold text-ink">{formatUpdated(p.modified)}</p>
								</div>
							</div>

							<div className="mt-3 flex flex-wrap gap-1.5">
								{p.clinic ? <span className="nb-chip rounded-full bg-brand/10 text-brand">{p.clinic}</span> : null}
								{p.family_account ? <span className="nb-chip rounded-full bg-brand-deep/10 text-brand-deep">Family</span> : null}
								{p.whatsapp_consent ? <span className="nb-chip rounded-full bg-accent/10 text-accent">WhatsApp</span> : null}
								{p.national_id ? <span className="nb-chip rounded-full bg-surface-muted text-ink/55">NID</span> : null}
							</div>

							<div className="mt-4 grid grid-cols-2 gap-2">
								<Link
									to={`/patients/${p.name}/timeline`}
									className="inline-flex items-center justify-center rounded-xl border border-surface-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-surface-muted"
								>
									Timeline
								</Link>
								<Link
									to={`/patients/${p.name}`}
									className="inline-flex items-center justify-center rounded-xl bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-black"
								>
									Open profile
								</Link>
							</div>
						</article>
					)
				})}
			</div>

			<Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Register patient">
				<div className="space-y-3">
					{createError ? <p className="text-sm text-accent">{createError}</p> : null}
					<input className="nb-input" placeholder="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
					<input className="nb-input" placeholder="Mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
					<select className="nb-input" value={clinic} onChange={(e) => setClinic(e.target.value)}>
						<option value="">Clinic (optional)</option>
						{(clinics || []).map((c) => (
							<option key={c.name} value={c.name}>
								{c.clinic_name || c.name}
							</option>
						))}
					</select>
					<div className="flex justify-end gap-2">
						<button type="button" className="nb-btn-ghost" onClick={() => setOpenCreate(false)}>
							Cancel
						</button>
						<button type="button" className="nb-btn-accent" disabled={!firstName || !mobile || creating} onClick={() => void onCreate()}>
							{creating ? 'Saving…' : 'Create'}
						</button>
					</div>
				</div>
			</Modal>
		</div>
	)
}
