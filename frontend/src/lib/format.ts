export function egp(value?: number | string | null): string {
	if (value == null || value === '') return '—'
	const n = typeof value === 'string' ? Number(value) : value
	if (Number.isNaN(n)) return String(value)
	return `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} EGP`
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
