import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { IconClock, IconDoorOpen, IconPencil, IconPlus, IconStethoscope, IconUser } from '@/components/ui/Icons'
import { Avatar, DaysPicker, Field, Switch, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { SPECIALTIES } from '@/lib/constants'
import { fmtTime } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { localized, t } from '@/lib/i18n'

type Doctor = {
	name: string
	doctor_name: string
	doctor_name_ar?: string
	title_prefix?: string
	specialty?: string
	status: 'Active' | 'Inactive'
	user?: string
	mobile?: string
	email?: string
	working_days?: string
	start_time?: string
	end_time?: string
	room?: string
	color?: string
	qualifications?: string
	bio?: string
}

export function DoctorsPage() {
	const toast = useToast()
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Doctor[] }>('nobatgy.api.saas.list_doctors', { include_inactive: 1 }, 'doctors-all')
	const doctors = unwrapMessage<Doctor[]>(data) || []
	const [editing, setEditing] = useState<Doctor | 'new' | null>(null)

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Doctors')}
				subtitle={t('Profiles, schedules and rooms. Doctors with a login are managed from Team.')}
				actions={
					<>
						<Link to="/staff" className="nb-btn-ghost">
							<IconUser size={16} />
							{t('Team')}
						</Link>
						<button type="button" className="nb-btn-accent" onClick={() => setEditing('new')}>
							<IconPlus size={16} />
							{t('Add doctor')}
						</button>
					</>
				}
			/>
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading ? <LoadingBlock /> : null}
			{!isLoading && !doctors.length ? <EmptyState title={t('No doctors yet')} body={t('Add the doctors who consult at your clinic.')} /> : null}

			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{doctors.map((d) => (
					<article key={d.name} className={`nb-panel relative overflow-hidden ${d.status === 'Inactive' ? 'opacity-60' : ''}`}>
						<div className="h-1.5" style={{ background: d.color || 'var(--brand-deep)' }} />
						<div className="space-y-4 px-5 py-4">
							<div className="flex items-start gap-3">
								<Avatar name={d.doctor_name} size={48} />
								<div className="min-w-0 flex-1">
									<p className="truncate text-lg font-bold text-brand">
										{t(d.title_prefix || 'Dr.')} {localized(d.doctor_name, d.doctor_name_ar)}
									</p>
									<p className="text-sm text-ink/60">{d.specialty ? t(d.specialty) : '—'}</p>
								</div>
								<button type="button" className="nb-btn-ghost !px-2 !py-1.5" onClick={() => setEditing(d)} aria-label={t('Edit')}>
									<IconPencil size={15} />
								</button>
							</div>
							<dl className="space-y-2 text-sm">
								<div className="flex items-center gap-2 text-ink/70">
									<IconClock size={15} className="text-ink/40" />
									{d.start_time && d.end_time ? `${fmtTime(d.start_time)} – ${fmtTime(d.end_time)}` : t('Clinic hours')}
								</div>
								<div className="flex flex-wrap gap-1">
									{(d.working_days || '').split(',').filter(Boolean).map((day) => (
										<span key={day} className="nb-chip bg-surface-muted text-brand-deep">
											{t(day)}
										</span>
									))}
								</div>
								{d.room ? (
									<div className="flex items-center gap-2 text-ink/70">
										<IconDoorOpen size={15} className="text-ink/40" />
										{t('Room {room}', { room: d.room })}
									</div>
								) : null}
							</dl>
							<div className="flex items-center justify-between border-t border-surface-line pt-3 text-xs">
								<span className={`nb-chip ${d.user ? 'bg-success-surface text-success-text' : 'bg-surface-muted text-ink/55'}`}>
									{d.user ? t('Has login') : t('No login')}
								</span>
								<span className={`nb-chip ${d.status === 'Active' ? 'bg-brand/10 text-brand' : 'bg-danger-surface text-danger-text'}`}>{t(d.status)}</span>
							</div>
						</div>
					</article>
				))}
			</div>

			{editing ? (
				<DoctorModal
					doctor={editing === 'new' ? null : editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null)
						toast.push(t('Doctor saved'))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}

function DoctorModal({ doctor, onClose, onSaved }: { doctor: Doctor | null; onClose: () => void; onSaved: () => void }) {
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.save_doctor')
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState<Partial<Doctor>>(
		doctor || { title_prefix: 'Dr.', status: 'Active', working_days: 'Sat,Sun,Mon,Tue,Wed,Thu', start_time: '17:00:00', end_time: '22:00:00', color: '#2f4858' }
	)
	const set = <K extends keyof Doctor>(k: K, v: Doctor[K]) => setForm((f) => ({ ...f, [k]: v }))

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await call({ name: doctor?.name, values: form })
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open
			wide
			onClose={onClose}
			title={doctor ? t('Edit doctor') : t('Add doctor')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="doctor-form" className="nb-btn-primary" disabled={loading}>
						{loading ? t('Saving…') : t('Save')}
					</button>
				</div>
			}
		>
			<form id="doctor-form" className="space-y-4" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-4 sm:grid-cols-[8rem_1fr_1fr]">
					<Field label={t('Title')}>
						<select className="nb-select" value={form.title_prefix || 'Dr.'} onChange={(e) => set('title_prefix', e.target.value)}>
							{['Dr.', 'Prof.', 'Consultant', 'Specialist'].map((p) => (
								<option key={p} value={p}>
									{t(p)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t('Name (English)')} required>
						<input className="nb-input" dir="ltr" required value={form.doctor_name || ''} onChange={(e) => set('doctor_name', e.target.value)} />
					</Field>
					<Field label={t('Name (Arabic)')}>
						<input className="nb-input" dir="rtl" value={form.doctor_name_ar || ''} onChange={(e) => set('doctor_name_ar', e.target.value)} />
					</Field>
				</div>
				<div className="grid gap-4 sm:grid-cols-3">
					<Field label={t('Specialty')}>
						<select className="nb-select" value={form.specialty || ''} onChange={(e) => set('specialty', e.target.value)}>
							<option value="">—</option>
							{SPECIALTIES.map((s) => (
								<option key={s} value={s}>
									{t(s)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t('Mobile')}>
						<input className="nb-input ltr-field" value={form.mobile || ''} onChange={(e) => set('mobile', e.target.value)} />
					</Field>
					<Field label={t('Room')}>
						<input className="nb-input" value={form.room || ''} onChange={(e) => set('room', e.target.value)} />
					</Field>
				</div>
				<Field label={t('Working days')}>
					<DaysPicker value={form.working_days || ''} onChange={(v) => set('working_days', v)} />
				</Field>
				<div className="grid gap-4 sm:grid-cols-3">
					<Field label={t('From')}>
						<input type="time" className="nb-input" value={(form.start_time || '').slice(0, 5)} onChange={(e) => set('start_time', `${e.target.value}:00`)} />
					</Field>
					<Field label={t('To')}>
						<input type="time" className="nb-input" value={(form.end_time || '').slice(0, 5)} onChange={(e) => set('end_time', `${e.target.value}:00`)} />
					</Field>
					<Field label={t('Calendar color')}>
						<input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-surface-line bg-paper p-1" value={form.color || '#2f4858'} onChange={(e) => set('color', e.target.value)} />
					</Field>
				</div>
				<Field label={t('Qualifications')} hint={t('Printed under the doctor name on prescriptions.')}>
					<textarea className="nb-input min-h-[70px]" value={form.qualifications || ''} onChange={(e) => set('qualifications', e.target.value)} />
				</Field>
				<div className="rounded-lg border border-surface-line px-4">
					<Switch checked={form.status !== 'Inactive'} onChange={(v) => set('status', v ? 'Active' : 'Inactive')} label={t('Active')} description={t('Inactive doctors are hidden from booking.')} />
				</div>
				{doctor?.user ? (
					<p className="flex items-center gap-2 text-xs text-ink/55">
						<IconStethoscope size={14} />
						{t('Signs in as {email}', { email: doctor.user })}
					</p>
				) : null}
			</form>
		</Modal>
	)
}
