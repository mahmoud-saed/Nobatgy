import { NavLink, Outlet } from 'react-router-dom'
import { useFrappeAuth } from '@/lib/frappe'
import { useSession, type NavArea } from '@/lib/session'

const navItems: Array<{ to: string; label: string; area: NavArea; end?: boolean }> = [
	{ to: '/', label: 'Home', area: 'home', end: true },
	{ to: '/my', label: 'My visits', area: 'my' },
	{ to: '/reception', label: 'Reception', area: 'reception' },
	{ to: '/doctor', label: 'Doctor', area: 'doctor' },
	{ to: '/patients', label: 'Patients', area: 'patients' },
	{ to: '/appointments', label: 'Appointments', area: 'appointments' },
	{ to: '/messaging', label: 'WhatsApp', area: 'messaging' },
]

export function AppShell() {
	const { currentUser, logout } = useFrappeAuth()
	const { session, canAccess } = useSession()
	const items = navItems.filter((item) => canAccess(item.area))
	const persona = session?.persona || 'staff'

	return (
		<div className="min-h-screen text-ink">
			<header className="sticky top-0 z-40 border-b border-surface-line bg-paper">
				<div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 lg:px-6">
					<NavLink to={session?.home || '/'} className="shrink-0">
						<span className="text-2xl font-bold tracking-tight text-brand">Nobatgy</span>
						<span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.14em] text-accent">
							{persona} · clinic
						</span>
					</NavLink>

					<nav className="hidden flex-1 items-center gap-1 md:flex">
						{items.map((item) => (
							<NavLink
								key={item.to}
								to={item.to}
								end={item.end}
								className={({ isActive }) =>
									`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
										isActive ? 'bg-brand text-white' : 'text-brand-deep/80 hover:bg-surface-muted'
									}`
								}
							>
								{item.label}
							</NavLink>
						))}
					</nav>

					<div className="ml-auto flex items-center gap-2 text-sm">
						<span className="hidden max-w-[180px] truncate text-ink/50 sm:inline">{currentUser}</span>
						<button
							type="button"
							className="nb-btn-ghost"
							onClick={() => {
								void logout().then(() => {
									window.location.href = '/login?redirect-to=/frontend'
								})
							}}
						>
							Logout
						</button>
					</div>
				</div>

				<nav className="flex gap-1 overflow-x-auto border-t border-surface-line px-3 py-2 md:hidden">
					{items.map((item) => (
						<NavLink
							key={item.to}
							to={item.to}
							end={item.end}
							className={({ isActive }) =>
								`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
									isActive ? 'bg-brand text-white' : 'bg-surface-muted text-brand-deep'
								}`
							}
						>
							{item.label}
						</NavLink>
					))}
				</nav>
			</header>

			<main className="mx-auto max-w-[1600px] px-4 py-6 lg:px-6">
				<Outlet />
			</main>
		</div>
	)
}
