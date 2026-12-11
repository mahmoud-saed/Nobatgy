import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { BrandMark } from '@/components/layout/BrandMark'
import { Field, Switch } from '@/components/ui/kit'
import { GOVERNORATES, SPECIALTIES } from '@/lib/constants'
import { errMessage, useFrappePostCall } from '@/lib/frappe'
import { getLang, t } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { spaPath } from '@/lib/spa'

/** Create a clinic for a signed-in user (first clinic, or an additional branch / practice). */
export function OnboardingPage() {
	const { session } = useSession()
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.create_clinic')
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState({ clinic_name: '', clinic_name_ar: '', specialty: 'General Practice', governorate: 'Cairo', mobile: '', is_doctor: true })
	const first = !session?.memberships?.length

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await call({
				...form,
				clinic_name: form.clinic_name.trim() || form.clinic_name_ar.trim(),
				is_doctor: form.is_doctor ? 1 : 0,
				language: getLang() === 'ar' ? 'Arabic' : 'English',
			})
			window.location.replace(spaPath('/dashboard?welcome=1'))
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<div className="mx-auto max-w-xl py-6">
			<div className="mb-6 text-center">
				<BrandMark size={48} />
				<h1 className="mt-4 text-3xl font-bold tracking-tight text-brand">{first ? t('Set up your clinic') : t('Add another clinic')}</h1>
				<p className="mt-2 text-sm text-ink/60">
					{first ? t('Your account is not linked to a clinic yet. Create one in a few seconds.') : t('Each clinic has its own patients, team, and reports — completely separate.')}
				</p>
			</div>
			<form className="nb-panel space-y-4 p-6" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label={t('Clinic name (Arabic)')}>
						<input className="nb-input" dir="rtl" value={form.clinic_name_ar} onChange={(e) => setForm({ ...form, clinic_name_ar: e.target.value })} />
					</Field>
					<Field label={t('Clinic name (English)')}>
						<input className="nb-input" dir="ltr" value={form.clinic_name} onChange={(e) => setForm({ ...form, clinic_name: e.target.value })} />
					</Field>
				</div>
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label={t('Specialty')}>
						<select className="nb-select" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })}>
							{SPECIALTIES.map((s) => (
								<option key={s} value={s}>
									{t(s)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t('Governorate')}>
						<select className="nb-select" value={form.governorate} onChange={(e) => setForm({ ...form, governorate: e.target.value })}>
							{GOVERNORATES.map((g) => (
								<option key={g} value={g}>
									{t(g)}
								</option>
							))}
						</select>
					</Field>
				</div>
				<Field label={t('Clinic phone')}>
					<input className="nb-input ltr-field" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
				</Field>
				<div className="rounded-lg border border-surface-line px-4">
					<Switch checked={form.is_doctor} onChange={(v) => setForm({ ...form, is_doctor: v })} label={t('I am a doctor at this clinic')} />
				</div>
				<button type="submit" className="nb-btn-accent w-full !py-2.5" disabled={loading || (!form.clinic_name.trim() && !form.clinic_name_ar.trim())}>
					{loading ? t('Creating your clinic…') : t('Create clinic')}
				</button>
			</form>
		</div>
	)
}
