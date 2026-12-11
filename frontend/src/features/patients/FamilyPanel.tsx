import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { IconCheck, IconPlus, IconSearch, IconTrash, IconUserPlus, IconUsers } from '@/components/ui/Icons'
import { Avatar, Field, Segmented, Switch, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { ageFromDob } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import type { FamilyMember, PatientSearchHit } from '@/lib/types'

export const RELATIONSHIPS = [
	'Spouse',
	'Son',
	'Daughter',
	'Father',
	'Mother',
	'Brother',
	'Sister',
	'Grandfather',
	'Grandmother',
	'Grandson',
	'Granddaughter',
	'Guardian',
	'Other',
] as const

/** Suggest the sex that usually goes with a relationship. */
function sexFor(rel: string): string {
	if (['Son', 'Father', 'Brother', 'Grandfather', 'Grandson'].includes(rel)) return 'Male'
	if (['Daughter', 'Mother', 'Sister', 'Grandmother', 'Granddaughter'].includes(rel)) return 'Female'
	return ''
}

export function FamilyPanel({ patient, patientName, patientMobile }: { patient: string; patientName?: string; patientMobile?: string }) {
	const toast = useToast()
	const [open, setOpen] = useState(false)
	const { data, mutate, isLoading } = useFrappeGetCall<{ message: FamilyMember[] }>(
		'nobatgy.api.family.get_family_members',
		{ patient },
		`family-${patient}`
	)
	const { call: removeFromFamily } = useFrappePostCall('nobatgy.api.family.remove_from_family')
	const members = unwrapMessage<FamilyMember[]>(data) || []
	const others = members.filter((m) => !m.is_self)
	const familyTitle = members[0]?.family_title

	async function remove(m: FamilyMember) {
		try {
			await removeFromFamily({ family: m.family, patient: m.patient })
			toast.push(t('{name} removed from the family', { name: m.patient_name || m.patient }))
			void mutate()
		} catch (e) {
			toast.push(errMessage(e), 'error')
		}
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h3 className="text-base font-bold text-brand">{familyTitle || t('Family')}</h3>
					<p className="text-xs text-ink/55">{t('Family members can share one mobile number and are easy to book together.')}</p>
				</div>
				<button type="button" className="nb-btn-accent" onClick={() => setOpen(true)}>
					<IconUserPlus size={16} />
					{t('Add family member')}
				</button>
			</div>

			{isLoading ? <div className="nb-skeleton h-20" /> : null}
			{!isLoading && !others.length ? (
				<button
					type="button"
					onClick={() => setOpen(true)}
					className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-surface-line px-4 py-8 text-center transition hover:border-brand/40 hover:bg-surface"
				>
					<span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand/10 text-brand">
						<IconUsers size={20} />
					</span>
					<span className="font-semibold text-brand-deep">{t('No family members yet')}</span>
					<span className="text-xs text-ink/55">{t('Add a spouse, children or parents in a few seconds.')}</span>
				</button>
			) : null}

			{others.length ? (
				<ul className="grid gap-3 sm:grid-cols-2">
					{others.map((m) => (
						<li key={m.patient} className="flex items-center gap-3 rounded-xl border border-surface-line bg-paper px-4 py-3">
							<Avatar name={m.patient_name} size={40} />
							<div className="min-w-0 flex-1">
								<Link to={`/patients/${encodeURIComponent(m.patient)}`} className="block truncate font-semibold text-brand hover:underline">
									{m.patient_name || m.patient}
								</Link>
								<p className="text-xs text-ink/55">
									<span className="nb-chip me-1 bg-brand/10 text-brand">{t(m.relationship || 'Other')}</span>
									{[m.sex ? t(m.sex) : '', ageFromDob(m.dob)].filter(Boolean).join(' · ')}
								</p>
								{m.mobile ? <p className="ltr-field mt-0.5 text-xs text-ink/45">{m.mobile}</p> : null}
							</div>
							<button type="button" className="nb-btn-ghost !px-2 !py-1.5 text-ink/50 hover:text-danger-text" aria-label={t('Remove')} title={t('Remove from family')} onClick={() => void remove(m)}>
								<IconTrash size={15} />
							</button>
						</li>
					))}
				</ul>
			) : null}

			{open ? (
				<AddFamilyMemberModal
					patient={patient}
					patientName={patientName}
					patientMobile={patientMobile}
					existing={members.map((m) => m.patient)}
					onClose={() => setOpen(false)}
					onAdded={(name) => {
						setOpen(false)
						toast.push(t('{name} added to the family', { name }))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}

function AddFamilyMemberModal({
	patient,
	patientName,
	patientMobile,
	existing,
	onClose,
	onAdded,
}: {
	patient: string
	patientName?: string
	patientMobile?: string
	existing: string[]
	onClose: () => void
	onAdded: (name: string) => void
}) {
	const [mode, setMode] = useState<'new' | 'existing'>('new')
	const [relationship, setRelationship] = useState<string>('Son')
	const [error, setError] = useState<string | null>(null)
	const lastName = (patientName || '').trim().split(/\s+/).slice(1).join(' ')
	const [person, setPerson] = useState({ first_name: '', last_name: lastName, sex: 'Male', dob: '', mobile: '', sameMobile: true })
	const [query, setQuery] = useState('')
	const [hits, setHits] = useState<PatientSearchHit[]>([])
	const [picked, setPicked] = useState<PatientSearchHit | null>(null)
	const { call: search } = useFrappePostCall('nobatgy.api.patient.search_patients')
	const { call: add, loading } = useFrappePostCall('nobatgy.api.family.add_family_member')

	useEffect(() => {
		if (mode !== 'existing' || query.trim().length < 2) {
			setHits([])
			return
		}
		const id = window.setTimeout(() => {
			void search({ query: query.trim(), limit: 8 })
				.then((r) => setHits((unwrapMessage<PatientSearchHit[]>(r) || []).filter((h) => !existing.includes(h.name))))
				.catch(() => setHits([]))
		}, 250)
		return () => window.clearTimeout(id)
	}, [query, mode, search, existing])

	function chooseRelationship(rel: string) {
		setRelationship(rel)
		const sex = sexFor(rel)
		if (sex) setPerson((p) => ({ ...p, sex }))
	}

	async function submit() {
		setError(null)
		try {
			if (mode === 'existing') {
				if (!picked) {
					setError(t('Choose a patient from the search results.'))
					return
				}
				await add({ patient, relationship, member: picked.name })
				onAdded(picked.patient_name || picked.name)
			} else {
				if (!person.first_name.trim()) {
					setError(t('First name is required'))
					return
				}
				await add({
					patient,
					relationship,
					new_member: {
						first_name: person.first_name.trim(),
						last_name: person.last_name.trim(),
						sex: person.sex,
						dob: person.dob || undefined,
						mobile: person.sameMobile ? undefined : person.mobile.trim(),
					},
				})
				onAdded(`${person.first_name} ${person.last_name}`.trim())
			}
		} catch (e) {
			setError(errMessage(e))
		}
	}

	return (
		<Modal
			open
			wide
			onClose={onClose}
			title={t('Add family member')}
			footer={
				<div className="flex items-center justify-between gap-2">
					<p className="text-xs text-ink/55">{t('Relationship to {name}', { name: patientName || patient })}</p>
					<div className="flex gap-2">
						<button type="button" className="nb-btn-ghost" onClick={onClose}>
							{t('Cancel')}
						</button>
						<button type="button" className="nb-btn-primary" disabled={loading} onClick={() => void submit()}>
							<IconCheck size={16} />
							{loading ? t('Saving…') : t('Add to family')}
						</button>
					</div>
				</div>
			}
		>
			<div className="space-y-5">
				{error ? <Alert tone="error">{error}</Alert> : null}

				<div>
					<p className="nb-label mb-2">{t('Who is this person to {name}?', { name: (patientName || '').split(' ')[0] || t('the patient') })}</p>
					<div className="flex flex-wrap gap-1.5">
						{RELATIONSHIPS.map((rel) => (
							<button
								key={rel}
								type="button"
								onClick={() => chooseRelationship(rel)}
								className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
									relationship === rel ? 'border-brand bg-brand text-white' : 'border-surface-line bg-paper text-ink/70 hover:border-brand/40'
								}`}
							>
								{t(rel)}
							</button>
						))}
					</div>
				</div>

				<Segmented<'new' | 'existing'>
					value={mode}
					onChange={(v) => {
						setMode(v)
						setError(null)
					}}
					options={[
						{ value: 'new', label: t('New person') },
						{ value: 'existing', label: t('Already a patient') },
					]}
				/>

				{mode === 'new' ? (
					<div className="space-y-4">
						<div className="grid gap-3 sm:grid-cols-2">
							<Field label={t('First name')} required>
								<input className="nb-input" autoFocus value={person.first_name} onChange={(e) => setPerson({ ...person, first_name: e.target.value })} />
							</Field>
							<Field label={t('Family name')}>
								<input className="nb-input" value={person.last_name} onChange={(e) => setPerson({ ...person, last_name: e.target.value })} />
							</Field>
							<Field label={t('Sex')}>
								<Segmented<string>
									value={person.sex}
									onChange={(v) => setPerson({ ...person, sex: v })}
									options={[
										{ value: 'Male', label: t('Male') },
										{ value: 'Female', label: t('Female') },
									]}
								/>
							</Field>
							<Field label={t('Date of birth')}>
								<input type="date" className="nb-input" max={new Date().toISOString().slice(0, 10)} value={person.dob} onChange={(e) => setPerson({ ...person, dob: e.target.value })} />
							</Field>
						</div>
						<div className="rounded-lg border border-surface-line px-4">
							<Switch
								checked={person.sameMobile}
								onChange={(v) => setPerson({ ...person, sameMobile: v })}
								label={t('Use the same mobile number')}
								description={patientMobile ? t('Shares {mobile} — ideal for children.', { mobile: patientMobile }) : undefined}
							/>
						</div>
						{!person.sameMobile ? (
							<Field label={t('Mobile')} required>
								<input className="nb-input ltr-field" inputMode="tel" value={person.mobile} onChange={(e) => setPerson({ ...person, mobile: e.target.value })} placeholder="01xxxxxxxxx" />
							</Field>
						) : null}
					</div>
				) : (
					<div className="space-y-3">
						<div className="relative">
							<IconSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/40" />
							<input className="nb-input ps-9" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search by name or mobile number')} />
						</div>
						{query.trim().length >= 2 && !hits.length ? (
							<p className="rounded-lg bg-surface px-3 py-4 text-center text-sm text-ink/55">
								{t('No matching patients.')}{' '}
								<button type="button" className="font-semibold text-accent hover:underline" onClick={() => setMode('new')}>
									<IconPlus size={12} className="me-0.5 inline" />
									{t('Add as a new person')}
								</button>
							</p>
						) : null}
						<ul className="max-h-72 space-y-1.5 overflow-y-auto">
							{hits.map((h) => {
								const on = picked?.name === h.name
								return (
									<li key={h.name}>
										<button
											type="button"
											onClick={() => setPicked(h)}
											className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-start transition ${
												on ? 'border-brand bg-brand/5 ring-2 ring-brand/15' : 'border-surface-line hover:border-brand/30'
											}`}
										>
											<Avatar name={h.patient_name} size={34} />
											<span className="min-w-0 flex-1">
												<span className="block truncate font-semibold">{h.patient_name}</span>
												<span className="ltr-field block text-xs text-ink/50">
													{[h.mobile, h.sex ? t(h.sex) : '', ageFromDob(h.dob)].filter(Boolean).join(' · ')}
												</span>
											</span>
											{on ? <IconCheck size={18} className="text-brand" /> : null}
										</button>
									</li>
								)
							})}
						</ul>
					</div>
				)}
			</div>
		</Modal>
	)
}
