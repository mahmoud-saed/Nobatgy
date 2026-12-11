import { Navigate } from 'react-router-dom'
import { LoadingBlock } from '@/components/ui/PageHeader'
import { t } from '@/lib/i18n'
import { useSession } from '@/lib/session'

export function HomeRedirect() {
	const { session, isLoading } = useSession()
	if (isLoading || !session) return <LoadingBlock label={t('Loading…')} />
	if (session.needs_onboarding) return <Navigate to="/onboarding" replace />
	return <Navigate to={session.home || '/dashboard'} replace />
}
