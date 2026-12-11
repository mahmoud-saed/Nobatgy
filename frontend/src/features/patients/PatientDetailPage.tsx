import { useState, type ComponentType, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { PaymentBadge, QueueBadge } from '@/components/ui/Badge'
import {
	IconArrowLeft,
	IconClipboard,
	IconClock,
	IconCopy,
	IconDots,
	IconHeartbeat,
	IconIdCard,
	IconLock,
	IconMail,
	IconMapPin,
	IconMessage,
	IconPencil,
	IconPhone,
	IconShield,
	IconTranslate,
	IconUser,
	IconUsers,
} from './profileIcons'
import { Field, Section, Segmented, Switch, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { InvestigationsPanel } from '@/features/doctor/InvestigationsPanel'
import { InsuranceCompanySelect } from '@/features/insurance/InsuranceCompanySelect'
import { GOVERNORATES } from '@/lib/constants'
import { ageFromDob, copyText, egp, fmtDate, fmtTime, initials, num, relativeDays } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappeGetDoc, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import type { PatientReceptionAppointment } from '@/lib/types'
import { FamilyPanel } from './FamilyPanel'

type PatientPhone = { phone?: string; phone_type?: string; is_primary?: number }

type PatientDoc = {
	name: string
	patient_name?: string
	first_name?: string
	middle_name?: string
	last_name?: string
	mobile?: string
	email?: string
	sex?: string
	dob?: string
	status?: string
	blood_group?: string
	marital_status?: string
	governorate?: string
	preferred_language?: string
	whatsapp_consent?: number
	has_insurance?: number
	insurance_company?: string
	insurance_provider?: string
	insurance_policy_number?: string
	insurance_member_id?: string
	insurance_notes?: string
	insurance_coverage_type?: string
	insurance_coverage_percent?: number
	insurance_coverage_amount?: number
	family_account?: string
	medical_history_summary?: string
	phones?: PatientPhone[]
	creation?: string
}

type Summary = {
	stats: {
		total_visits?: number
		last_visit?: string | null
		next_visit?: string | null
		first_visit?: string | null
		outstanding_amount?: number
		total_paid?: number
		insurance_covered?: number
	}
	recent_appointments: (PatientReceptionAppointment & { doctor_name?: string; consultation_type_name?: string })[]
	upcoming_appointments: (PatientReceptionAppointment & { doctor_name?: string; consultation_type_name?: string })[]
}

type Draft = Partial<PatientDoc>

/* ------------------------------------------------------------------ small building blocks */

function InfoItem({ icon: Icon, label, value, ltr }: { icon: ComponentType<{ size?: number; className?: string }>; label: string; value?: ReactNode; ltr?: boolean }) {
	return (
		<div className="flex items-start gap-3 py-2.5">
			<span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-deep/70">
				<Icon size={16} />
			</span>
			<div className="min-w-0">
				<dt className="text-[11px] font-medium text-ink/50">{label}</dt>
				<dd className={`mt-0.5 break-words text-sm font-semibold text-ink ${ltr ? 'ltr-field' : ''}`}>{value || <span className="font-normal text-ink/35">—</span>}</dd>
			</div>
		</div>
	)
}

function Stat({ label, value, sub, tone = 'brand' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'brand' | 'danger' | 'success' }) {
	const color = tone === 'danger' ? 'text-danger-text' : tone === 'success' ? 'text-success-text' : 'text-brand'
	return (
		<div className="px-5 py-4">
			<p className="text-[11px] font-medium text-ink/50">{label}</p>
			<p className={`tabular mt-1 text-xl font-bold ${color}`}>{value}</p>
			{sub ? <p className="mt-0.5 text-[11px] text-ink/45">{sub}</p> : null}
		</div>
	)
}

function avatarTone(sex?: string) {
	if (sex === 'Female') return 'bg-[#f6e3ea] text-[#9b3b5a]'
	if (sex === 'Male') return 'bg-[#e1ecf4] text-[#1f4e6e]'
	return 'bg-brand/10 text-brand'
}

/* ------------------------------------------------------------------ page */

export function PatientDetailPage() {
	const { patientId = '' } = useParams()
	const toast = useToast()
	const { canAccess } = useSession()
	const { data, error, isLoading, mutate } = useFrappeGetDoc<PatientDoc>('Patient', patientId)
	const { data: sumData, mutate: mutateSummary } = useFrappeGetCall<{ message: Summary }>(
		'nobatgy.api.patient.get_patient_reception_summary',
		{ patient: patientId, limit: 20 },
		patientId ? `patient-summary-${patientId}` : null
	)
	const summary = unwrapMessage<Summary>(sumData)
	const { call: createUploadLink } = useFrappePostCall('nobatgy.patient_services.upload_link.create_upload_link')
	const { call: revokeUploadLinks } = useFrappePostCall('nobatgy.patient_services.upload_link.revoke_upload_links')
	const [tab, setTab] = useState('overview')
	const [editing, setEditing] = useState(false)
	const [menu, setMenu] = useState(false)

	if (isLoading) return <LoadingBlock rows={4} />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <EmptyState title={t('Patient not found')} />

	const age = ageFromDob(data.dob)
	const stats = summary?.stats || {}
	const visits = [...(summary?.upcoming_appointments || []), ...(summary?.recent_appointments || [])]
	const waDigits = (data.mobile || '').replace(/\D/g, '').replace(/^0/, '20')
	const canClinical = canAccess('doctor')

	async function onUploadLink() {
		setMenu(false)
		try {
			const res = unwrapMessage<{ url?: string }>(await createUploadLink({ patient: patientId }))
			if (res?.url) {
				await copyText(res.url)
				toast.push(t('Upload link copied'))
			}
		} catch (e) {
			toast.push(errMessage(e), 'error')
		}
	}

	async function onRevoke() {
		setMenu(false)
		try {
			await revokeUploadLinks({ patient: patientId })
			toast.push(t('Upload links revoked'))
		} catch (e) {
			toast.push(errMessage(e), 'error')
		}
	}

	return (
		<div className="space-y-5">
			<Link to="/patients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-deep hover:underline">
				<IconArrowLeft size={15} />
				{t('Patients')}
			</Link>

			{/* ---------------- header card */}
			<header className="nb-panel overflow-hidden">
				<div className="h-20 bg-gradient-to-l from-brand via-brand-deep to-brand-muted" />
				<div className="-mt-10 flex flex-wrap items-end gap-5 px-6 pb-5">
					<span className={`inline-flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-4 border-paper text-3xl font-bold shadow-soft ${avatarTone(data.sex)}`}>
						{initials(data.patient_name)}
					</span>
					<div className="min-w-0 flex-1 pt-12">
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="truncate text-2xl font-bold tracking-tight text-brand sm:text-3xl">{data.patient_name || data.name}</h1>
							{data.status && data.status !== 'Active' ? <span className="nb-chip bg-surface-muted text-ink/60">{t(data.status)}</span> : null}
						</div>
						<div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
							<button
								type="button"
								className="nb-chip gap-1 bg-surface-muted font-mono text-brand-deep hover:bg-surface-line"
								title={t('Copy patient ID')}
								onClick={() => void copyText(data.name).then(() => toast.push(t('Patient ID copied'), 'info'))}
							>
								<IconCopy size={11} />
								{data.name}
							</button>
							{data.sex || age ? <span className="nb-chip bg-surface-muted text-brand-deep">{[data.sex ? t(data.sex) : '', age].filter(Boolean).join(' · ')}</span> : null}
							{data.blood_group && data.blood_group !== 'Unknown' ? <span className="nb-chip gap-1 bg-danger-surface font-semibold text-danger-text">
									<IconHeartbeat size={11} />
									<span dir="ltr">{data.blood_group}</span>
								</span> : null}
							{data.has_insurance ? (
								<span className="nb-chip gap-1 bg-success-surface text-success-text">
									<IconShield size={11} />
									{data.insurance_provider || t('Insured')}
								</span>
							) : null}
							{data.family_account ? (
								<button type="button" className="nb-chip gap-1 bg-info-surface text-info-text" onClick={() => setTab('family')}>
									<IconUsers size={11} />
									{t('Family')}
								</button>
							) : null}
							{data.whatsapp_consent ? (
								<span className="nb-chip gap-1 bg-[#e7f6ec] text-[#1c7a43]">
									<IconMessage size={11} />
									{t('WhatsApp')}
								</span>
							) : null}
						</div>
					</div>
					<div className="flex flex-wrap items-center gap-2 pt-2">
						{data.mobile ? (
							<a href={`tel:${data.mobile}`} className="nb-btn-ghost" title={t('Call')}>
								<IconPhone size={16} />
								<span className="ltr-field">{data.mobile}</span>
							</a>
						) : null}
						{data.mobile && waDigits ? (
							<a href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer" className="nb-btn-ghost !px-2.5" title={t('Open WhatsApp chat')}>
								<IconMessage size={16} />
							</a>
						) : null}
						<Link to={`/patients/${encodeURIComponent(data.name)}/timeline`} className="nb-btn-ghost">
							<IconClock size={16} />
							{t('Timeline')}
						</Link>
						<button type="button" className="nb-btn-primary" onClick={() => setEditing(true)}>
							<IconPencil size={16} />
							{t('Edit')}
						</button>
						<div className="relative">
							<button type="button" className="nb-btn-ghost !px-2.5" aria-label={t('More actions')} onClick={() => setMenu((v) => !v)}>
								<IconDots size={18} />
							</button>
							{menu ? (
								<div className="absolute end-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-surface-line bg-paper py-1 text-sm shadow-soft">
									<button type="button" className="block w-full px-4 py-2 text-start hover:bg-surface-muted" onClick={() => void onUploadLink()}>
										{t('Copy upload link')}
									</button>
									<button type="button" className="block w-full px-4 py-2 text-start text-danger-text hover:bg-surface-muted" onClick={() => void onRevoke()}>
										{t('Revoke upload links')}
									</button>
								</div>
							) : null}
						</div>
					</div>
				</div>

				<div className="grid grid-cols-2 divide-surface-line border-t border-surface-line sm:grid-cols-4 sm:divide-x sm:rtl:divide-x-reverse">
					<Stat label={t('Visits')} value={num(stats.total_visits || 0)} sub={stats.first_visit ? t('Since {date}', { date: fmtDate(stats.first_visit) }) : undefined} />
					<Stat label={t('Last visit')} value={stats.last_visit ? fmtDate(stats.last_visit) : '—'} sub={stats.last_visit ? relativeDays(stats.last_visit) : undefined} />
					<Stat label={t('Next visit')} value={stats.next_visit ? fmtDate(stats.next_visit) : '—'} sub={stats.next_visit ? relativeDays(stats.next_visit) : undefined} tone="success" />
					<Stat
						label={t('Balance due')}
						value={egp(stats.outstanding_amount || 0)}
						sub={stats.insurance_covered ? t('Insurance covered {amount}', { amount: egp(stats.insurance_covered) }) : undefined}
						tone={(stats.outstanding_amount || 0) > 0 ? 'danger' : 'brand'}
					/>
				</div>
			</header>

			<Tabs
				value={tab}
				onChange={setTab}
				items={[
					{ id: 'overview', label: t('Overview') },
					{ id: 'visits', label: t('Visits ({n})', { n: visits.length }) },
					{ id: 'family', label: t('Family') },
					...(canClinical ? [{ id: 'files', label: t('Investigations') }] : []),
				]}
			/>

			{tab === 'overview' ? (
				<div className="grid gap-5 xl:grid-cols-3">
					<div className="space-y-5 xl:col-span-2">
						<Section
							title={
								<span className="flex items-center gap-2">
									<IconHeartbeat size={17} />
									{t('Medical history')}
								</span>
							}
							actions={
								<button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={() => setEditing(true)}>
									{t('Edit')}
								</button>
							}
						>
							{data.medical_history_summary ? (
								<p className="whitespace-pre-wrap text-sm leading-7 text-ink/85">{data.medical_history_summary}</p>
							) : (
								<p className="text-sm text-ink/45">{t('No history recorded yet.')}</p>
							)}
						</Section>

						<Section title={t('Personal details')}>
							<dl className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
								<InfoItem icon={IconUser} label={t('Full name')} value={data.patient_name} />
								<InfoItem icon={IconIdCard} label={t('Date of birth')} value={data.dob ? `${fmtDate(data.dob)}${age ? ` · ${age}` : ''}` : null} />
								<InfoItem icon={IconUser} label={t('Sex')} value={data.sex ? t(data.sex) : null} />
								<InfoItem icon={IconHeartbeat} label={t('Blood group')} value={data.blood_group ? t(data.blood_group) : null} ltr />
								<InfoItem icon={IconUsers} label={t('Marital status')} value={data.marital_status ? t(data.marital_status) : null} />
								<InfoItem icon={IconTranslate} label={t('Preferred language')} value={data.preferred_language ? t(data.preferred_language) : null} />
							</dl>
						</Section>

						<Section title={t('Contact')}>
							<dl className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
								<InfoItem icon={IconPhone} label={t('Primary mobile')} value={data.mobile} ltr />
								<InfoItem icon={IconMail} label={t('Email')} value={data.email} ltr />
								<InfoItem icon={IconMapPin} label={t('Governorate')} value={data.governorate ? t(data.governorate) : null} />
							</dl>
							{(data.phones || []).filter((p) => !p.is_primary).length ? (
								<div className="mt-3 border-t border-surface-line pt-3">
									<p className="nb-label mb-2">{t('Additional phones')}</p>
									<div className="flex flex-wrap gap-2">
										{(data.phones || [])
											.filter((p) => !p.is_primary)
											.map((p, i) => (
												<span key={`${p.phone}-${i}`} className="nb-chip ltr-field bg-surface-muted text-brand-deep">
													{p.phone}
													{p.phone_type ? ` · ${t(p.phone_type)}` : ''}
												</span>
											))}
									</div>
								</div>
							) : null}
						</Section>
					</div>

					<div className="space-y-5">
						<InsuranceCard patient={data} onEdit={() => setEditing(true)} />
						<Section title={t('Upcoming')} padded={false}>
							{summary?.upcoming_appointments?.length ? (
								<ul className="divide-y divide-surface-line">
									{summary.upcoming_appointments.slice(0, 4).map((a) => (
										<VisitRow key={a.name} a={a} />
									))}
								</ul>
							) : (
								<p className="px-5 py-6 text-center text-sm text-ink/45">{t('No upcoming visits')}</p>
							)}
						</Section>
						<Section padded>
							<div className="flex items-center gap-3 text-sm">
								<IconLock size={16} className="text-ink/40" />
								<span className="text-ink/55">
									{data.whatsapp_consent ? t('Agreed to receive WhatsApp messages') : t('Has not agreed to WhatsApp messages')}
								</span>
							</div>
						</Section>
					</div>
				</div>
			) : null}

			{tab === 'visits' ? (
				<Section padded={false}>
					{visits.length ? (
						<ul className="divide-y divide-surface-line">
							{visits.map((a) => (
								<VisitRow key={a.name} a={a} detailed />
							))}
						</ul>
					) : (
						<div className="p-4">
							<EmptyState title={t('No visits yet')} />
						</div>
					)}
				</Section>
			) : null}

			{tab === 'family' ? (
				<Section>
					<FamilyPanel patient={data.name} patientName={data.patient_name} patientMobile={data.mobile} />
				</Section>
			) : null}

			{tab === 'files' && canClinical ? <InvestigationsPanel patientId={data.name} /> : null}

			{editing ? (
				<EditPatientModal
					patient={data}
					onClose={() => setEditing(false)}
					onSaved={() => {
						setEditing(false)
						toast.push(t('Patient updated'))
						void mutate()
						void mutateSummary()
					}}
				/>
			) : null}
		</div>
	)
}

function VisitRow({ a, detailed }: { a: PatientReceptionAppointment & { doctor_name?: string; consultation_type_name?: string; insurance_covered?: number }; detailed?: boolean }) {
	const d = a.appointment_date ? new Date(`${a.appointment_date}T00:00:00`) : null
	return (
		<li>
			<Link to={`/appointments/${encodeURIComponent(a.name)}`} className="flex items-center gap-4 px-5 py-3 transition hover:bg-surface">
				<span className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-surface-line bg-paper py-1">
					<span className="text-[10px] font-semibold uppercase text-accent">{d ? d.toLocaleDateString(undefined, { month: 'short' }) : ''}</span>
					<span className="tabular text-lg font-bold leading-tight text-brand">{d ? d.getDate() : '—'}</span>
				</span>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-semibold">{t(a.consultation_type_name || a.consultation_type || 'Visit')}</span>
					<span className="block truncate text-xs text-ink/55">
						{[a.doctor_name, a.appointment_time ? fmtTime(a.appointment_time) : '', relativeDays(a.appointment_date)].filter(Boolean).join(' · ')}
					</span>
				</span>
				{detailed ? <span className="tabular hidden text-sm text-ink/70 sm:block">{egp(a.amount_due)}</span> : null}
				<span className="flex flex-col items-end gap-1">
					<QueueBadge status={a.queue_status} />
					{detailed ? <PaymentBadge status={a.payment_status} /> : null}
				</span>
			</Link>
		</li>
	)
}

function InsuranceCard({ patient, onEdit }: { patient: PatientDoc; onEdit: () => void }) {
	if (!patient.has_insurance) {
		return (
			<section className="nb-panel flex flex-col items-center gap-2 px-5 py-6 text-center">
				<span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink/40">
					<IconShield size={20} />
				</span>
				<p className="font-semibold text-brand-deep">{t('No insurance on file.')}</p>
				<button type="button" className="text-sm font-semibold text-accent hover:underline" onClick={onEdit}>
					{t('Add insurance')}
				</button>
			</section>
		)
	}
	const coverage =
		patient.insurance_coverage_type === 'Fixed Amount'
			? t('Covers {amount} per visit', { amount: egp(patient.insurance_coverage_amount) })
			: t('Covers {n}% of each visit', { n: num(patient.insurance_coverage_percent || 0) })
	return (
		<section className="relative overflow-hidden rounded-panel bg-gradient-to-br from-brand to-brand-deep p-5 text-white shadow-soft">
			<div className="pointer-events-none absolute -end-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
			<div className="relative flex items-start justify-between">
				<div>
					<p className="text-[11px] font-medium text-white/60">{t('Insurance')}</p>
					<p className="mt-0.5 text-lg font-bold">{patient.insurance_provider || t('Insured')}</p>
				</div>
				<button type="button" className="rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold hover:bg-white/20" onClick={onEdit}>
					{t('Edit')}
				</button>
			</div>
			<dl className="relative mt-5 grid grid-cols-2 gap-3 text-sm">
				<div>
					<dt className="text-[11px] text-white/55">{t('Policy number')}</dt>
					<dd className="ltr-field font-mono font-semibold">{patient.insurance_policy_number || '—'}</dd>
				</div>
				<div>
					<dt className="text-[11px] text-white/55">{t('Member ID')}</dt>
					<dd className="ltr-field font-mono font-semibold">{patient.insurance_member_id || '—'}</dd>
				</div>
			</dl>
			<p className="relative mt-4 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold">{coverage}</p>
			{patient.insurance_notes ? <p className="relative mt-2 text-xs text-white/70">{patient.insurance_notes}</p> : null}
			{patient.insurance_company ? (
				<Link to={`/insurance/companies/${encodeURIComponent(patient.insurance_company)}`} className="relative mt-3 inline-block text-xs font-semibold text-accent-soft hover:underline">
					{t('Company details')}
				</Link>
			) : null}
		</section>
	)
}

/* ------------------------------------------------------------------ edit modal */

function EditPatientModal({ patient, onClose, onSaved }: { patient: PatientDoc; onClose: () => void; onSaved: () => void }) {
	const { updateDoc, loading } = useFrappeUpdateDoc()
	const [error, setError] = useState<string | null>(null)
	const [d, setD] = useState<Draft>({
		first_name: patient.first_name,
		middle_name: patient.middle_name,
		last_name: patient.last_name,
		mobile: patient.mobile,
		email: patient.email,
		sex: patient.sex,
		dob: patient.dob,
		blood_group: patient.blood_group,
		marital_status: patient.marital_status,
		governorate: patient.governorate,
		preferred_language: patient.preferred_language,
		whatsapp_consent: patient.whatsapp_consent,
		medical_history_summary: patient.medical_history_summary,
		has_insurance: patient.has_insurance,
		insurance_company: patient.insurance_company,
		insurance_policy_number: patient.insurance_policy_number,
		insurance_member_id: patient.insurance_member_id,
		insurance_notes: patient.insurance_notes,
		insurance_coverage_type: patient.insurance_coverage_type || 'Percent',
		insurance_coverage_percent: patient.insurance_coverage_percent ?? 80,
		insurance_coverage_amount: patient.insurance_coverage_amount ?? 0,
	})
	const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

	async function save() {
		setError(null)
		if (d.has_insurance && !d.insurance_company) {
			setError(t('Choose the insurance company'))
			return
		}
		try {
			await updateDoc('Patient', patient.name, {
				...d,
				insurance_company: d.has_insurance ? d.insurance_company : null,
				insurance_coverage_percent: d.insurance_coverage_type === 'Fixed Amount' ? 0 : Number(d.insurance_coverage_percent) || 0,
				insurance_coverage_amount: d.insurance_coverage_type === 'Fixed Amount' ? Number(d.insurance_coverage_amount) || 0 : 0,
			})
			onSaved()
		} catch (e) {
			setError(errMessage(e))
		}
	}

	return (
		<Modal
			open
			wide
			onClose={onClose}
			title={t('Edit patient')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="button" className="nb-btn-primary" disabled={loading} onClick={() => void save()}>
						{loading ? t('Saving…') : t('Save changes')}
					</button>
				</div>
			}
		>
			<div className="space-y-6">
				{error ? <Alert tone="error">{error}</Alert> : null}

				<fieldset className="space-y-3">
					<legend className="mb-1 flex items-center gap-2 text-sm font-bold text-brand">
						<IconUser size={16} />
						{t('Personal details')}
					</legend>
					<div className="grid gap-3 sm:grid-cols-3">
						<Field label={t('First name')} required>
							<input className="nb-input" value={d.first_name || ''} onChange={(e) => set('first_name', e.target.value)} />
						</Field>
						<Field label={t('Middle name')}>
							<input className="nb-input" value={d.middle_name || ''} onChange={(e) => set('middle_name', e.target.value)} />
						</Field>
						<Field label={t('Last name')}>
							<input className="nb-input" value={d.last_name || ''} onChange={(e) => set('last_name', e.target.value)} />
						</Field>
						<Field label={t('Sex')}>
							<Segmented<string>
								value={d.sex || ''}
								onChange={(v) => set('sex', v)}
								options={[
									{ value: 'Male', label: t('Male') },
									{ value: 'Female', label: t('Female') },
								]}
							/>
						</Field>
						<Field label={t('Date of birth')}>
							<input className="nb-input" type="date" value={d.dob || ''} onChange={(e) => set('dob', e.target.value)} />
						</Field>
						<Field label={t('Blood group')}>
							<select className="nb-select" value={d.blood_group || ''} onChange={(e) => set('blood_group', e.target.value)}>
								<option value="">—</option>
								{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map((g) => (
									<option key={g} value={g}>
										{t(g)}
									</option>
								))}
							</select>
						</Field>
						<Field label={t('Marital status')}>
							<select className="nb-select" value={d.marital_status || ''} onChange={(e) => set('marital_status', e.target.value)}>
								<option value="">—</option>
								{['Single', 'Married', 'Divorced', 'Widowed', 'Other'].map((g) => (
									<option key={g} value={g}>
										{t(g)}
									</option>
								))}
							</select>
						</Field>
						<Field label={t('Preferred language')}>
							<select className="nb-select" value={d.preferred_language || ''} onChange={(e) => set('preferred_language', e.target.value)}>
								<option value="">—</option>
								<option value="Arabic">{t('Arabic')}</option>
								<option value="English">{t('English')}</option>
								<option value="Other">{t('Other')}</option>
							</select>
						</Field>
					</div>
				</fieldset>

				<fieldset className="space-y-3">
					<legend className="mb-1 flex items-center gap-2 text-sm font-bold text-brand">
						<IconPhone size={16} />
						{t('Contact')}
					</legend>
					<div className="grid gap-3 sm:grid-cols-3">
						<Field label={t('Mobile')} required>
							<input className="nb-input ltr-field" value={d.mobile || ''} onChange={(e) => set('mobile', e.target.value)} />
						</Field>
						<Field label={t('Email')}>
							<input className="nb-input ltr-field" type="email" value={d.email || ''} onChange={(e) => set('email', e.target.value)} />
						</Field>
						<Field label={t('Governorate')}>
							<select className="nb-select" value={d.governorate || ''} onChange={(e) => set('governorate', e.target.value)}>
								<option value="">—</option>
								{GOVERNORATES.map((g) => (
									<option key={g} value={g}>
										{t(g)}
									</option>
								))}
							</select>
						</Field>
					</div>
					<div className="rounded-lg border border-surface-line px-4">
						<Switch checked={!!d.whatsapp_consent} onChange={(v) => set('whatsapp_consent', v ? 1 : 0)} label={t('WhatsApp consent')} description={t('Booking confirmations, reminders and shared prescriptions.')} />
					</div>
				</fieldset>

				<fieldset className="space-y-3">
					<legend className="mb-1 flex items-center gap-2 text-sm font-bold text-brand">
						<IconShield size={16} />
						{t('Insurance')}
					</legend>
					<div className="rounded-lg border border-surface-line px-4">
						<Switch checked={!!d.has_insurance} onChange={(v) => set('has_insurance', v ? 1 : 0)} label={t('Has insurance')} />
					</div>
					{d.has_insurance ? (
						<div className="grid gap-3 sm:grid-cols-2">
							<Field label={t('Insurance company')} required className="sm:col-span-2">
								<InsuranceCompanySelect
									value={d.insurance_company}
									onChange={(c) =>
										setD((x) => ({
											...x,
											insurance_company: c?.name || '',
											...(c
												? {
														insurance_coverage_type: c.coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent',
														insurance_coverage_percent: c.coverage_percent ?? 80,
														insurance_coverage_amount: c.coverage_amount ?? 0,
													}
												: {}),
										}))
									}
								/>
							</Field>
							<Field label={t('Policy number')}>
								<input className="nb-input ltr-field" value={d.insurance_policy_number || ''} onChange={(e) => set('insurance_policy_number', e.target.value)} />
							</Field>
							<Field label={t('Member ID')}>
								<input className="nb-input ltr-field" value={d.insurance_member_id || ''} onChange={(e) => set('insurance_member_id', e.target.value)} />
							</Field>
							<Field label={t('Coverage rule')}>
								<Segmented<string>
									value={d.insurance_coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent'}
									onChange={(v) => set('insurance_coverage_type', v)}
									options={[
										{ value: 'Percent', label: t('Percent of visit') },
										{ value: 'Fixed Amount', label: t('Fixed amount') },
									]}
								/>
							</Field>
							{d.insurance_coverage_type === 'Fixed Amount' ? (
								<Field label={t('Coverage amount (EGP)')}>
									<input className="nb-input" type="number" min={0} value={d.insurance_coverage_amount ?? ''} onChange={(e) => set('insurance_coverage_amount', Number(e.target.value))} />
								</Field>
							) : (
								<Field label={t('Coverage %')}>
									<input className="nb-input" type="number" min={0} max={100} value={d.insurance_coverage_percent ?? ''} onChange={(e) => set('insurance_coverage_percent', Number(e.target.value))} />
								</Field>
							)}
							<Field label={t('Coverage notes')} className="sm:col-span-2">
								<input className="nb-input" value={d.insurance_notes || ''} onChange={(e) => set('insurance_notes', e.target.value)} />
							</Field>
						</div>
					) : null}
				</fieldset>

				<fieldset className="space-y-3">
					<legend className="mb-1 flex items-center gap-2 text-sm font-bold text-brand">
						<IconClipboard size={16} />
						{t('Medical history')}
					</legend>
					<textarea
						className="nb-input min-h-[120px]"
						placeholder={t('Chronic diseases, allergies, surgeries, regular medications…')}
						value={d.medical_history_summary || ''}
						onChange={(e) => set('medical_history_summary', e.target.value)}
					/>
				</fieldset>
			</div>
		</Modal>
	)
}

