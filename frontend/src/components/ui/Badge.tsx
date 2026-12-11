import type { ReactNode } from 'react'
import type { QueueStatus, PaymentStatus } from '@/lib/types'
import { t } from '@/lib/i18n'

const queueTone: Record<string, string> = {
	Booked: 'bg-brand/10 text-brand',
	Waiting: 'bg-warning-surface text-warning-text',
	Inside: 'bg-brand-deep text-white',
	Done: 'bg-success-surface text-success-text',
	Cancelled: 'bg-surface-muted text-ink/55',
	'No-show': 'bg-surface-muted text-ink/55',
}

const payTone: Record<string, string> = {
	Paid: 'bg-success-surface text-success-text',
	Unpaid: 'bg-warning-surface text-warning-text',
	Partial: 'bg-info-surface text-info-text',
}

const waTone: Record<string, string> = {
	Pending: 'bg-warning-surface text-warning-text',
	Confirmed: 'bg-success-surface text-success-text',
	'Cancelled by Patient': 'bg-danger-surface text-danger-text',
}

export function QueueBadge({ status }: { status?: QueueStatus | string }) {
	if (!status) return null
	return <span className={`nb-chip ${queueTone[status] || 'bg-surface-muted text-ink'}`}>{t(status)}</span>
}

export function PaymentBadge({ status }: { status?: PaymentStatus | string }) {
	if (!status) return null
	return <span className={`nb-chip ${payTone[status] || 'bg-surface-muted text-ink'}`}>{t(status)}</span>
}

export function WhatsAppBadge({ status }: { status?: string | null }) {
	if (!status) return null
	return <span className={`nb-chip ${waTone[status] || 'bg-surface-muted text-ink/55'}`}>{t('WA')} {t(status)}</span>
}

export function SoftBadge({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'accent' | 'muted' }) {
	const cls =
		tone === 'accent'
			? 'bg-warning-surface text-warning-text'
			: tone === 'muted'
				? 'bg-surface-muted text-brand-deep'
				: 'bg-brand/10 text-brand'
	return <span className={`nb-chip ${cls}`}>{children}</span>
}
