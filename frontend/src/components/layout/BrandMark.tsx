import { t } from '@/lib/i18n'

/** Nobatgy logo mark: a queue ticket with a pulse line. */
export function BrandMark({ size = 36, withText = false, light = false }: { size?: number; withText?: boolean; light?: boolean }) {
	return (
		<span className="inline-flex items-center gap-2.5">
			<svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
				<rect width="48" height="48" rx="13" fill={light ? '#ffffff' : '#001427'} />
				<path
					d="M10 26h7l3-7 5 14 4-10 2 3h7"
					fill="none"
					stroke="#e36414"
					strokeWidth="3.2"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
				<circle cx="38" cy="14" r="3.2" fill={light ? '#001427' : '#ffffff'} />
			</svg>
			{withText ? (
				<span className="leading-tight">
					<span className={`block text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-brand'}`}>{t('Nobatgy')}</span>
					<span className={`block text-[11px] font-medium ${light ? 'text-white/70' : 'text-accent'}`}>{t('Clinic management')}</span>
				</span>
			) : null}
		</span>
	)
}
