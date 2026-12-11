import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { IconHeartbeat, IconIdCard, IconPhone, IconShield, IconUser } from '@/components/ui/Icons'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import { copyText, egp } from '@/lib/format'
import { coverageBadgeText, splitInsuranceCoverage } from '@/lib/insurance'
import type { FamilyMember } from '@/lib/types'

import { t } from '@/lib/i18n'
type PatientPhone = {
	phone?: string
	phone_type?: string
	is_primary?: number
}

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
	clinic?: string
	status?: string
	blood_group?: string
	marital_status?: string
	governorate?: string
	preferred_language?: string
	whatsapp_consent?: number
	has_insurance?: number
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
}

function ProfileSection({
	title,
	icon,
	action,
	children,
}: {
	title: string
	icon: ReactNode
	action?: ReactNode
	children: ReactNode
}) {
	return (
		<div className="overflow-hidden rounded-xl border border-surface-line">
			<div className="flex items-center justify-between gap-2 border-b border-surface-line bg-surface-muted/70 px-4 py-2.5">
				<div className="flex items-center gap-2 text-brand">
					<span className="opacity-80">{icon}</span>
					<h3 className="text-sm font-semibold tracking-tight">{title}</h3>
				</div>
				{action}
			</div>
			<div className="p-4">{children}</div>
		</div>
	)
}

function ageFromDob(dob?: string) {
	if (!dob) return null
	const d = new Date(`${dob}T00:00:00`)
	if (Number.isNaN(d.getTime())) return null
	const now = new Date()
	let age = now.getFullYear() - d.getFullYear()
	const m = now.getMonth() - d.getMonth()
	if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
	return age >= 0 ? age : null
}

function Field({ label, value }: { label: string; value?: string | number | null }) {
	return (
		<div>
			<dt className="nb-label">{label}</dt>
			<dd className="mt-0.5 text-sm text-ink">{value || '—'}</dd>
		</div>
	)
}

export function PatientDetailPage() {
	const { patientId = '' } = useParams()
	const { data, error, isLoading, mutate } = useFrappeGetDoc<PatientDoc>('Patient', patientId)
	const { updateDoc, loading: saving } = useFrappeUpdateDoc()
	const { call: getFamily } = useFrappePostCall('nobatgy.api.family.get_family_members')
	const { call: createFamily } = useFrappePostCall('nobatgy.api.family.create_family_for_patient')
	const { call: addToFamily } = useFrappePostCall('nobatgy.api.family.add_to_family')
	const { call: removeFromFamily } = useFrappePostCall('nobatgy.api.family.remove_from_family')
	const { call: createUploadLink } = useFrappePostCall('nobatgy.patient_services.upload_link.create_upload_link')
	const { call: revokeUploadLinks } = useFrappePostCall('nobatgy.patient_services.upload_link.revoke_upload_links')

	const [family, setFamily] = useState<FamilyMember[] | null>(null)
	const [familyId, setFamilyId] = useState<string | null>(null)
	const [familyLoading, setFamilyLoading] = useState(false)
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [edit, setEdit] = useState(false)
	const [draft, setDraft] = useState<Partial<PatientDoc>>({})
	const [addMemberOpen, setAddMemberOpen] = useState(false)
	const [memberPatient, setMemberPatient] = useState('')
	const [relationship, setRelationship] = useState('Family')

	async function loadFamily() {
		if (!patientId) return
		setFamilyLoading(true)
		setErr(null)
		try {
			const rows = unwrapMessage<FamilyMember[]>(await getFamily({ patient: patientId })) || []
			setFamily(rows)
			if (data?.family_account) setFamilyId(data.family_account)
		} catch (e) {
			setErr(errMessage(e))
		} finally {
			setFamilyLoading(false)
		}
	}

	useEffect(() => {
		if (patientId) void loadFamily()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [patientId, data?.family_account])

	async function saveProfile() {
		setErr(null)
		try {
			await updateDoc('Patient', patientId, {
				...draft,
				has_insurance: draft.insurance_provider || draft.has_insurance ? 1 : 0,
				insurance_coverage_percent:
					draft.insurance_coverage_type === 'Fixed Amount' ? 0 : Number(draft.insurance_coverage_percent) || 0,
				insurance_coverage_amount:
					draft.insurance_coverage_type === 'Fixed Amount' ? Number(draft.insurance_coverage_amount) || 0 : 0,
			})
			setEdit(false)
			await mutate()
			setMsg(t("Patient updated"))
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	async function ensureFamily() {
		setErr(null)
		try {
			const res = unwrapMessage<{ family?: string }>(
				await createFamily({
					patient: patientId,
					primary_mobile: data?.mobile,
					clinic: data?.clinic,
				})
			)
			setFamilyId(res?.family || null)
			await mutate()
			await loadFamily()
			setMsg(t("Family account created"))
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	async function onUploadLink() {
		setErr(null)
		try {
			const res = unwrapMessage<{ url?: string }>(
				await createUploadLink({ patient: patientId, clinic: data?.clinic })
			)
			if (res?.url) {
				await copyText(res.url)
				setMsg(t("Upload link copied"))
			}
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <EmptyState title={t("Patient not found")} />

	const age = ageFromDob(data.dob)
	const phones = data.phones || []
	const insuredLabel = coverageBadgeText(data)
	const visitSplit = splitInsuranceCoverage(300, data)

	return (
		<div>
			<PageHeader
				eyebrow={t("Patient chart")}
				title={data.patient_name || data.name}
				subtitle={`${data.mobile || 'No mobile'} · ${data.name}`}
				actions={
					<>
						<Link className="nb-btn-ghost" to={`/patients/${data.name}/timeline`}>
							{t("Timeline")}
						</Link>
						<button
							type="button"
							className="nb-btn-ghost"
							onClick={() => {
								setDraft({
									first_name: data.first_name,
									last_name: data.last_name,
									mobile: data.mobile,
									email: data.email,
									sex: data.sex,
									dob: data.dob,
									blood_group: data.blood_group,
									marital_status: data.marital_status,
									governorate: data.governorate,
									preferred_language: data.preferred_language,
									insurance_provider: data.insurance_provider,
									insurance_policy_number: data.insurance_policy_number,
									insurance_member_id: data.insurance_member_id,
									insurance_notes: data.insurance_notes,
									insurance_coverage_type: data.insurance_coverage_type || 'Percent',
									insurance_coverage_percent: data.insurance_coverage_percent ?? 80,
									insurance_coverage_amount: data.insurance_coverage_amount ?? 0,
									has_insurance: data.has_insurance,
									whatsapp_consent: data.whatsapp_consent,
									medical_history_summary: data.medical_history_summary,
								})
								setEdit(true)
							}}
						>
							{t("Edit")}
						</button>
						<Link className="nb-btn-ghost" to={`/insurance?patient=${data.name}`}>
							{t("Insurance")}
						</Link>
						<button type="button" className="nb-btn-accent" onClick={() => void onUploadLink()}>
							{t("Copy upload link")}
						</button>
						<button
							type="button"
							className="nb-btn-danger"
							onClick={() =>
								void revokeUploadLinks({ patient: patientId })
									.then(() => setMsg(t("Upload links revoked")))
									.catch((e) => setErr(errMessage(e)))
							}
						>
							{t("Revoke uploads")}
						</button>
					</>
				}
			/>

			{msg ? <div className="mb-3 nb-alert-success">{msg}</div> : null}
			{err ? (
				<div className="mb-3">
					<ErrorBlock message={err} />
				</div>
			) : null}

			<div className="grid gap-4 lg:grid-cols-3">
				<section className="nb-panel space-y-4 p-5 lg:col-span-2">
					<div className="flex flex-wrap gap-2">
						<SoftBadge>{t(data.status || 'Active')}</SoftBadge>
						{age != null ? <SoftBadge tone="muted">{age} years</SoftBadge> : null}
						{data.whatsapp_consent ? <SoftBadge tone="accent">{t("WhatsApp consent")}</SoftBadge> : null}
						{insuredLabel ? <SoftBadge tone="muted">{insuredLabel}</SoftBadge> : null}
					</div>

					<ProfileSection title={t("Medical history")} icon={<IconHeartbeat size={16} />}>
						<p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
							{data.medical_history_summary || t("No history recorded yet.")}
						</p>
					</ProfileSection>

					<ProfileSection title={t("Contact")} icon={<IconPhone size={16} />}>
						<dl className="grid gap-3 sm:grid-cols-2">
							<Field label={t("Primary mobile")} value={data.mobile} />
							<Field label={t("Email")} value={data.email} />
							<div className="sm:col-span-2">
								<dt className="nb-label">{t("Additional phones")}</dt>
								<dd className="mt-1">
									{phones.length === 0 ? (
										<span className="text-sm text-ink/55">{t("No additional numbers")}</span>
									) : (
										<ul className="space-y-1">
											{phones.map((p, i) => (
												<li key={`${p.phone}-${i}`} className="text-sm text-ink">
													{p.phone}
													{p.phone_type ? ` · ${p.phone_type}` : ''}
													{p.is_primary ? ' · Primary' : ''}
												</li>
											))}
										</ul>
									)}
								</dd>
							</div>
						</dl>
					</ProfileSection>

					<ProfileSection title={t("Personal details")} icon={<IconUser size={16} />}>
						<dl className="grid gap-3 sm:grid-cols-2">
							<Field label={t("First name")} value={data.first_name} />
							<Field label={t("Middle name")} value={data.middle_name} />
							<Field label={t("Last name")} value={data.last_name} />
							<Field label={t("Full name")} value={data.patient_name} />
							<Field label={t("Sex")} value={data.sex} />
							<Field
								label={t("Date of birth")}
								value={data.dob ? `${data.dob}${age != null ? ` (${age}y)` : ''}` : null}
							/>
							<Field label={t("Blood group")} value={data.blood_group} />
							<Field label={t("Marital status")} value={data.marital_status} />
							<Field label={t("Governorate")} value={data.governorate} />
							<Field label={t("Preferred language")} value={data.preferred_language} />
							<Field label={t("Primary clinic")} value={data.clinic} />
						</dl>
					</ProfileSection>

					<ProfileSection
						title={t("Insurance")}
						icon={<IconShield size={16} />}
						action={
							<Link className="text-xs font-semibold text-accent hover:underline" to={`/insurance?patient=${data.name}`}>
								{t("Manage")}
							</Link>
						}
					>
						{data.has_insurance ? (
							<div className="space-y-4">
								<dl className="grid gap-3 sm:grid-cols-2">
									<Field label={t("Provider")} value={data.insurance_provider || 'Yes'} />
									<Field label={t("Policy number")} value={data.insurance_policy_number} />
									<Field label={t("Member ID")} value={data.insurance_member_id} />
									<Field
										label={t("Coverage rule")}
										value={
											data.insurance_coverage_type === 'Fixed Amount'
												? `Fixed ${egp(data.insurance_coverage_amount)}`
												: `${data.insurance_coverage_percent ?? 0}% of visit`
										}
									/>
									<div className="sm:col-span-2">
										<Field label={t("Coverage notes")} value={data.insurance_notes} />
									</div>
								</dl>
								<div className="rounded-lg border border-surface-line bg-surface-muted/40 p-3">
									<div className="mb-1 flex items-center justify-between gap-2 text-xs text-ink/55">
										<span className="inline-flex items-center gap-1">
											<IconIdCard size={14} />
											{t("Of a")} {egp(300)} visit
										</span>
										<span>{visitSplit.label}</span>
									</div>
									<div className="mb-2 h-2.5 overflow-hidden rounded-full bg-paper">
										<div
											className="h-full rounded-full bg-success"
											style={{ width: `${Math.min(100, visitSplit.coveredPct)}%` }}
										/>
									</div>
									<div className="grid gap-2 text-sm sm:grid-cols-2">
										<div>
											<p className="nb-label">{t("Insurance covers")}</p>
											<p className="tabular font-semibold text-success">{egp(visitSplit.covered)}</p>
										</div>
										<div>
											<p className="nb-label">{t("Patient pays")}</p>
											<p className="tabular font-semibold">{egp(visitSplit.patientPays)}</p>
										</div>
									</div>
								</div>
							</div>
						) : (
							<p className="text-sm text-ink/55">
								{t("No insurance on file.")}{' '}
								<Link className="font-semibold text-accent hover:underline" to={`/insurance?patient=${data.name}`}>
									{t("Add coverage")}
								</Link>
							</p>
						)}
					</ProfileSection>
				</section>

				<section className="nb-panel p-5">
					<div className="mb-3 flex items-center justify-between gap-2">
						<h2 className="font-semibold text-brand">{t("Family")}</h2>
						<button type="button" className="nb-btn-ghost !py-1 text-xs" onClick={() => void loadFamily()}>
							{t("Refresh")}
						</button>
					</div>
					{data.family_account || familyId ? (
						<>
							<p className="mb-1 text-sm font-medium text-brand-deep">
								{(family || []).find((m) => m.family_title)?.family_title || t("Family account")}
							</p>
							<p className="mb-3 text-xs text-ink/55">{t("ID:")} {data.family_account || familyId}</p>
							<button type="button" className="nb-btn-primary mb-3 w-full" onClick={() => setAddMemberOpen(true)}>
								{t("Add member")}
							</button>
						</>
					) : (
						<button type="button" className="nb-btn-accent mb-3 w-full" onClick={() => void ensureFamily()}>
							{t("Create family account")}
						</button>
					)}
					{familyLoading ? <p className="text-sm text-ink/45">{t("Loading family…")}</p> : null}
					{!familyLoading && (family || []).length === 0 ? (
						<p className="text-sm text-ink/45">{t("No family members linked yet. Click Refresh or Add member.")}</p>
					) : null}
					<ul className="space-y-2">
						{(family || []).map((m) => (
							<li
								key={m.patient}
								className="flex items-center justify-between gap-2 rounded-lg border border-surface-line px-2 py-1.5 text-sm"
							>
								<div>
									<Link className="font-medium text-brand-deep" to={`/patients/${m.patient}`}>
										{m.patient_name || m.patient}
										{m.is_self ? ' (you)' : ''}
									</Link>
									<p className="text-xs text-ink/55">
										{m.relationship || '—'}
										{m.mobile ? ` · ${m.mobile}` : ''}
									</p>
								</div>
								{(data.family_account || familyId) && m.patient !== patientId ? (
									<button
										type="button"
										className="nb-btn-danger !px-2 !py-1 text-xs"
										onClick={() =>
											void removeFromFamily({ family: data.family_account || familyId, patient: m.patient })
												.then(() => loadFamily())
												.catch((e) => setErr(errMessage(e)))
										}
									>
										{t("Remove")}
									</button>
								) : null}
							</li>
						))}
					</ul>
				</section>
			</div>

			<Modal
				open={edit}
				onClose={() => setEdit(false)}
				title={t("Edit patient")}
				wide
				footer={
					<div className="flex justify-end gap-2">
						<button type="button" className="nb-btn-ghost" onClick={() => setEdit(false)}>
							{t("Cancel")}
						</button>
						<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void saveProfile()}>
							{saving ? t("Saving…") : t("Save")}
						</button>
					</div>
				}
			>
				<div className="grid gap-3 sm:grid-cols-2">
					<input
						className="nb-input"
						placeholder={t("First name")}
						value={draft.first_name || ''}
						onChange={(e) => setDraft({ ...draft, first_name: e.target.value })}
					/>
					<input
						className="nb-input"
						placeholder={t("Last name")}
						value={draft.last_name || ''}
						onChange={(e) => setDraft({ ...draft, last_name: e.target.value })}
					/>
					<input
						className="nb-input"
						placeholder={t("Mobile")}
						value={draft.mobile || ''}
						onChange={(e) => setDraft({ ...draft, mobile: e.target.value })}
					/>
					<input
						className="nb-input"
						placeholder={t("Email")}
						value={draft.email || ''}
						onChange={(e) => setDraft({ ...draft, email: e.target.value })}
					/>
					<select className="nb-input" value={draft.sex || ''} onChange={(e) => setDraft({ ...draft, sex: e.target.value })}>
						<option value="">{t("Sex")}</option>
						<option value="Male">{t("Male")}</option>
						<option value="Female">{t("Female")}</option>
						<option value="Other">{t("Other")}</option>
					</select>
					<input
						className="nb-input"
						type="date"
						value={draft.dob || ''}
						onChange={(e) => setDraft({ ...draft, dob: e.target.value })}
					/>
					<select
						className="nb-input"
						value={draft.blood_group || ''}
						onChange={(e) => setDraft({ ...draft, blood_group: e.target.value })}
					>
						<option value="">{t("Blood group")}</option>
						{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map((g) => (
							<option key={g} value={g}>
								{g}
							</option>
						))}
					</select>
					<select
						className="nb-input"
						value={draft.marital_status || ''}
						onChange={(e) => setDraft({ ...draft, marital_status: e.target.value })}
					>
						<option value="">{t("Marital status")}</option>
						{['Single', 'Married', 'Divorced', 'Widowed', 'Other'].map((g) => (
							<option key={g} value={g}>
								{g}
							</option>
						))}
					</select>
					<input
						className="nb-input"
						placeholder={t("Governorate")}
						value={draft.governorate || ''}
						onChange={(e) => setDraft({ ...draft, governorate: e.target.value })}
					/>
					<select
						className="nb-input"
						value={draft.preferred_language || ''}
						onChange={(e) => setDraft({ ...draft, preferred_language: e.target.value })}
					>
						<option value="">{t("Language")}</option>
						<option value="Arabic">{t("Arabic")}</option>
						<option value="English">{t("English")}</option>
						<option value="Other">{t("Other")}</option>
					</select>
					<input
						className="nb-input"
						placeholder={t("Insurance provider")}
						value={draft.insurance_provider || ''}
						onChange={(e) => setDraft({ ...draft, insurance_provider: e.target.value, has_insurance: 1 })}
					/>
					<input
						className="nb-input"
						placeholder={t("Policy number")}
						value={draft.insurance_policy_number || ''}
						onChange={(e) => setDraft({ ...draft, insurance_policy_number: e.target.value })}
					/>
					<input
						className="nb-input"
						placeholder={t("Member ID")}
						value={draft.insurance_member_id || ''}
						onChange={(e) => setDraft({ ...draft, insurance_member_id: e.target.value })}
					/>
					<select
						className="nb-input"
						value={draft.insurance_coverage_type || 'Percent'}
						onChange={(e) => setDraft({ ...draft, insurance_coverage_type: e.target.value })}
					>
						<option value="Percent">{t("Coverage: percent of visit")}</option>
						<option value="Fixed Amount">{t("Coverage: fixed amount")}</option>
					</select>
					{draft.insurance_coverage_type === 'Fixed Amount' ? (
						<input
							className="nb-input tabular"
							type="number"
							min={0}
							placeholder={t("Coverage amount (EGP)")}
							value={draft.insurance_coverage_amount ?? ''}
							onChange={(e) => setDraft({ ...draft, insurance_coverage_amount: Number(e.target.value) })}
						/>
					) : (
						<input
							className="nb-input tabular"
							type="number"
							min={0}
							max={100}
							placeholder={t("Coverage %")}
							value={draft.insurance_coverage_percent ?? ''}
							onChange={(e) => setDraft({ ...draft, insurance_coverage_percent: Number(e.target.value) })}
						/>
					)}
					<textarea
						className="nb-input min-h-[100px] sm:col-span-2"
						placeholder={t("Medical history summary")}
						value={draft.medical_history_summary || ''}
						onChange={(e) => setDraft({ ...draft, medical_history_summary: e.target.value })}
					/>
					<label className="flex items-center gap-2 text-sm sm:col-span-2">
						<input
							type="checkbox"
							checked={!!draft.whatsapp_consent}
							onChange={(e) => setDraft({ ...draft, whatsapp_consent: e.target.checked ? 1 : 0 })}
						/>
						{t("WhatsApp consent")}
					</label>
				</div>
			</Modal>

			<Modal open={addMemberOpen} onClose={() => setAddMemberOpen(false)} title={t("Add family member")}>
				<input
					className="nb-input mb-2"
					placeholder={t("Patient ID")}
					value={memberPatient}
					onChange={(e) => setMemberPatient(e.target.value)}
				/>
				<input
					className="nb-input mb-3"
					placeholder={t("Relationship")}
					value={relationship}
					onChange={(e) => setRelationship(e.target.value)}
				/>
				<button
					type="button"
					className="nb-btn-primary w-full"
					onClick={() =>
						void addToFamily({ family: data.family_account || familyId, patient: memberPatient, relationship })
							.then(() => {
								setAddMemberOpen(false)
								return loadFamily()
							})
							.catch((e) => setErr(errMessage(e)))
					}
				>
					{t("Add")}
				</button>
			</Modal>
		</div>
	)
}
