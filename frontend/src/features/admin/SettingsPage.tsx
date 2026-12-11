import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { IconBuilding, IconClock, IconCrown, IconMessage, IconPrinter, IconQueueIcon } from './settingsIcons'
import { DaysPicker, Field, Section, Switch, useToast } from '@/components/ui/kit'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { GOVERNORATES, SPECIALTIES } from '@/lib/constants'
import { fmtDate, num } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeFileUpload, useFrappeGetCall, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { useSession } from '@/lib/session'

type Profile = Record<string, string | number | null> & {
	name: string
	can_edit: boolean
	counts: { doctors: number; staff: number; patients: number }
}

type TabId = 'profile' | 'hours' | 'desk' | 'whatsapp' | 'print' | 'plan'

const TABS: { id: TabId; label: string; icon: typeof IconBuilding }[] = [
	{ id: 'profile', label: 'Clinic profile', icon: IconBuilding },
	{ id: 'hours', label: 'Working hours', icon: IconClock },
	{ id: 'desk', label: 'Front desk & queue', icon: IconQueueIcon },
	{ id: 'whatsapp', label: 'WhatsApp', icon: IconMessage },
	{ id: 'print', label: 'Printing & branding', icon: IconPrinter },
	{ id: 'plan', label: 'Subscription', icon: IconCrown },
]

export function SettingsPage() {
	const toast = useToast()
	const { mutate: refreshSession } = useSession()
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Profile }>('nobatgy.api.saas.get_clinic_profile', undefined, 'clinic-profile')
	const { call, loading: saving } = useFrappePostCall('nobatgy.api.saas.update_clinic_profile')
	const profile = unwrapMessage<Profile>(data)
	const [tab, setTab] = useState<TabId>('profile')
	const [form, setForm] = useState<Record<string, string | number | null>>({})
	const [saveError, setSaveError] = useState<string | null>(null)
	const loaded = useRef(false)

	useEffect(() => {
		if (profile && !loaded.current) {
			setForm(profile)
			loaded.current = true
		}
	}, [profile])

	const v = (k: string) => (form[k] ?? '') as string
	const b = (k: string) => !!Number(form[k] || 0)
	const set = (k: string, value: string | number | null) => setForm((f) => ({ ...f, [k]: value }))
	const dirty = profile ? Object.keys(form).some((k) => (form[k] ?? '') !== (profile[k] ?? '')) : false

	async function save() {
		setSaveError(null)
		try {
			const changed: Record<string, unknown> = {}
			for (const k of Object.keys(form)) if ((form[k] ?? '') !== (profile?.[k] ?? '')) changed[k] = form[k]
			const res = await call({ values: changed })
			const next = unwrapMessage<Profile>(res)
			if (next) setForm(next)
			void mutate()
			refreshSession()
			toast.push(t('Settings saved'))
		} catch (e) {
			setSaveError(errMessage(e))
		}
	}

	if (isLoading && !profile) return <LoadingBlock rows={4} />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!profile) return null
	const readOnly = !profile.can_edit

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Clinic settings')}
				subtitle={t('Everything here applies to this clinic only.')}
				actions={
					!readOnly ? (
						<button type="button" className="nb-btn-primary" disabled={!dirty || saving} onClick={() => void save()}>
							{saving ? t('Saving…') : dirty ? t('Save changes') : t('Saved')}
						</button>
					) : null
				}
			/>
			{saveError ? <Alert tone="error">{saveError}</Alert> : null}

			<div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
				<nav className="nb-panel h-fit p-2">
					{TABS.map((x) => (
						<button
							key={x.id}
							type="button"
							onClick={() => setTab(x.id)}
							className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm font-semibold transition ${
								tab === x.id ? 'bg-brand text-white' : 'text-brand-deep/80 hover:bg-surface-muted'
							}`}
						>
							<x.icon size={17} />
							{t(x.label)}
						</button>
					))}
				</nav>

				<fieldset disabled={readOnly} className="min-w-0 space-y-5">
					{tab === 'profile' ? (
						<Section title={t('Clinic profile')} subtitle={t('Shown to patients on prescriptions, WhatsApp messages and queue pages.')}>
							<div className="grid gap-4 sm:grid-cols-2">
								<Field label={t('Clinic name (Arabic)')}>
									<input className="nb-input" dir="rtl" value={v('clinic_name_ar')} onChange={(e) => set('clinic_name_ar', e.target.value)} />
								</Field>
								<Field label={t('Clinic name (English)')} required>
									<input className="nb-input" dir="ltr" value={v('clinic_name')} onChange={(e) => set('clinic_name', e.target.value)} />
								</Field>
								<Field label={t('Specialty')}>
									<select className="nb-select" value={v('specialty')} onChange={(e) => set('specialty', e.target.value)}>
										{SPECIALTIES.map((s) => (
											<option key={s} value={s}>
												{t(s)}
											</option>
										))}
									</select>
								</Field>
								<Field label={t('Default language')}>
									<select className="nb-select" value={v('default_language')} onChange={(e) => set('default_language', e.target.value)}>
										<option value="Arabic">العربية</option>
										<option value="English">English</option>
									</select>
								</Field>
								<Field label={t('Phone')}>
									<input className="nb-input ltr-field" value={v('phone')} onChange={(e) => set('phone', e.target.value)} />
								</Field>
								<Field label={t('WhatsApp number')}>
									<input className="nb-input ltr-field" value={v('whatsapp_number')} onChange={(e) => set('whatsapp_number', e.target.value)} />
								</Field>
								<Field label={t('Email')}>
									<input className="nb-input ltr-field" type="email" value={v('email')} onChange={(e) => set('email', e.target.value)} />
								</Field>
								<Field label={t('Governorate')}>
									<select className="nb-select" value={v('governorate')} onChange={(e) => set('governorate', e.target.value)}>
										<option value="">—</option>
										{GOVERNORATES.map((g) => (
											<option key={g} value={g}>
												{t(g)}
											</option>
										))}
									</select>
								</Field>
								<Field label={t('City / Area')}>
									<input className="nb-input" value={v('city')} onChange={(e) => set('city', e.target.value)} />
								</Field>
								<Field label={t('Google Maps link')}>
									<input className="nb-input ltr-field" value={v('map_url')} onChange={(e) => set('map_url', e.target.value)} />
								</Field>
								<Field label={t('Address')} className="sm:col-span-2">
									<textarea className="nb-input min-h-[70px]" value={v('address')} onChange={(e) => set('address', e.target.value)} />
								</Field>
							</div>
						</Section>
					) : null}

					{tab === 'hours' ? (
						<Section title={t('Working hours')} subtitle={t('Used for booking slots and reminders.')}>
							<div className="space-y-4">
								<Field label={t('Working days')}>
									<DaysPicker value={v('working_days')} onChange={(x) => set('working_days', x)} />
								</Field>
								<div className="grid gap-4 sm:grid-cols-3">
									<Field label={t('Opens at')}>
										<input type="time" className="nb-input" value={v('opening_time').slice(0, 5)} onChange={(e) => set('opening_time', `${e.target.value}:00`)} />
									</Field>
									<Field label={t('Closes at')}>
										<input type="time" className="nb-input" value={v('closing_time').slice(0, 5)} onChange={(e) => set('closing_time', `${e.target.value}:00`)} />
									</Field>
									<Field label={t('Default slot (minutes)')}>
										<input type="number" min="5" step="5" className="nb-input" value={v('slot_minutes')} onChange={(e) => set('slot_minutes', Number(e.target.value))} />
									</Field>
								</div>
							</div>
						</Section>
					) : null}

					{tab === 'desk' ? (
						<Section title={t('Front desk & queue')}>
							<div className="divide-y divide-surface-line">
								<Switch checked={b('require_payment_before_inside')} onChange={(x) => set('require_payment_before_inside', x ? 1 : 0)} label={t('Collect payment before the patient enters')} description={t('Doctor cannot call a patient in until reception marks the visit paid.')} />
								<Switch checked={b('doctor_can_call_next')} onChange={(x) => set('doctor_can_call_next', x ? 1 : 0)} label={t('Doctors can call the next patient')} description={t('Lets doctors move patients from Waiting to Inside themselves.')} />
								<Switch checked={b('allow_multiple_inside')} onChange={(x) => set('allow_multiple_inside', x ? 1 : 0)} label={t('Allow more than one patient inside per doctor')} />
								<Switch checked={b('reception_queue_alert_sound')} onChange={(x) => set('reception_queue_alert_sound', x ? 1 : 0)} label={t('Play a sound when a patient starts waiting')} />
								<Switch checked={b('allow_shared_mobile')} onChange={(x) => set('allow_shared_mobile', x ? 1 : 0)} label={t('Allow family members to share one mobile')} description={t('Common for children and elderly patients.')} />
							</div>
							<div className="mt-4 grid gap-4 sm:grid-cols-2">
								<Field label={t('Queue link stays valid (hours after the day ends)')}>
									<input type="number" min="0" className="nb-input" value={v('queue_link_extra_hours')} onChange={(e) => set('queue_link_extra_hours', Number(e.target.value))} />
								</Field>
								<Field label={t('Investigation upload link expiry (hours)')}>
									<input type="number" min="1" className="nb-input" value={v('investigation_upload_expiry_hours')} onChange={(e) => set('investigation_upload_expiry_hours', Number(e.target.value))} />
								</Field>
							</div>
						</Section>
					) : null}

					{tab === 'whatsapp' ? (
						<Section title={t('WhatsApp automation')} subtitle={t('Messages are sent from the Nobatgy business number on behalf of your clinic.')}>
							<div className="divide-y divide-surface-line">
								<Switch checked={b('whatsapp_enabled')} onChange={(x) => set('whatsapp_enabled', x ? 1 : 0)} label={t('Send WhatsApp messages to patients')} description={t('Booking confirmations, reminders, and shared prescriptions.')} />
								<Switch checked={b('no_show_recovery_enabled')} onChange={(x) => set('no_show_recovery_enabled', x ? 1 : 0)} label={t('Message patients who miss their appointment')} />
							</div>
							<div className="mt-4 grid gap-4 sm:grid-cols-3">
								<Field label={t('Reminder before visit (hours)')}>
									<input type="number" min="0" className="nb-input" value={v('reminder_hours_before')} onChange={(e) => set('reminder_hours_before', Number(e.target.value))} />
								</Field>
								<Field label={t('No-show cooldown (days)')}>
									<input type="number" min="0" className="nb-input" value={v('no_show_cooldown_days')} onChange={(e) => set('no_show_cooldown_days', Number(e.target.value))} />
								</Field>
								<Field label={t('Shared document expiry (hours)')}>
									<input type="number" min="1" className="nb-input" value={v('document_share_expiry_hours')} onChange={(e) => set('document_share_expiry_hours', Number(e.target.value))} />
								</Field>
							</div>
						</Section>
					) : null}

					{tab === 'print' ? (
						<Section title={t('Printing & branding')}>
							<div className="grid gap-5 sm:grid-cols-2">
								<ImageField label={t('Clinic logo')} field="logo" clinic={profile.name} value={v('logo')} onChange={(url) => set('logo', url)} disabled={readOnly} />
								<ImageField label={t('Clinic stamp')} field="stamp" clinic={profile.name} value={v('stamp')} onChange={(url) => set('stamp', url)} disabled={readOnly} />
								<Field label={t('Brand color')}>
									<input type="color" className="h-10 w-24 cursor-pointer rounded-lg border border-surface-line bg-paper p-1" value={v('brand_color') || '#001427'} onChange={(e) => set('brand_color', e.target.value)} />
								</Field>
								<div />
								<Field label={t('Prescription header note')} hint={t('e.g. working hours, branches, or booking number.')}>
									<textarea className="nb-input min-h-[70px]" value={v('print_header')} onChange={(e) => set('print_header', e.target.value)} />
								</Field>
								<Field label={t('Prescription footer note')}>
									<textarea className="nb-input min-h-[70px]" value={v('print_footer')} onChange={(e) => set('print_footer', e.target.value)} />
								</Field>
							</div>
						</Section>
					) : null}

					{tab === 'plan' ? (
						<Section title={t('Subscription')}>
							<div className="grid gap-4 sm:grid-cols-3">
								<div className="rounded-lg border border-surface-line p-4">
									<p className="text-xs text-ink/55">{t('Plan')}</p>
									<p className="mt-1 text-xl font-bold text-brand">{t(String(profile.plan || 'Trial'))}</p>
								</div>
								<div className="rounded-lg border border-surface-line p-4">
									<p className="text-xs text-ink/55">{t('Status')}</p>
									<p className="mt-1 text-xl font-bold text-brand">{t(String(profile.subscription_status || ''))}</p>
									{profile.trial_ends_on ? <p className="mt-1 text-xs text-ink/55">{t('Trial ends {date}', { date: fmtDate(String(profile.trial_ends_on)) })}</p> : null}
								</div>
								<div className="rounded-lg border border-surface-line p-4">
									<p className="text-xs text-ink/55">{t('Usage')}</p>
									<p className="mt-1 text-sm">
										{t('{n} doctors', { n: num(profile.counts.doctors) })}
										{Number(profile.max_doctors) ? ` / ${num(profile.max_doctors)}` : ''}
									</p>
									<p className="text-sm">
										{t('{n} team members', { n: num(profile.counts.staff) })}
										{Number(profile.max_staff) ? ` / ${num(profile.max_staff)}` : ''}
									</p>
									<p className="text-sm">{t('{n} patients', { n: num(profile.counts.patients) })}</p>
								</div>
							</div>
							<p className="mt-4 text-sm text-ink/60">{t('To upgrade or renew, contact Nobatgy support.')}</p>
						</Section>
					) : null}
				</fieldset>
			</div>
		</div>
	)
}

function ImageField({ label, field, clinic, value, onChange, disabled }: { label: string; field: string; clinic: string; value: string; onChange: (url: string) => void; disabled?: boolean }) {
	const { upload, loading } = useFrappeFileUpload()
	const [error, setError] = useState<string | null>(null)
	const input = useRef<HTMLInputElement>(null)

	async function onFile(file?: File) {
		if (!file) return
		setError(null)
		try {
			const res = await upload(file, { doctype: 'Clinic', docname: clinic, fieldname: field, isPrivate: false })
			onChange(res.file_url)
		} catch (e) {
			setError(errMessage(e))
		}
	}

	return (
		<div className="space-y-2">
			<span className="nb-label">{label}</span>
			<div className="flex items-center gap-3">
				<div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border border-dashed border-surface-line bg-surface">
					{value ? <img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-xs text-ink/40">{t('None')}</span>}
				</div>
				<div className="space-y-1">
					<button type="button" className="nb-btn-ghost !py-1.5 text-xs" disabled={disabled || loading} onClick={() => input.current?.click()}>
						{loading ? t('Uploading…') : t('Upload image')}
					</button>
					{value && !disabled ? (
						<button type="button" className="block text-xs text-danger-text hover:underline" onClick={() => onChange('')}>
							{t('Remove')}
						</button>
					) : null}
				</div>
				<input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
			</div>
			{error ? <p className="text-xs text-danger-text">{error}</p> : null}
		</div>
	)
}
