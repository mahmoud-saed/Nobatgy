import { type ReactNode, useEffect } from 'react'

type ModalProps = {
	open: boolean
	title: string
	onClose: () => void
	children: ReactNode
	wide?: boolean
	/** Stack above another open modal (e.g. confirm over book/edit). */
	elevate?: boolean
	hideClose?: boolean
}

export function Modal({ open, title, onClose, children, wide, elevate, hideClose }: ModalProps) {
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
		<div
			className={`fixed inset-0 flex items-end justify-center bg-ink/40 p-3 sm:items-center ${elevate ? 'z-[60]' : 'z-50'}`}
			role="dialog"
			aria-modal="true"
		>
			<button type="button" className="absolute inset-0 cursor-default" aria-label="Close" onClick={onClose} />
			<div className={`relative z-10 max-h-[90vh] w-full overflow-auto nb-panel p-5 ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
				<div className="mb-4 flex items-start justify-between gap-3">
					<h2 className="font-display text-xl font-bold text-brand">{title}</h2>
					{hideClose ? null : (
						<button type="button" className="nb-btn-ghost !px-2 !py-1" onClick={onClose}>
							Close
						</button>
					)}
				</div>
				{children}
			</div>
		</div>
	)
}
