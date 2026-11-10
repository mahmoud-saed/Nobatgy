import { BrowserRouter } from 'react-router-dom'
import { AuthGate } from '@/components/layout/AuthGate'
import { FrappeProvider, getSiteName } from '@/lib/frappe'
import { SessionProvider } from '@/lib/session'
import { AppRoutes } from '@/routes'

export default function App() {
	const siteName = getSiteName()

	return (
		<FrappeProvider siteName={siteName} enableSocket>
			<BrowserRouter basename="/frontend">
				<AuthGate>
					<SessionProvider>
						<AppRoutes />
					</SessionProvider>
				</AuthGate>
			</BrowserRouter>
		</FrappeProvider>
	)
}
