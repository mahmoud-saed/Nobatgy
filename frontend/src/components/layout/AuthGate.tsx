import { type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { BrandMark } from '@/components/layout/BrandMark'
import { useFrappeAuth } from '@/lib/frappe'
import { t } from '@/lib/i18n'

export function FullScreenLoader({ label }: { label: string }) {
	return (
		<div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface text-brand-deep/70">
			<BrandMark size={44} />
			<div className="h-1 w-28 overflow-hidden rounded-full bg-surface-line">
				<div className="h-full w-1/2 animate-pulse rounded-full bg-accent" />
			</div>
			<p className="text-sm">{label}</p>
		</div>
	)
}

export function AuthGate({ children }: { children: ReactNode }) {
	const { currentUser, isLoading } = useFrappeAuth()
	const location = useLocation()

	if (isLoading) return <FullScreenLoader label={t('Checking session…')} />

	if (!currentUser || currentUser === 'Guest') {
		const redirect = location.pathname + location.search
		const target = redirect && redirect !== '/' ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'
		return <Navigate to={target} replace />
	}

	return <>{children}</>
}
