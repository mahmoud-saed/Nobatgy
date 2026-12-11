import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { LoadingBlock, ErrorBlock } from '@/components/ui/PageHeader'
import { useSession, type NavArea } from '@/lib/session'

import { t } from '@/lib/i18n'
export function RoleGate({ area, children }: { area: NavArea; children: ReactNode }) {
	const { session, isLoading, error, canAccess } = useSession()

	if (isLoading) return <LoadingBlock label={t("Checking access…")} />
	if (error) return <ErrorBlock message={error} />
	if (!session) return <Navigate to="/" replace />
	if (!canAccess(area)) {
		return <Navigate to={session.home || '/'} replace />
	}
	return <>{children}</>
}
