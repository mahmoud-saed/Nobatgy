import { useMemo, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useFrappeAuth } from '@/lib/frappe'
import { useSession, type NavArea } from '@/lib/session'

type NavItem = { to: string; label: string; area: NavArea; end?: boolean }

function buildNavItems(args: {
	canAccess: (area: NavArea) => boolean
	home?: string
	isDoctor?: boolean
	isReception?: boolean
}): NavItem[] {
	const { canAccess, home, isDoctor, isReception } = args
	const items: NavItem[] = []

	if (canAccess('my')) {
		items.push({ to: '/my', label: 'My visits', area: 'my' })
	}

	const doctorOk = canAccess('doctor')
	const receptionOk = canAccess('reception')
	if (doctorOk && !receptionOk) {
		items.push({ to: '/doctor', label: 'Dashboard', area: 'doctor', end: true })
	} else if (receptionOk && !doctorOk) {
		items.push({ to: '/reception', label: 'Dashboard', area: 'reception', end: true })
	} else if (doctorOk && receptionOk) {
		const preferred =
			home === '/doctor' || home === '/reception'
				? home
				: isDoctor && !isReception
					? '/doctor'
					: '/reception'
		items.push({
			to: preferred,
			label: 'Dashboard',
			area: preferred === '/doctor' ? 'doctor' : 'reception',
			end: true,
		})
		const other = preferred === '/doctor' ? '/reception' : '/doctor'
		items.push({
			to: other,
			label: other === '/doctor' ? 'Consulting' : 'Front desk',
			area: other === '/doctor' ? 'doctor' : 'reception',
		})
	}

	if (canAccess('patients')) items.push({ to: '/patients', label: 'Patients', area: 'patients' })
	if (canAccess('appointments')) items.push({ to: '/appointments', label: 'Appointments', area: 'appointments' })
	if (canAccess('messaging')) items.push({ to: '/messaging', label: 'WhatsApp', area: 'messaging' })

	return items
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
	return (
		<NavLink
			to={item.to}
			end={item.end}
			onClick={onNavigate}
			className={({ isActive }) =>
				`flex items-center rounded-lg px-3 py-2.5 text-sm font-medium transition ${
					isActive ? 'bg-brand text-white' : 'text-brand-deep/85 hover:bg-surface-muted hover:text-brand'
				}`
			}
		>
			{item.label}
		</NavLink>
	)
}

function SidebarBody({
	items,
	brandHome,
	persona,
	currentUser,
	onLogout,
	onNavigate,
}: {
	items: NavItem[]
	brandHome: string
	persona: string
	currentUser?: string | null
	onLogout: () => void
	onNavigate?: () => void
}) {
	return (
		<div className="flex h-full flex-col">
			<div className="border-b border-surface-line px-5 py-5">
				<NavLink to={brandHome} className="block" onClick={onNavigate}>
					<span className="text-2xl font-bold tracking-tight text-brand">Nobatgy</span>
					<span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.14em] text-accent">
						{persona} · clinic
					</span>
				</NavLink>
			</div>

			<nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
				{items.map((item) => (
					<NavItemLink key={`${item.to}-${item.label}`} item={item} onNavigate={onNavigate} />
				))}
			</nav>

			<div className="mt-auto border-t border-surface-line px-4 py-4">
				<p className="mb-2 truncate text-xs text-ink/45" title={currentUser || undefined}>
					{currentUser}
				</p>
				<button type="button" className="nb-btn-ghost w-full" onClick={onLogout}>
					Logout
				</button>
			</div>
		</div>
	)
}

export function AppShell() {
	const { currentUser, logout } = useFrappeAuth()
	const { session, canAccess } = useSession()
	const [mobileOpen, setMobileOpen] = useState(false)

	const items = useMemo(
		() =>
			buildNavItems({
				canAccess,
				home: session?.home,
				isDoctor: session?.is_doctor,
				isReception: session?.is_reception,
			}),
		[canAccess, session?.home, session?.is_doctor, session?.is_reception]
	)

	const brandHome = session?.home && session.home !== '/' ? session.home : items[0]?.to || '/'
	const persona = session?.persona || 'staff'

	function doLogout() {
		void logout().then(() => {
			window.location.href = '/login?redirect-to=/frontend'
		})
	}

	return (
		<div className="flex min-h-screen bg-surface text-ink">
			{/* Desktop / web: fixed left sidebar */}
			<aside className="sticky top-0 z-30 hidden h-screen w-60 shrink-0 border-r border-surface-line bg-paper md:block">
				<SidebarBody
					items={items}
					brandHome={brandHome}
					persona={persona}
					currentUser={currentUser}
					onLogout={doLogout}
				/>
			</aside>

			<div className="flex min-w-0 flex-1 flex-col">
				{/* Mobile only top bar */}
				<header className="sticky top-0 z-40 flex items-center gap-3 border-b border-surface-line bg-paper px-4 py-3 md:hidden">
					<button
						type="button"
						className="nb-btn-ghost !px-2.5"
						aria-label="Open menu"
						onClick={() => setMobileOpen(true)}
					>
						Menu
					</button>
					<NavLink to={brandHome} className="min-w-0 flex-1">
						<span className="text-lg font-bold tracking-tight text-brand">Nobatgy</span>
					</NavLink>
				</header>

				{mobileOpen ? (
					<div className="fixed inset-0 z-50 md:hidden">
						<button
							type="button"
							className="absolute inset-0 bg-ink/35"
							aria-label="Close menu"
							onClick={() => setMobileOpen(false)}
						/>
						<aside className="absolute inset-y-0 left-0 w-[min(18rem,86vw)] bg-paper shadow-soft">
							<div className="flex justify-end px-3 pt-3">
								<button type="button" className="nb-btn-ghost !px-2.5" onClick={() => setMobileOpen(false)}>
									Close
								</button>
							</div>
							<SidebarBody
								items={items}
								brandHome={brandHome}
								persona={persona}
								currentUser={currentUser}
								onLogout={doLogout}
								onNavigate={() => setMobileOpen(false)}
							/>
						</aside>
					</div>
				) : null}

				<main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
					<div className="mx-auto max-w-[1400px]">
						<Outlet />
					</div>
				</main>
			</div>
		</div>
	)
}
