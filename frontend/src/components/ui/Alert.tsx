import type { ReactNode } from 'react'

type Tone = 'error' | 'success' | 'info' | 'warning'

const toneClass: Record<Tone, string> = {
	error: 'nb-alert-error',
	success: 'nb-alert-success',
	info: 'nb-alert-info',
	warning: 'nb-alert-warning',
}

export function Alert({
	tone = 'info',
	children,
	className = '',
}: {
	tone?: Tone
	children: ReactNode
	className?: string
}) {
	return <div className={`${toneClass[tone]} ${className}`.trim()}>{children}</div>
}

export function SuccessBlock({ message }: { message: string }) {
	return <Alert tone="success">{message}</Alert>
}
