import type { ReactNode } from 'react'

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
				<h1 className="font-display text-3xl font-bold tracking-tight text-brand">{title}</h1>
				{subtitle ? <p className="mt-1 max-w-2xl text-sm text-ink/65">{subtitle}</p> : null}
			</div>
			{actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
		</div>
	)
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
	return (
		<div className="rounded-panel border border-dashed border-surface-line bg-paper/70 px-4 py-10 text-center">
			<p className="font-semibold text-brand-deep">{title}</p>
			{body ? <p className="mt-1 text-sm text-ink/55">{body}</p> : null}
		</div>
	)
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
	return <div className="rounded-panel border border-surface-line bg-paper px-4 py-8 text-center text-sm text-ink/55">{label}</div>
}

export function ErrorBlock({ message }: { message: string }) {
	return <div className="rounded-panel border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{message}</div>
}
