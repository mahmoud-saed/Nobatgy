import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { BrandMark } from '@/components/layout/BrandMark'
import { FullScreenLoader } from '@/components/layout/AuthGate'
import {
	IconBuilding,
	IconCalendar,
	IconCaretDown,
	IconChart,
	IconCheck,
	IconClipboard,
	IconClose,
	IconGrid,
	IconLogOut,
	IconMenu,
	IconMessage,
	IconPlus,
	IconReceipt,
	IconRx,
	IconSettings,
	IconShield,
	IconStethoscope,
	IconTag,
	IconTranslate,
	IconUserGear,
	IconUsers,
	IconWarning,
} from '@/components/ui/Icons'
import { Avatar } from '@/components/ui/kit'
import { ErrorBlock } from '@/components/ui/PageHeader'
import { errMessage, useFrappeAuth, useFrappePostCall } from '@/lib/frappe'
import { t, useI18n } from '@/lib/i18n'
import { clinicDisplayName, useSession, type Membership, type NavArea } from '@/lib/session'
import { spaPath } from '@/lib/spa'

type NavItem = {
	to: string
	label: string
	area: NavArea
	icon: ComponentType<{ size?: number; className?: string }>
	end?: boolean
}

type NavGroup = { title: string; items: NavItem[] }

function buildNav(canAccess: (a: NavArea) => boolean): NavGroup[] {
	const groups: NavGroup[] = [
		{
			title: t('Today'),
			items: [
				{ to: '/dashboard', label: t('Dashboard'), area: 'dashboard', icon: IconGrid },
				{ to: '/reception', label: t('Front desk'), area: 'reception', icon: IconBuilding, end: true },
				{ to: '/doctor', label: t('Consulting'), area: 'doctor', icon: IconStethoscope, end: true },
				{ to: '/appointments', label: t('Appointments'), area: 'appointments', icon: IconCalendar },
				{ to: '/patients', label: t('Patients'), area: 'patients', icon: IconUsers },
			],
		},
		{
			title: t('Clinic'),
			items: [
				{ to: '/insurance', label: t('Insurance'), area: 'insurance', icon: IconShield },
				{ to: '/medicines', label: t('Medicines'), area: 'medicines', icon: IconRx },
				{ to: '/messaging', label: t('WhatsApp'), area: 'messaging', icon: IconMessage },
				{ to: '/expenses', label: t('Expenses'), area: 'expenses', icon: IconReceipt },
				{ to: '/reports', label: t('Reports'), area: 'reports', icon: IconChart },
			],
		},
		{
			title: t('Management'),
			items: [
				{ to: '/staff', label: t('Team'), area: 'staff', icon: IconUserGear },
				{ to: '/doctors', label: t('Doctors'), area: 'doctors', icon: IconStethoscope },
				{ to: '/services', label: t('Services & prices'), area: 'services', icon: IconTag },
				{ to: '/settings', label: t('Clinic settings'), area: 'settings', icon: IconSettings },
			],
		},
		{
			title: t('Me'),
			items: [{ to: '/my', label: t('My visits'), area: 'my', icon: IconClipboard }],
		},
	]
	return groups.map((g) => ({ ...g, items: g.items.filter((i) => canAccess(i.area)) })).filter((g) => g.items.length)
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
	const Icon = item.icon
	return (
		<NavLink
			to={item.to}
			end={item.end}
			onClick={onNavigate}
			className={({ isActive }) =>
				`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
					isActive ? 'bg-brand text-white shadow-sm' : 'text-brand-deep/80 hover:bg-surface-muted hover:text-brand'
				}`
			}
		>
			<Icon size={18} className="shrink-0 opacity-90" />
			<span className="truncate">{item.label}</span>
		</NavLink>
	)
}

function ClinicSwitcher({ onNavigate }: { onNavigate?: () => void }) {
	const { session } = useSession()
	const { lang } = useI18n()
	const [open, setOpen] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const ref = useRef<HTMLDivElement>(null)
	const { call, loading } = useFrappePostCall('nobatgy.api.saas.switch_clinic')
	const clinic = session?.clinic
	const memberships = session?.memberships || []

	useEffect(() => {
		if (!open) return
		const onDoc = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
		}
		document.addEventListener('mousedown', onDoc)
		return () => document.removeEventListener('mousedown', onDoc)
	}, [open])

	async function choose(m: Membership) {
		if (m.clinic === clinic?.name) {
			setOpen(false)
			return
		}
		setError(null)
		try {
			await call({ clinic: m.clinic })
			onNavigate?.()
			window.location.replace(spaPath('/'))
		} catch (e) {
			setError(errMessage(e))
		}
	}

	if (!clinic) return null
	const name = clinicDisplayName(clinic, lang)
	const multi = memberships.length > 1

	return (
		<div className="relative" ref={ref}>
			<button
				type="button"
				className="flex w-full items-center gap-3 rounded-xl border border-surface-line bg-surface px-3 py-2.5 text-start transition hover:border-brand/30"
				onClick={() => setOpen((v) => !v)}
				aria-expanded={open}
			>
				{clinic.logo ? (
					<img src={clinic.logo} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
				) : (
					<span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">
						{name.slice(0, 1)}
					</span>
				)}
				<span className="min-w-0 flex-1">
					<span className="block truncate text-sm font-bold text-brand">{name}</span>
					<span className="block truncate text-[11px] text-ink/50">
						{session?.clinic_role ? t(session.clinic_role) : t('Platform admin')}
						{clinic.specialty ? ` · ${t(clinic.specialty)}` : ''}
					</span>
				</span>
				<IconCaretDown size={14} className="shrink-0 text-ink/40" />
			</button>
			{open ? (
				<div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-surface-line bg-paper shadow-soft">
					<p className="px-3 pb-1 pt-3 text-[11px] font-semibold text-ink/45">{multi ? t('Switch clinic') : t('Your clinic')}</p>
					<ul className="max-h-72 overflow-y-auto py-1">
						{memberships.map((m) => (
							<li key={m.clinic}>
								<button
									type="button"
									disabled={loading}
									className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm hover:bg-surface-muted"
									onClick={() => void choose(m)}
								>
									<span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand/10 text-xs font-bold text-brand">
										{clinicDisplayName(m, lang).slice(0, 1)}
									</span>
									<span className="min-w-0 flex-1">
										<span className="block truncate font-semibold">{clinicDisplayName(m, lang)}</span>
										<span className="block text-[11px] text-ink/50">{t(m.role)}</span>
									</span>
									{m.clinic === clinic.name ? <IconCheck size={15} className="text-success" /> : null}
								</button>
							</li>
						))}
					</ul>
					{error ? <p className="px-3 pb-2 text-xs text-danger-text">{error}</p> : null}
					<NavLink
						to="/onboarding"
						onClick={() => {
							setOpen(false)
							onNavigate?.()
						}}
						className="flex items-center gap-2 border-t border-surface-line px-3 py-2.5 text-sm font-semibold text-brand hover:bg-surface-muted"
					>
						<IconPlus size={15} />
						{t('Add another clinic')}
					</NavLink>
				</div>
			) : null}
		</div>
	)
}

function SidebarBody({ groups, onNavigate, onLogout }: { groups: NavGroup[]; onNavigate?: () => void; onLogout: () => void }) {
	const { session } = useSession()
	const { lang, setLang } = useI18n()
	const { call: saveLang } = useFrappePostCall('nobatgy.api.saas.set_language')

	function switchLang() {
		const next = lang === 'ar' ? 'en' : 'ar'
		void saveLang({ language: next })
			.catch(() => undefined)
			.finally(() => setLang(next))
	}

	return (
		<div className="flex h-full flex-col">
			<div className="space-y-4 px-4 pb-3 pt-5">
				<NavLink to="/" onClick={onNavigate} className="block px-1">
					<BrandMark size={32} withText />
				</NavLink>
				<ClinicSwitcher onNavigate={onNavigate} />
			</div>

			<nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label={t('Main')}>
				{groups.map((g) => (
					<div key={g.title}>
						<p className="mb-1.5 px-3 text-[11px] font-semibold uppercase text-ink/40">{g.title}</p>
						<div className="space-y-0.5">
							{g.items.map((item) => (
								<NavItemLink key={item.to} item={item} onNavigate={onNavigate} />
							))}
						</div>
					</div>
				))}
			</nav>

			<div className="mt-auto space-y-2 border-t border-surface-line px-3 py-3">
				<button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-brand-deep/80 hover:bg-surface-muted" onClick={switchLang}>
					<IconTranslate size={18} />
					{lang === 'ar' ? 'English' : 'العربية'}
				</button>
				<div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
					<Avatar name={session?.full_name || session?.user} image={session?.user_image} size={34} />
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm font-semibold">{session?.full_name || session?.user}</p>
						<p className="truncate text-[11px] text-ink/45" title={session?.user}>
							{session?.user}
						</p>
					</div>
					<button type="button" className="nb-btn-ghost !px-2 !py-1.5" onClick={onLogout} aria-label={t('Logout')} title={t('Logout')}>
						<IconLogOut size={16} />
					</button>
				</div>
			</div>
		</div>
	)
}

function TrialBanner() {
	const { session, isClinicAdmin } = useSession()
	const clinic = session?.clinic
	if (!clinic || clinic.subscription_status !== 'Trial' || !clinic.trial_ends_on) return null
	const days = Math.ceil((new Date(`${clinic.trial_ends_on}T23:59:59`).getTime() - Date.now()) / 86400000)
	if (days > 30) return null
	return (
		<div className="no-print flex flex-wrap items-center justify-center gap-2 bg-warning-surface px-4 py-2 text-center text-xs font-semibold text-warning-text">
			<IconWarning size={15} />
			{days > 0 ? t('Free trial: {n} days left.', { n: days }) : t('Your free trial has ended.')}
			{isClinicAdmin ? <span className="font-normal">{t('Contact Nobatgy to activate your subscription.')}</span> : null}
		</div>
	)
}

export function AppShell() {
	const { logout } = useFrappeAuth()
	const { session, isLoading, error, canAccess } = useSession()
	const [mobileOpen, setMobileOpen] = useState(false)
	const location = useLocation()
	const { lang } = useI18n()

	const groups = useMemo(() => buildNav(canAccess), [canAccess])

	useEffect(() => setMobileOpen(false), [location.pathname])

	if (isLoading && !session) return <FullScreenLoader label={t('Opening your clinic…')} />
	if (error && !session)
		return (
			<div className="mx-auto max-w-lg p-6">
				<ErrorBlock message={error} />
			</div>
		)
	if (session?.needs_onboarding && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />

	function doLogout() {
		void logout().finally(() => {
			window.location.href = spaPath('/login')
		})
	}

	const clinicName = clinicDisplayName(session?.clinic, lang)

	return (
		<div className="flex min-h-dvh bg-surface text-ink">
			<aside className="no-print sticky top-0 z-30 hidden h-dvh w-64 shrink-0 border-e border-surface-line bg-paper lg:block">
				<SidebarBody groups={groups} onLogout={doLogout} />
			</aside>

			<div className="flex min-w-0 flex-1 flex-col">
				<TrialBanner />
				<header className="no-print sticky top-0 z-40 flex items-center gap-3 border-b border-surface-line bg-paper/95 px-4 py-2.5 backdrop-blur lg:hidden">
					<button type="button" className="nb-btn-ghost !px-2.5" aria-label={t('Open menu')} onClick={() => setMobileOpen(true)}>
						<IconMenu size={18} />
					</button>
					<span className="min-w-0 flex-1 truncate font-bold text-brand">{clinicName || t('Nobatgy')}</span>
				</header>

				{mobileOpen ? (
					<div className="fixed inset-0 z-50 lg:hidden">
						<button type="button" className="absolute inset-0 bg-ink/40" aria-label={t('Close menu')} onClick={() => setMobileOpen(false)} />
						<aside className="absolute inset-y-0 start-0 w-[min(18rem,86vw)] bg-paper shadow-soft">
							<button type="button" className="absolute end-3 top-3 z-10 nb-btn-ghost !px-2" onClick={() => setMobileOpen(false)} aria-label={t('Close menu')}>
								<IconClose size={16} />
							</button>
							<SidebarBody groups={groups} onLogout={doLogout} onNavigate={() => setMobileOpen(false)} />
						</aside>
					</div>
				) : null}

				<main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
					<div className="mx-auto max-w-[1400px]">
						<a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-lg focus:bg-paper focus:px-3 focus:py-2">
							{t('Skip to content')}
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
