import { type ReactNode, useEffect } from 'react'

import { t } from '@/lib/i18n'
type DrawerProps = {
	open: boolean
	title?: string
	eyebrow?: string
	onClose: () => void
	children: ReactNode
	footer?: ReactNode
	widthClass?: string
}

export function Drawer({
	open,
	title,
	eyebrow,
	onClose,
	children,
	footer,
	widthClass = 'w-full max-w-md',
}: DrawerProps) {
	useEffect(() => {
		if (!open) return
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKey)
		return () => window.removeEventListener('keydown', onKey)
	}, [open, onClose])

	if (!open) return null

	return (
		<div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
			<button type="button" className="absolute inset-0 bg-ink/35" aria-label={t("Close")} onClick={onClose} />
			<aside
				className={`relative flex h-full ${widthClass} flex-col border-s border-surface-line bg-paper shadow-soft transition duration-500 ease-out`}
			>
				{(title || eyebrow) && (
					<div className="flex items-start justify-between gap-3 border-b border-surface-line px-5 py-4">
						<div className="min-w-0">
							{eyebrow ? <p className="nb-label mb-1">{eyebrow}</p> : null}
							{title ? <h2 className="truncate text-xl font-bold tracking-tight text-brand">{title}</h2> : null}
						</div>
						<button type="button" className="nb-btn-ghost shrink-0 !px-2.5 !py-1.5" onClick={onClose}>
							{t("Close")}
						</button>
					</div>
				)}
				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
				{footer ? <div className="border-t border-surface-line px-5 py-4">{footer}</div> : null}
			</aside>
		</div>
	)
}
