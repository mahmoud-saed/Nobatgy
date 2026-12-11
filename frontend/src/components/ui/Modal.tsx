import { type ReactNode, useEffect, useRef } from 'react'

import { t } from '@/lib/i18n'
type ModalProps = {
	open: boolean
	title: string
	onClose: () => void
	children: ReactNode
	footer?: ReactNode
	wide?: boolean
	/** Stack above another open modal (e.g. confirm over book/edit). */
	elevate?: boolean
	hideClose?: boolean
}

export function Modal({ open, title, onClose, children, footer, wide, elevate, hideClose }: ModalProps) {
	const panelRef = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (!open) return
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		window.addEventListener('keydown', onKey)
		const prev = document.activeElement as HTMLElement | null
		const focusable = panelRef.current?.querySelector<HTMLElement>(
			'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
		)
		focusable?.focus()
		return () => {
			window.removeEventListener('keydown', onKey)
			prev?.focus?.()
		}
	}, [open, onClose])

	if (!open) return null

	return (
		<div
			className={`fixed inset-0 flex items-end justify-center bg-ink/40 p-3 sm:items-center ${elevate ? 'z-[60]' : 'z-50'}`}
			role="dialog"
			aria-modal="true"
			aria-label={title}
		>
			<button type="button" className="absolute inset-0 cursor-default" aria-label={t("Close")} onClick={onClose} />
			<div
				ref={panelRef}
				className={`relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden nb-panel ${wide ? 'max-w-2xl' : 'max-w-lg'}`}
			>
				<div className="flex shrink-0 items-start justify-between gap-3 border-b border-surface-line px-5 py-4">
					<h2 className="text-xl font-bold tracking-tight text-brand">{title}</h2>
					{hideClose ? null : (
						<button type="button" className="nb-btn-ghost !px-2 !py-1" onClick={onClose}>
							{t("Close")}
						</button>
					)}
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
				{footer ? <div className="shrink-0 border-t border-surface-line px-5 py-4">{footer}</div> : null}
			</div>
		</div>
	)
}
