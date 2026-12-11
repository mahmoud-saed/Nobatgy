import { useCallback, useState, type ReactNode } from 'react'
import { Modal } from '@/components/ui/Modal'
import { t } from '@/lib/i18n'

export type ConfirmOptions = {
	title: string
	message: ReactNode
	confirmLabel?: string
	cancelLabel?: string
	/** accent = primary clinic action (finish); danger = destructive */
	tone?: 'accent' | 'danger' | 'brand'
}

type Pending = {
	options: ConfirmOptions
	resolve: (value: boolean) => void
}

export function ConfirmDialogView({
	open,
	title,
	message,
	confirmLabel = t('Confirm'),
	cancelLabel = t('Cancel'),
	tone = 'brand',
	busy,
	onConfirm,
	onCancel,
}: {
	open: boolean
	title: string
	message: ReactNode
	confirmLabel?: string
	cancelLabel?: string
	tone?: 'accent' | 'danger' | 'brand'
	busy?: boolean
	onConfirm: () => void
	onCancel: () => void
}) {
	const confirmCls =
		tone === 'accent' ? 'nb-btn-accent' : tone === 'danger' ? 'nb-btn-danger' : 'nb-btn-primary'

	return (
		<Modal
			open={open}
			title={title}
			elevate
			hideClose
			onClose={busy ? () => undefined : onCancel}
			footer={
				<div className="flex flex-wrap justify-end gap-2">
					<button type="button" className="nb-btn-ghost" disabled={busy} onClick={onCancel}>
						{cancelLabel}
					</button>
					<button type="button" className={confirmCls} disabled={busy} onClick={onConfirm}>
						{busy ? t("Working…") : confirmLabel}
					</button>
				</div>
			}
		>
			<div className="text-sm leading-relaxed text-ink/75">{message}</div>
		</Modal>
	)
}

/** Promise-based confirm for any flow — renders one shared dialog. */
export function useConfirmDialog() {
	const [pending, setPending] = useState<Pending | null>(null)

	const confirm = useCallback((options: ConfirmOptions) => {
		return new Promise<boolean>((resolve) => {
			setPending({ options, resolve })
		})
	}, [])

	const close = useCallback((value: boolean) => {
		setPending((cur) => {
			cur?.resolve(value)
			return null
		})
	}, [])

	const dialog = (
		<ConfirmDialogView
			open={!!pending}
			title={pending?.options.title || ''}
			message={pending?.options.message}
			confirmLabel={pending?.options.confirmLabel}
			cancelLabel={pending?.options.cancelLabel}
			tone={pending?.options.tone}
			onCancel={() => close(false)}
			onConfirm={() => close(true)}
		/>
	)

	return { confirm, dialog }
}
