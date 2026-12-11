import { Link } from 'react-router-dom'

import { t } from '@/lib/i18n'
export function NotFoundPage() {
	return (
		<div className="nb-panel mx-auto max-w-lg px-6 py-12 text-center">
			<p className="nb-label">404</p>
			<h1 className="mt-2 text-3xl font-bold tracking-tight text-brand">{t("Page not found")}</h1>
			<p className="mt-2 text-sm text-ink/60">{t("That route is not part of the clinic desk.")}</p>
			<Link to="/" className="nb-btn-primary mt-6 inline-flex">
				{t("Back home")}
			</Link>
		</div>
	)
}
