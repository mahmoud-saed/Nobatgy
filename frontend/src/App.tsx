import { BrowserRouter } from 'react-router-dom'
import { AuthGate } from '@/components/layout/AuthGate'
import { FrappeProvider, getSiteName } from '@/lib/frappe'
import { SessionProvider } from '@/lib/session'
import { AppRoutes } from '@/routes'

function routerBasename(): string {
	// Production is served from Frappe at /frontend; Vite dev is at /
	if (typeof window !== 'undefined' && window.location.pathname.startsWith('/frontend')) {
		return '/frontend'
	}
	return '/'
}

export default function App() {
	const siteName = getSiteName()

	return (
		<FrappeProvider siteName={siteName} enableSocket>
			<BrowserRouter basename={routerBasename()}>
				<AuthGate>
					<SessionProvider>
						<AppRoutes />
					</SessionProvider>
				</AuthGate>
			</BrowserRouter>
		</FrappeProvider>
	)
}
