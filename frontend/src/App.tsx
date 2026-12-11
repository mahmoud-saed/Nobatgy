import { Route, Routes, BrowserRouter } from 'react-router-dom'
import { AuthGate } from '@/components/layout/AuthGate'
import { ToastProvider } from '@/components/ui/kit'
import { LoginPage } from '@/features/auth/LoginPage'
import { SignupPage } from '@/features/auth/SignupPage'
import { FrappeProvider, getSiteName } from '@/lib/frappe'
import { I18nProvider } from '@/lib/i18n'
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
				<I18nProvider>
					<ToastProvider>
						<Routes>
							<Route path="login" element={<LoginPage />} />
							<Route path="signup" element={<SignupPage />} />
							<Route
								path="*"
								element={
									<AuthGate>
										<SessionProvider>
											<AppRoutes />
										</SessionProvider>
									</AuthGate>
								}
							/>
						</Routes>
					</ToastProvider>
				</I18nProvider>
			</BrowserRouter>
		</FrappeProvider>
	)
}
