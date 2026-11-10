import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import { copyText } from '@/lib/format'
import type { FamilyMember } from '@/lib/types'

type PatientDoc = {
	name: string
	patient_name?: string
	first_name?: string
	last_name?: string
	mobile?: string
	email?: string
	sex?: string
	dob?: string
	national_id?: string
	clinic?: string
	status?: string
	whatsapp_consent?: number
	has_insurance?: number
	insurance_provider?: string
	insurance_policy_number?: string
	insurance_member_id?: string
	insurance_notes?: string
	family_account?: string
	medical_history_summary?: string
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
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [edit, setEdit] = useState(false)
	const [draft, setDraft] = useState<Partial<PatientDoc>>({})
	const [addMemberOpen, setAddMemberOpen] = useState(false)
	const [memberPatient, setMemberPatient] = useState('')
	const [relationship, setRelationship] = useState('Family')

	async function loadFamily() {
		if (!patientId) return
		try {
			const rows = unwrapMessage<FamilyMember[]>(await getFamily({ patient: patientId })) || []
			setFamily(rows)
			if (data?.family_account) setFamilyId(data.family_account)
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	async function saveProfile() {
		setErr(null)
		try {
			await updateDoc('Patient', patientId, draft)
			setEdit(false)
			await mutate()
			setMsg('Patient updated')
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
			setMsg('Family account created')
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
				setMsg('Upload link copied')
			}
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <EmptyState title="Patient not found" />

	return (
		<div>
			<PageHeader
				eyebrow="Patient profile"
				title={data.patient_name || data.name}
				subtitle={`${data.mobile || 'No mobile'} · ${data.name}`}
				actions={
					<>
						<Link className="nb-btn-ghost" to={`/patients/${data.name}/timeline`}>
							Timeline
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
									insurance_provider: data.insurance_provider,
									insurance_policy_number: data.insurance_policy_number,
									insurance_member_id: data.insurance_member_id,
									insurance_notes: data.insurance_notes,
									whatsapp_consent: data.whatsapp_consent,
									medical_history_summary: data.medical_history_summary,
								})
								setEdit(true)
							}}
						>
							Edit
						</button>
						<button type="button" className="nb-btn-accent" onClick={() => void onUploadLink()}>
							Copy upload link
						</button>
						<button
							type="button"
							className="nb-btn-danger"
							onClick={() =>
								void revokeUploadLinks({ patient: patientId })
									.then(() => setMsg('Upload links revoked'))
									.catch((e) => setErr(errMessage(e)))
							}
						>
							Revoke uploads
						</button>
					</>
				}
			/>

			{msg ? <p className="mb-3 text-sm text-brand">{msg}</p> : null}
			{err ? <div className="mb-3"><ErrorBlock message={err} /></div> : null}

			<div className="grid gap-4 lg:grid-cols-3">
				<section className="nb-panel space-y-3 p-4 lg:col-span-2">
					<div className="flex flex-wrap gap-2">
						<SoftBadge>{data.status || 'Active'}</SoftBadge>
						{data.whatsapp_consent ? <SoftBadge tone="accent">WhatsApp OK</SoftBadge> : null}
						{data.has_insurance ? <SoftBadge tone="muted">Insured</SoftBadge> : null}
					</div>
					<dl className="grid gap-3 sm:grid-cols-2 text-sm">
						<div>
							<dt className="nb-label">Clinic</dt>
							<dd>{data.clinic || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">Sex / DOB</dt>
							<dd>
								{data.sex || '—'} · {data.dob || '—'}
							</dd>
						</div>
						<div>
							<dt className="nb-label">National ID</dt>
							<dd>{data.national_id || '—'}</dd>
						</div>
						<div>
							<dt className="nb-label">Email</dt>
							<dd>{data.email || '—'}</dd>
						</div>
						<div className="sm:col-span-2">
							<dt className="nb-label">Insurance</dt>
							<dd>
								{data.insurance_provider || 'None'}
								{data.insurance_policy_number ? ` · ${data.insurance_policy_number}` : ''}
								{data.insurance_member_id ? ` · ${data.insurance_member_id}` : ''}
							</dd>
						</div>
						<div className="sm:col-span-2">
							<dt className="nb-label">History summary</dt>
							<dd className="whitespace-pre-wrap text-ink/80">{data.medical_history_summary || '—'}</dd>
						</div>
					</dl>
				</section>

				<section className="nb-panel p-4">
					<div className="mb-3 flex items-center justify-between gap-2">
						<h2 className="font-semibold text-brand">Family</h2>
						<button type="button" className="nb-btn-ghost !py-1 text-xs" onClick={() => void loadFamily()}>
							Refresh
						</button>
					</div>
					{data.family_account || familyId ? (
						<>
							<p className="mb-2 text-xs text-ink/55">Account: {data.family_account || familyId}</p>
							<button type="button" className="nb-btn-primary mb-3 w-full" onClick={() => setAddMemberOpen(true)}>
								Add member
							</button>
						</>
					) : (
						<button type="button" className="nb-btn-accent mb-3 w-full" onClick={() => void ensureFamily()}>
							Create family account
						</button>
					)}
					{(family || []).length === 0 ? <p className="text-sm text-ink/45">Load family to see members.</p> : null}
					<ul className="space-y-2">
						{(family || []).map((m) => (
							<li key={m.patient} className="flex items-center justify-between gap-2 rounded-lg border border-surface-line px-2 py-1.5 text-sm">
								<div>
									<Link className="font-medium text-brand-deep" to={`/patients/${m.patient}`}>
										{m.patient_name || m.patient}
									</Link>
									<p className="text-xs text-ink/55">
										{m.relationship || '—'} · {m.mobile || ''}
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
										Remove
									</button>
								) : null}
							</li>
						))}
					</ul>
				</section>
			</div>

			<Modal open={edit} onClose={() => setEdit(false)} title="Edit patient" wide>
				<div className="grid gap-3 sm:grid-cols-2">
					<input className="nb-input" placeholder="First name" value={draft.first_name || ''} onChange={(e) => setDraft({ ...draft, first_name: e.target.value })} />
					<input className="nb-input" placeholder="Last name" value={draft.last_name || ''} onChange={(e) => setDraft({ ...draft, last_name: e.target.value })} />
					<input className="nb-input" placeholder="Mobile" value={draft.mobile || ''} onChange={(e) => setDraft({ ...draft, mobile: e.target.value })} />
					<input className="nb-input" placeholder="Email" value={draft.email || ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
					<input className="nb-input" placeholder="Insurance provider" value={draft.insurance_provider || ''} onChange={(e) => setDraft({ ...draft, insurance_provider: e.target.value })} />
					<input className="nb-input" placeholder="Policy number" value={draft.insurance_policy_number || ''} onChange={(e) => setDraft({ ...draft, insurance_policy_number: e.target.value })} />
					<textarea className="nb-input sm:col-span-2 min-h-[100px]" placeholder="Medical history summary" value={draft.medical_history_summary || ''} onChange={(e) => setDraft({ ...draft, medical_history_summary: e.target.value })} />
					<label className="flex items-center gap-2 text-sm sm:col-span-2">
						<input
							type="checkbox"
							checked={!!draft.whatsapp_consent}
							onChange={(e) => setDraft({ ...draft, whatsapp_consent: e.target.checked ? 1 : 0 })}
						/>
						WhatsApp consent
					</label>
				</div>
				<div className="mt-4 flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={() => setEdit(false)}>
						Cancel
					</button>
					<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void saveProfile()}>
						{saving ? 'Saving…' : 'Save'}
					</button>
				</div>
			</Modal>

			<Modal open={addMemberOpen} onClose={() => setAddMemberOpen(false)} title="Add family member">
				<input className="nb-input mb-2" placeholder="Patient ID" value={memberPatient} onChange={(e) => setMemberPatient(e.target.value)} />
				<input className="nb-input mb-3" placeholder="Relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)} />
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
					Add
				</button>
			</Modal>
		</div>
	)
}
