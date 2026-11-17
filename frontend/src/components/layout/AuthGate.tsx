import { type ReactNode } from 'react'
import { useFrappeAuth } from '@/lib/frappe'

type AuthGateProps = {
	children: ReactNode
}

export function AuthGate({ children }: AuthGateProps) {
	const { currentUser, isLoading } = useFrappeAuth()

	if (isLoading) {
		return (
			<div className="flex min-h-screen items-center justify-center text-brand-deep/70">
				Checking session…
			</div>
		)
	}

	if (!currentUser || currentUser === 'Guest') {
		const path = window.location.pathname + window.location.search
		// Vite dev (8080) stays on /doctor etc. Production Frappe mounts under /frontend.
		const viteDev = window.location.port === '8080'
		const redirectTo = viteDev
			? path.replace(/^\/frontend/, '') || '/'
			: path.startsWith('/frontend')
				? path
				: `/frontend${path === '/' ? '' : path}`
		window.location.href = `/login?redirect-to=${encodeURIComponent(redirectTo)}`
		return (
			<div className="flex min-h-screen items-center justify-center text-brand-deep/70">
				Redirecting to login…
			</div>
		)
	}

	return <>{children}</>
}
