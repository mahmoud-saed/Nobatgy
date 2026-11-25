import { useMemo, useState, type ComponentType } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
	IconBuilding,
	IconCalendar,
	IconClipboard,
	IconLayoutDashboard,
	IconLogOut,
	IconMenu,
	IconMessage,
	IconStethoscope,
	IconShield,
	IconUsers,
} from '@/components/ui/Icons'
import { useFrappeAuth } from '@/lib/frappe'
import { useSession, type NavArea } from '@/lib/session'
import { spaPath } from '@/lib/spa'

type NavItem = {
	to: string
	label: string
	area: NavArea
	end?: boolean
	icon: ComponentType<{ size?: number; className?: string }>
}

function iconFor(label: string, area: NavArea): NavItem['icon'] {
	if (label === 'Front desk' || label === 'Dashboard') return IconLayoutDashboard
	if (label === 'Consulting') return IconStethoscope
	if (label === 'Reception') return IconBuilding
	if (area === 'patients') return IconUsers
	if (area === 'insurance') return IconShield
	if (area === 'appointments') return IconCalendar
	if (area === 'messaging') return IconMessage
	if (area === 'my') return IconClipboard
	return IconLayoutDashboard
}

function buildNavItems(args: {
	canAccess: (area: NavArea) => boolean
	home?: string
	isDoctor?: boolean
	isReception?: boolean
}): NavItem[] {
	const { canAccess, home, isDoctor, isReception } = args
	const items: NavItem[] = []

	if (canAccess('my')) {
		items.push({ to: '/my', label: 'My visits', area: 'my', icon: iconFor('My visits', 'my') })
	}

	const doctorOk = canAccess('doctor')
	const receptionOk = canAccess('reception')
	if (doctorOk && !receptionOk) {
		items.push({ to: '/doctor', label: 'Consulting', area: 'doctor', end: true, icon: iconFor('Consulting', 'doctor') })
	} else if (receptionOk && !doctorOk) {
		items.push({
			to: '/reception',
			label: 'Front desk',
			area: 'reception',
			end: true,
			icon: iconFor('Front desk', 'reception'),
		})
	} else if (doctorOk && receptionOk) {
		const preferred =
			home === '/doctor' || home === '/reception'
				? home
				: isDoctor && !isReception
					? '/doctor'
					: '/reception'
		items.push({
			to: preferred,
			label: preferred === '/doctor' ? 'Consulting' : 'Front desk',
			area: preferred === '/doctor' ? 'doctor' : 'reception',
			end: true,
			icon: iconFor(preferred === '/doctor' ? 'Consulting' : 'Front desk', preferred === '/doctor' ? 'doctor' : 'reception'),
		})
		const other = preferred === '/doctor' ? '/reception' : '/doctor'
		const otherLabel = other === '/doctor' ? 'Consulting' : 'Front desk'
		items.push({
			to: other,
			label: otherLabel,
			area: other === '/doctor' ? 'doctor' : 'reception',
			icon: iconFor(otherLabel, other === '/doctor' ? 'doctor' : 'reception'),
		})
	}

	if (canAccess('patients'))
		items.push({ to: '/patients', label: 'Patients', area: 'patients', icon: iconFor('Patients', 'patients') })
	if (canAccess('insurance'))
		items.push({ to: '/insurance', label: 'Insurance', area: 'insurance', icon: iconFor('Insurance', 'insurance') })
	if (canAccess('appointments'))
		items.push({
			to: '/appointments',
			label: 'Appointments',
			area: 'appointments',
			icon: iconFor('Appointments', 'appointments'),
		})
	if (canAccess('messaging'))
		items.push({ to: '/messaging', label: 'WhatsApp', area: 'messaging', icon: iconFor('WhatsApp', 'messaging') })

	return items
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
	const Icon = item.icon
	return (
		<NavLink
			to={item.to}
			end={item.end}
			onClick={onNavigate}
			className={({ isActive }) =>
				`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
					isActive ? 'bg-brand text-white' : 'text-brand-deep/85 hover:bg-surface-muted hover:text-brand'
				}`
			}
		>
			<Icon size={18} className="shrink-0 opacity-90" />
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
					<span className="mt-1 block text-xs font-medium tracking-wide text-accent">
						{persona} · clinic
					</span>
				</NavLink>
			</div>

			<nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main">
				{items.map((item) => (
					<NavItemLink key={`${item.to}-${item.label}`} item={item} onNavigate={onNavigate} />
				))}
			</nav>

			<div className="mt-auto border-t border-surface-line px-4 py-4">
				<p className="mb-2 truncate text-xs text-ink/45" title={currentUser || undefined}>
					{currentUser}
				</p>
				<button type="button" className="nb-btn-ghost w-full" onClick={onLogout}>
					<IconLogOut size={16} />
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
			window.location.href = `/login?redirect-to=${encodeURIComponent(spaPath(brandHome))}`
		})
	}

	return (
		<div className="flex min-h-dvh bg-surface text-ink">
			<aside className="sticky top-0 z-30 hidden h-dvh w-60 shrink-0 border-r border-surface-line bg-paper md:block">
				<SidebarBody
					items={items}
					brandHome={brandHome}
					persona={persona}
					currentUser={currentUser}
					onLogout={doLogout}
				/>
			</aside>

			<div className="flex min-w-0 flex-1 flex-col">
				<header className="sticky top-0 z-40 flex items-center gap-3 border-b border-surface-line bg-paper px-4 py-3 md:hidden">
					<button
						type="button"
						className="nb-btn-ghost !px-2.5"
						aria-label="Open menu"
						onClick={() => setMobileOpen(true)}
					>
						<IconMenu size={18} />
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
						<a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-lg focus:bg-paper focus:px-3 focus:py-2">
							Skip to content
						</a>
						<div id="main-content">
							<Outlet />
						</div>
					</div>
				</main>
			</div>
		</div>
	)
}
