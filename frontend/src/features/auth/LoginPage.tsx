import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { IconEye, IconEyeOff } from '@/components/ui/Icons'
import { Field } from '@/components/ui/kit'
import { FullScreenLoader } from '@/components/layout/AuthGate'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { errMessage, useFrappeAuth, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { spaPath } from '@/lib/spa'

function safeRedirect(raw: string | null): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return spaPath('/')
	return spaPath(raw)
}

export function LoginPage() {
	const { login, currentUser, isLoading } = useFrappeAuth()
	const [params] = useSearchParams()
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [show, setShow] = useState(false)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [mode, setMode] = useState<'login' | 'reset'>('login')
	const [resetSent, setResetSent] = useState(false)
	const { call: resetPassword, loading: resetting } = useFrappePostCall('frappe.core.doctype.user.user.reset_password')

	if (isLoading) return <FullScreenLoader label={t('Checking session…')} />
	if (currentUser && currentUser !== 'Guest') {
		window.location.replace(safeRedirect(params.get('redirect')))
		return <FullScreenLoader label={t('Opening your clinic…')} />
	}

	async function onSubmit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		setBusy(true)
		try {
			await login({ username: email.trim(), password })
			// Full reload so the page picks up the new session + CSRF token.
			window.location.replace(safeRedirect(params.get('redirect')))
		} catch (err) {
			const msg = errMessage(err)
			setError(/invalid|incorrect/i.test(msg) ? t('Incorrect email or password.') : msg)
			setBusy(false)
		}
	}

	async function onReset(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await resetPassword({ user: email.trim() })
			setResetSent(true)
		} catch (err) {
			setError(errMessage(err))
		}
	}

	if (mode === 'reset') {
		return (
			<AuthLayout
				title={t('Reset your password')}
				subtitle={t('We will email you a link to choose a new password.')}
				footer={
					<button type="button" className="font-semibold text-brand hover:underline" onClick={() => setMode('login')}>
						{t('Back to sign in')}
					</button>
				}
			>
				{resetSent ? (
					<Alert tone="success">{t('If an account exists for this email, a reset link is on its way.')}</Alert>
				) : (
					<form className="space-y-4" onSubmit={onReset}>
						{error ? <Alert tone="error">{error}</Alert> : null}
						<Field label={t('Email')} required>
							<input className="nb-input ltr-field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
						</Field>
						<button type="submit" className="nb-btn-primary w-full !py-2.5" disabled={resetting || !email}>
							{resetting ? t('Sending…') : t('Send reset link')}
						</button>
					</form>
				)}
			</AuthLayout>
		)
	}

	return (
		<AuthLayout
			title={t('Welcome back')}
			subtitle={t('Sign in to your clinic workspace.')}
			footer={
				<>
					{t('New to Nobatgy?')}{' '}
					<Link to="/signup" className="font-semibold text-accent hover:underline">
						{t('Create your clinic — free 14-day trial')}
					</Link>
				</>
			}
		>
			<form className="space-y-4" onSubmit={onSubmit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<Field label={t('Email')} required>
					<input
						className="nb-input ltr-field"
						type="text"
						autoComplete="username"
						required
						autoFocus
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="name@clinic.com"
					/>
				</Field>
				<Field label={t('Password')} required>
					<div className="relative">
						<input
							className="nb-input ltr-field pe-10"
							type={show ? 'text' : 'password'}
							autoComplete="current-password"
							required
							value={password}
							onChange={(e) => setPassword(e.target.value)}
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
				<div className="flex justify-end">
					<button type="button" className="text-xs font-semibold text-brand-deep hover:underline" onClick={() => setMode('reset')}>
						{t('Forgot password?')}
					</button>
				</div>
				<button type="submit" className="nb-btn-primary w-full !py-2.5" disabled={busy}>
					{busy ? t('Signing in…') : t('Sign in')}
				</button>
			</form>
		</AuthLayout>
	)
}
