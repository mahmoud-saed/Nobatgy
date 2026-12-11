import type { ReactNode } from 'react'
import { BrandMark } from '@/components/layout/BrandMark'
import { IconCalendarCheck, IconChart, IconRx, IconShield, IconTranslate, IconUsers } from '@/components/ui/Icons'
import { t, useI18n } from '@/lib/i18n'

const FEATURES = [
	{ icon: IconCalendarCheck, title: 'Smart queue & bookings', body: 'Live waiting room, walk-ins, and WhatsApp reminders.' },
	{ icon: IconRx, title: 'Clinical notes & prescriptions', body: 'Templates, 6,000+ Egyptian medicines, printable Rx.' },
	{ icon: IconChart, title: 'Cash & reports', body: 'Daily closing, expenses, doctor revenue at a glance.' },
	{ icon: IconShield, title: 'Private by design', body: 'Every clinic’s data is isolated and protected.' },
]

export function LangToggle({ className = '' }: { className?: string }) {
	const { lang, setLang } = useI18n()
	return (
		<button
			type="button"
			className={`nb-btn-ghost !py-1.5 text-xs ${className}`.trim()}
			onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
			aria-label={t('Change language')}
		>
			<IconTranslate size={15} />
			{lang === 'ar' ? 'English' : 'العربية'}
		</button>
	)
}

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
	return (
		<div className="grid min-h-dvh bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
			<aside className="relative hidden overflow-hidden bg-brand px-12 py-12 text-white lg:flex lg:flex-col">
				<div className="pointer-events-none absolute -end-24 -top-24 h-80 w-80 rounded-full bg-accent/25 blur-3xl" />
				<div className="pointer-events-none absolute -bottom-32 -start-16 h-96 w-96 rounded-full bg-brand-deep/70 blur-3xl" />
				<div className="relative">
					<BrandMark size={44} withText light />
				</div>
				<div className="relative mt-auto max-w-md">
					<h2 className="text-balance text-4xl font-bold leading-tight">{t('Run your whole clinic from one calm screen.')}</h2>
					<p className="mt-3 text-white/70">{t('Built for Egyptian clinics of every specialty — reception, doctors, nurses, and owners.')}</p>
					<ul className="mt-8 space-y-4">
						{FEATURES.map((f) => (
							<li key={f.title} className="flex gap-3">
								<span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-accent-soft">
									<f.icon size={18} />
								</span>
								<span>
									<span className="block font-semibold">{t(f.title)}</span>
									<span className="block text-sm text-white/65">{t(f.body)}</span>
								</span>
							</li>
						))}
					</ul>
				</div>
				<p className="relative mt-10 flex items-center gap-2 text-xs text-white/50">
					<IconUsers size={14} />
					{t('Trusted by doctors, receptionists, and nurses across Egypt.')}
				</p>
			</aside>

			<main className="flex flex-col px-5 py-6 sm:px-10">
				<div className="flex items-center justify-between">
					<span className="lg:hidden">
						<BrandMark size={34} withText />
					</span>
					<LangToggle className="ms-auto" />
				</div>
				<div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
					<h1 className="text-balance text-3xl font-bold tracking-tight text-brand">{title}</h1>
					{subtitle ? <p className="mt-2 text-sm text-ink/60">{subtitle}</p> : null}
					<div className="mt-8">{children}</div>
					{footer ? <div className="mt-8 text-center text-sm text-ink/60">{footer}</div> : null}
				</div>
			</main>
		</div>
	)
}
