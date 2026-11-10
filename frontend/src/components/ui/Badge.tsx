import type { ReactNode } from 'react'
import type { QueueStatus, PaymentStatus } from '@/lib/types'

const queueTone: Record<string, string> = {
	Booked: 'bg-brand/10 text-brand',
	Waiting: 'bg-accent/15 text-accent',
	Inside: 'bg-brand-deep text-white',
	Done: 'bg-queue-done/15 text-queue-done',
	Cancelled: 'bg-surface-muted text-ink/55',
	'No-show': 'bg-surface-muted text-ink/55',
}

const payTone: Record<string, string> = {
	Paid: 'bg-queue-done/15 text-queue-done',
	Unpaid: 'bg-accent/15 text-accent',
	Partial: 'bg-brand/10 text-brand',
}

export function QueueBadge({ status }: { status?: QueueStatus | string }) {
	if (!status) return null
	return <span className={`nb-chip ${queueTone[status] || 'bg-surface-muted text-ink'}`}>{status}</span>
}

export function PaymentBadge({ status }: { status?: PaymentStatus | string }) {
	if (!status) return null
	return <span className={`nb-chip ${payTone[status] || 'bg-surface-muted text-ink'}`}>{status}</span>
}

export function SoftBadge({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'accent' | 'muted' }) {
	const cls =
		tone === 'accent'
			? 'bg-accent/15 text-accent'
			: tone === 'muted'
				? 'bg-surface-muted text-brand-deep'
				: 'bg-brand/10 text-brand'
	return <span className={`nb-chip ${cls}`}>{children}</span>
}
