import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { IconCheck, IconEye, IconEyeOff } from '@/components/ui/Icons'
import { Field, Switch } from '@/components/ui/kit'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { GOVERNORATES, SPECIALTIES } from '@/lib/constants'
import { errMessage, useFrappePostCall } from '@/lib/frappe'
import { getLang, t } from '@/lib/i18n'
import { spaPath } from '@/lib/spa'

type Form = {
	clinic_name: string
	clinic_name_ar: string
	specialty: string
	governorate: string
	owner_name: string
	mobile: string
	email: string
	password: string
	is_doctor: boolean
}

const EG_MOBILE = /^(\+?20|0)?1[0125]\d{8}$/

export function SignupPage() {
	const [step, setStep] = useState<1 | 2>(1)
	const [show, setShow] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState<Form>({
		clinic_name: '',
		clinic_name_ar: '',
		specialty: 'General Practice',
		governorate: 'Cairo',
		owner_name: '',
		mobile: '',
		email: '',
		password: '',
		is_doctor: true,
	})
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.signup_clinic')
	const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

	function next(e: FormEvent) {
		e.preventDefault()
		setError(null)
		if (!form.clinic_name.trim() && !form.clinic_name_ar.trim()) {
			setError(t('Please enter your clinic name.'))
			return
		}
		setStep(2)
	}

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		const mobile = form.mobile.replace(/[\s-]/g, '')
		if (mobile && !EG_MOBILE.test(mobile)) {
			setError(t('Please enter a valid Egyptian mobile number.'))
			return
		}
		if (form.password.length < 8) {
			setError(t('Password must be at least 8 characters.'))
			return
		}
		try {
			await call({
				clinic_name: form.clinic_name.trim() || form.clinic_name_ar.trim(),
				clinic_name_ar: form.clinic_name_ar.trim() || undefined,
				specialty: form.specialty,
				governorate: form.governorate,
				owner_name: form.owner_name.trim(),
				mobile,
				email: form.email.trim().toLowerCase(),
				password: form.password,
				is_doctor: form.is_doctor ? 1 : 0,
				language: getLang() === 'ar' ? 'Arabic' : 'English',
			})
			window.location.replace(spaPath('/dashboard?welcome=1'))
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<AuthLayout
			title={step === 1 ? t('Create your clinic') : t('Your owner account')}
			subtitle={step === 1 ? t('Free for 14 days. No credit card needed.') : t('You will use this account to sign in and invite your team.')}
			footer={
				<>
					{t('Already have an account?')}{' '}
					<Link to="/login" className="font-semibold text-brand hover:underline">
						{t('Sign in')}
					</Link>
				</>
			}
		>
			<ol className="mb-6 flex items-center gap-3 text-xs font-semibold">
				{[t('Clinic'), t('Account')].map((label, i) => {
					const n = (i + 1) as 1 | 2
					const done = step > n
					const active = step === n
					return (
						<li key={label} className="flex flex-1 items-center gap-2">
							<span
								className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${
									done ? 'bg-success text-white' : active ? 'bg-brand text-white' : 'bg-surface-line text-ink/50'
								}`}
							>
								{done ? <IconCheck size={14} /> : n}
							</span>
							<span className={active ? 'text-brand' : 'text-ink/50'}>{label}</span>
							{i === 0 ? <span className="h-px flex-1 bg-surface-line" /> : null}
						</li>
					)
				})}
			</ol>

			{error ? (
				<Alert tone="error" className="mb-4">
					{error}
				</Alert>
			) : null}

			{step === 1 ? (
				<form className="space-y-4" onSubmit={next}>
					<div className="grid gap-4 sm:grid-cols-2">
						<Field label={t('Clinic name (Arabic)')}>
							<input className="nb-input" dir="rtl" value={form.clinic_name_ar} onChange={(e) => set('clinic_name_ar', e.target.value)} placeholder="عيادة د. أحمد" autoFocus />
						</Field>
						<Field label={t('Clinic name (English)')}>
							<input className="nb-input" dir="ltr" value={form.clinic_name} onChange={(e) => set('clinic_name', e.target.value)} placeholder="Dr. Ahmed Clinic" />
						</Field>
					</div>
					<Field label={t('Specialty')} required>
						<select className="nb-select" value={form.specialty} onChange={(e) => set('specialty', e.target.value)}>
							{SPECIALTIES.map((s) => (
								<option key={s} value={s}>
									{t(s)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t('Governorate')}>
						<select className="nb-select" value={form.governorate} onChange={(e) => set('governorate', e.target.value)}>
							{GOVERNORATES.map((g) => (
								<option key={g} value={g}>
									{t(g)}
								</option>
							))}
						</select>
					</Field>
					<button type="submit" className="nb-btn-primary w-full !py-2.5">
						{t('Continue')}
					</button>
				</form>
			) : (
				<form className="space-y-4" onSubmit={submit}>
					<Field label={t('Your full name')} required>
						<input className="nb-input" required autoFocus value={form.owner_name} onChange={(e) => set('owner_name', e.target.value)} />
					</Field>
					<div className="grid gap-4 sm:grid-cols-2">
						<Field label={t('Mobile')}>
							<input className="nb-input ltr-field" inputMode="tel" value={form.mobile} onChange={(e) => set('mobile', e.target.value)} placeholder="01xxxxxxxxx" />
						</Field>
						<Field label={t('Email')} required>
							<input className="nb-input ltr-field" type="email" required autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
						</Field>
					</div>
					<Field label={t('Password')} required hint={t('At least 8 characters.')}>
						<div className="relative">
							<input
								className="nb-input ltr-field pe-10"
								type={show ? 'text' : 'password'}
								required
								autoComplete="new-password"
								value={form.password}
								onChange={(e) => set('password', e.target.value)}
							/>
							<button
								type="button"
								className="absolute inset-y-0 end-0 flex items-center px-3 text-ink/45 hover:text-ink"
								onClick={() => setShow((v) => !v)}
								aria-label={show ? t('Hide password') : t('Show password')}
							>
								{show ? <IconEyeOff size={17} /> : <IconEye size={17} />}
							</button>
						</div>
					</Field>
					<div className="rounded-lg border border-surface-line bg-paper px-4">
						<Switch
							checked={form.is_doctor}
							onChange={(v) => set('is_doctor', v)}
							label={t('I am a doctor at this clinic')}
							description={t('Creates your doctor profile so you can consult and write prescriptions.')}
						/>
					</div>
					<div className="flex gap-3">
						<button type="button" className="nb-btn-ghost flex-1 !py-2.5" onClick={() => setStep(1)}>
							{t('Back')}
						</button>
						<button type="submit" className="nb-btn-accent flex-[2] !py-2.5" disabled={loading}>
							{loading ? t('Creating your clinic…') : t('Create clinic')}
						</button>
					</div>
					<p className="text-center text-xs text-ink/45">{t('By creating a clinic you agree to keep patient data confidential.')}</p>
				</form>
			)}
		</AuthLayout>
	)
}
