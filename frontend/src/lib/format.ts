import { getLang, intlLocale, t } from '@/lib/i18n'

export function num(value?: number | string | null, digits = 0): string {
	if (value == null || value === '') return '—'
	const n = typeof value === 'string' ? Number(value) : value
	if (Number.isNaN(n)) return String(value)
	return n.toLocaleString(intlLocale(), { maximumFractionDigits: digits })
}

export function egp(value?: number | string | null): string {
	if (value == null || value === '') return '—'
	const n = typeof value === 'string' ? Number(value) : value
	if (Number.isNaN(n)) return String(value)
	const amount = n.toLocaleString(intlLocale(), { maximumFractionDigits: 2 })
	return getLang() === 'ar' ? `${amount} ج.م` : `${amount} EGP`
}

function toDate(value: string | Date): Date | null {
	if (value instanceof Date) return value
	const s = String(value)
	// Frappe dates are "YYYY-MM-DD" (local) or "YYYY-MM-DD HH:mm:ss(.ffffff)"
	const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s.replace(' ', 'T'))
	return Number.isNaN(d.getTime()) ? null : d
}

export function fmtDate(value?: string | Date | null, opts: Intl.DateTimeFormatOptions = {}): string {
	if (!value) return '—'
	const d = toDate(value)
	if (!d) return String(value)
	return d.toLocaleDateString(intlLocale(), { day: 'numeric', month: 'short', year: 'numeric', ...opts })
}

export function fmtDateShort(value?: string | Date | null): string {
	return fmtDate(value, { year: undefined, day: 'numeric', month: 'short' })
}

export function fmtWeekday(value?: string | Date | null): string {
	if (!value) return ''
	const d = toDate(value)
	return d ? d.toLocaleDateString(intlLocale(), { weekday: 'long' }) : ''
}

export function fmtDateTime(value?: string | Date | null): string {
	if (!value) return '—'
	const d = toDate(value)
	if (!d) return String(value)
	return d.toLocaleString(intlLocale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** "14:30:00" → "2:30 م" / "2:30 PM" */
export function fmtTime(value?: string | null): string {
	if (!value) return '—'
	const [h, m] = String(value).split(':')
	const d = new Date()
	d.setHours(Number(h) || 0, Number(m) || 0, 0, 0)
	return d.toLocaleTimeString(intlLocale(), { hour: 'numeric', minute: '2-digit' })
}

export function ageFromDob(dob?: string | null): string {
	if (!dob) return ''
	const d = toDate(dob)
	if (!d) return ''
	const now = new Date()
	let years = now.getFullYear() - d.getFullYear()
	const m = now.getMonth() - d.getMonth()
	if (m < 0 || (m === 0 && now.getDate() < d.getDate())) years--
	if (years < 1) {
		const months = Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth())
		return t('{n} mo', { n: months })
	}
	return t('{n} yrs', { n: years })
}

export function relativeDays(value?: string | null): string {
	if (!value) return ''
	const d = toDate(value)
	if (!d) return ''
	const days = Math.round((d.getTime() - new Date(todayISO() + 'T00:00:00').getTime()) / 86400000)
	if (days === 0) return t('Today')
	if (days === 1) return t('Tomorrow')
	if (days === -1) return t('Yesterday')
	return days > 0 ? t('In {n} days', { n: days }) : t('{n} days ago', { n: -days })
}

export function addDaysISO(iso: string, days: number): string {
	const d = toDate(iso) || new Date()
	d.setDate(d.getDate() + days)
	const y = d.getFullYear()
	const m = String(d.getMonth() + 1).padStart(2, '0')
	const day = String(d.getDate()).padStart(2, '0')
	return `${y}-${m}-${day}`
}

export function initials(name?: string | null): string {
	const parts = (name || '').trim().split(/\s+/).filter(Boolean)
	if (!parts.length) return '?'
	return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function todayISO(): string {
	const d = new Date()
	const y = d.getFullYear()
	const m = String(d.getMonth() + 1).padStart(2, '0')
	const day = String(d.getDate()).padStart(2, '0')
	return `${y}-${m}-${day}`
}

export function copyText(text: string): Promise<void> {
	if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
	return Promise.reject(new Error('Clipboard unavailable'))
}

export function printUrl(doctype: string, name: string, format: string): string {
	const q = new URLSearchParams({
		doctype,
		name,
		format,
		no_letterhead: '0',
	})
	return `/printview?${q.toString()}`
}

export function deskForm(doctype: string, name?: string): string {
	if (name) return `/app/${doctype.toLowerCase().replace(/ /g, '-')}/${encodeURIComponent(name)}`
	return `/app/${doctype.toLowerCase().replace(/ /g, '-')}/new`
}
