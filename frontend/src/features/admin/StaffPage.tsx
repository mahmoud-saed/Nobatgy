import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { IconCrown, IconKey, IconPlus, IconStethoscope, IconUserGear } from '@/components/ui/Icons'
import { Avatar, Field, Section, Switch, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { CLINIC_ROLES, roleDescription, SPECIALTIES } from '@/lib/constants'
import { fmtDate, fmtDateTime } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { useSession, type ClinicRole } from '@/lib/session'

type Member = {
	name: string
	user: string
	full_name: string
	role: ClinicRole
	status: 'Active' | 'Inactive'
	mobile?: string
	joined_on?: string
	last_login?: string
	user_image?: string
	doctor?: { name: string; doctor_name: string; specialty?: string } | null
	is_me: boolean
}

const ROLE_TONE: Record<string, string> = {
	Owner: 'bg-brand text-white',
	Admin: 'bg-brand/10 text-brand',
	Doctor: 'bg-info-surface text-info-text',
	Receptionist: 'bg-warning-surface text-warning-text',
	Nurse: 'bg-success-surface text-success-text',
	Accountant: 'bg-surface-muted text-brand-deep',
}

export function StaffPage() {
	const { session } = useSession()
	const toast = useToast()
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Member[] }>('nobatgy.api.saas.list_members', undefined, 'clinic-members')
	const members = unwrapMessage<Member[]>(data) || []
	const [adding, setAdding] = useState(false)
	const [editing, setEditing] = useState<Member | null>(null)
	const [resetting, setResetting] = useState<Member | null>(null)
	const iAmOwner = session?.clinic_role === 'Owner'
	const active = members.filter((m) => m.status === 'Active')

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Team')}
				subtitle={t('Everyone who works at this clinic and what they can access.')}
				actions={
					<button type="button" className="nb-btn-accent" onClick={() => setAdding(true)}>
						<IconPlus size={16} />
						{t('Add team member')}
					</button>
				}
			/>

			<div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
				{CLINIC_ROLES.map((r) => (
					<div key={r} className="nb-panel px-3 py-3">
						<p className="text-xs font-semibold text-ink/55">{t(r)}</p>
						<p className="tabular mt-1 text-xl font-bold text-brand">{active.filter((m) => m.role === r).length}</p>
					</div>
				))}
			</div>

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading ? <LoadingBlock /> : null}

			<Section padded={false}>
				<ul className="divide-y divide-surface-line">
					{members.map((m) => (
						<li key={m.name} className={`flex flex-wrap items-center gap-4 px-5 py-4 ${m.status === 'Inactive' ? 'opacity-55' : ''}`}>
							<Avatar name={m.full_name} image={m.user_image} size={42} />
							<div className="min-w-0 flex-1">
								<p className="flex flex-wrap items-center gap-2 font-semibold">
									{m.full_name}
									{m.is_me ? <span className="nb-chip bg-surface-muted text-ink/60">{t('You')}</span> : null}
									{m.role === 'Owner' ? <IconCrown size={14} className="text-accent" /> : null}
								</p>
								<p className="ltr-field truncate text-xs text-ink/50">{m.user}</p>
								<p className="mt-1 text-xs text-ink/45">
									{m.last_login ? t('Last active {when}', { when: fmtDateTime(m.last_login) }) : t('Never signed in')}
									{m.joined_on ? ` · ${t('Joined {when}', { when: fmtDate(m.joined_on) })}` : ''}
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<span className={`nb-chip ${ROLE_TONE[m.role] || ''}`}>{t(m.role)}</span>
								{m.doctor ? (
									<span className="nb-chip bg-info-surface text-info-text">
										<IconStethoscope size={12} className="me-1" />
										{m.doctor.specialty ? t(m.doctor.specialty) : t('Doctor')}
									</span>
								) : null}
								{m.status === 'Inactive' ? <span className="nb-chip bg-danger-surface text-danger-text">{t('Inactive')}</span> : null}
							</div>
							<div className="flex gap-2">
								{(m.role !== 'Owner' || iAmOwner) && (
									<button type="button" className="nb-btn-ghost !py-1.5 text-xs" onClick={() => setEditing(m)}>
										<IconUserGear size={15} />
										{t('Edit')}
									</button>
								)}
								{!m.is_me && (m.role !== 'Owner' || iAmOwner) ? (
									<button type="button" className="nb-btn-ghost !py-1.5 text-xs" onClick={() => setResetting(m)}>
										<IconKey size={15} />
										{t('Password')}
									</button>
								) : null}
							</div>
						</li>
					))}
				</ul>
			</Section>

			<AddMemberModal
				open={adding}
				canAddOwner={iAmOwner}
				onClose={() => setAdding(false)}
				onSaved={() => {
					setAdding(false)
					toast.push(t('Team member added'))
					void mutate()
				}}
			/>
			{editing ? (
				<EditMemberModal
					member={editing}
					canSetOwner={iAmOwner}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null)
						toast.push(t('Changes saved'))
						void mutate()
					}}
				/>
			) : null}
			{resetting ? (
				<ResetPasswordModal
					member={resetting}
					onClose={() => setResetting(null)}
					onSaved={() => {
						setResetting(null)
						toast.push(t('Password updated'))
					}}
				/>
			) : null}
		</div>
	)
}

function RolePicker({ value, onChange, allowOwner }: { value: string; onChange: (r: ClinicRole) => void; allowOwner: boolean }) {
	return (
		<div className="grid gap-2 sm:grid-cols-2">
			{CLINIC_ROLES.filter((r) => allowOwner || r !== 'Owner').map((r) => (
				<button
					key={r}
					type="button"
					aria-pressed={value === r}
					onClick={() => onChange(r)}
					className={`rounded-lg border px-3 py-2.5 text-start transition ${
						value === r ? 'border-brand bg-brand/5 ring-2 ring-brand/15' : 'border-surface-line hover:border-brand/30'
					}`}
				>
					<span className="block text-sm font-semibold">{t(r)}</span>
					<span className="block text-xs text-ink/55">{roleDescription(r)}</span>
				</button>
			))}
		</div>
	)
}

function AddMemberModal({ open, onClose, onSaved, canAddOwner }: { open: boolean; onClose: () => void; onSaved: () => void; canAddOwner: boolean }) {
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.add_member')
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState({ full_name: '', email: '', mobile: '', role: 'Receptionist' as ClinicRole, password: '', is_doctor: false, specialty: '' })

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await call({ ...form, is_doctor: form.is_doctor || form.role === 'Doctor' ? 1 : 0, specialty: form.specialty || undefined })
			setForm({ full_name: '', email: '', mobile: '', role: 'Receptionist', password: '', is_doctor: false, specialty: '' })
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	const doctorish = form.role === 'Doctor' || form.is_doctor
	return (
		<Modal
			open={open}
			onClose={onClose}
			wide
			title={t('Add team member')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="add-member" className="nb-btn-primary" disabled={loading}>
						{loading ? t('Saving…') : t('Add member')}
					</button>
				</div>
			}
		>
			<form id="add-member" className="space-y-4" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label={t('Full name')} required>
						<input className="nb-input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
					</Field>
					<Field label={t('Mobile')}>
						<input className="nb-input ltr-field" inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
					</Field>
					<Field label={t('Email (used to sign in)')} required>
						<input className="nb-input ltr-field" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
					</Field>
					<Field label={t('Initial password')} hint={t('Leave empty if this person already has a Nobatgy account.')}>
						<input className="nb-input ltr-field" type="text" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
					</Field>
				</div>
				<Field label={t('Role')} required>
					<RolePicker value={form.role} onChange={(role) => setForm({ ...form, role })} allowOwner={canAddOwner} />
				</Field>
				{form.role !== 'Doctor' ? (
					<div className="rounded-lg border border-surface-line px-4">
						<Switch checked={form.is_doctor} onChange={(v) => setForm({ ...form, is_doctor: v })} label={t('Also consults patients')} description={t('Creates a doctor profile for this person.')} />
					</div>
				) : null}
				{doctorish ? (
					<Field label={t('Specialty')}>
						<select className="nb-select" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })}>
							<option value="">{t('Same as clinic')}</option>
							{SPECIALTIES.map((s) => (
								<option key={s} value={s}>
									{t(s)}
								</option>
							))}
						</select>
					</Field>
				) : null}
			</form>
		</Modal>
	)
}

function EditMemberModal({ member, onClose, onSaved, canSetOwner }: { member: Member; onClose: () => void; onSaved: () => void; canSetOwner: boolean }) {
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.update_member')
	const [error, setError] = useState<string | null>(null)
	const [role, setRole] = useState<ClinicRole>(member.role)
	const [status, setStatus] = useState(member.status)
	const [mobile, setMobile] = useState(member.mobile || '')
	const [isDoctor, setIsDoctor] = useState(!!member.doctor)

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await call({ member: member.name, role, status, mobile, is_doctor: isDoctor || role === 'Doctor' ? 1 : 0 })
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open
			onClose={onClose}
			wide
			title={member.full_name}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="edit-member" className="nb-btn-primary" disabled={loading}>
						{loading ? t('Saving…') : t('Save changes')}
					</button>
				</div>
			}
		>
			<form id="edit-member" className="space-y-4" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<Field label={t('Role')}>
					<RolePicker value={role} onChange={setRole} allowOwner={canSetOwner} />
				</Field>
				<Field label={t('Mobile')}>
					<input className="nb-input ltr-field" value={mobile} onChange={(e) => setMobile(e.target.value)} />
				</Field>
				<div className="divide-y divide-surface-line rounded-lg border border-surface-line px-4">
					{role !== 'Doctor' ? (
						<Switch checked={isDoctor} onChange={setIsDoctor} label={t('Also consults patients')} description={t('Creates a doctor profile for this person.')} />
					) : null}
					{!member.is_me ? (
						<Switch
							checked={status === 'Active'}
							onChange={(v) => setStatus(v ? 'Active' : 'Inactive')}
							label={t('Active')}
							description={t('Inactive members cannot open this clinic.')}
						/>
					) : null}
				</div>
			</form>
		</Modal>
	)
}

function ResetPasswordModal({ member, onClose, onSaved }: { member: Member; onClose: () => void; onSaved: () => void }) {
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.reset_member_password')
	const [error, setError] = useState<string | null>(null)
	const [password, setPassword] = useState('')

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await call({ member: member.name, new_password: password })
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open
			onClose={onClose}
			title={t('Set a new password')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="reset-pass" className="nb-btn-primary" disabled={loading || password.length < 8}>
						{t('Update password')}
					</button>
				</div>
			}
		>
			<form id="reset-pass" className="space-y-4" onSubmit={submit}>
				<p className="text-sm text-ink/65">{t('Share the new password with {name} securely.', { name: member.full_name })}</p>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<Field label={t('New password')} hint={t('At least 8 characters.')}>
					<input className="nb-input ltr-field" type="text" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
				</Field>
			</form>
		</Modal>
	)
}
