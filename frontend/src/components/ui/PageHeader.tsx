import type { ReactNode } from 'react'
import { Alert, SuccessBlock } from '@/components/ui/Alert'
import { t } from '@/lib/i18n'

export function PageHeader({
	eyebrow,
	title,
	subtitle,
	actions,
}: {
	eyebrow?: string
	title: string
	subtitle?: string
	actions?: ReactNode
}) {
	return (
		<div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
			<div>
				{eyebrow ? <p className="nb-label mb-1">{eyebrow}</p> : null}
				<h1 className="text-balance text-3xl font-bold tracking-tight text-brand">{title}</h1>
				{subtitle ? <p className="mt-1 max-w-2xl text-pretty text-sm text-ink/65">{subtitle}</p> : null}
			</div>
			{actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
		</div>
	)
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
	return (
		<div className="rounded-panel border border-dashed border-surface-line bg-paper px-4 py-10 text-center">
			<p className="font-semibold text-brand-deep">{title}</p>
			{body ? <p className="mt-1 text-sm text-ink/55">{body}</p> : null}
		</div>
	)
}

export function LoadingBlock({ label = t('Loading…'), rows = 3 }: { label?: string; rows?: number }) {
	return (
		<div className="nb-panel space-y-3 px-4 py-5" aria-busy="true" aria-label={label}>
			<p className="sr-only">{label}</p>
			{Array.from({ length: rows }).map((_, i) => (
				<div key={i} className="space-y-2">
					<div className="nb-skeleton h-3 w-1/3" />
					<div className="nb-skeleton h-10 w-full" />
				</div>
			))}
		</div>
	)
}

export function ErrorBlock({ message }: { message: string }) {
	return <Alert tone="error">{message}</Alert>
}

export { SuccessBlock }
