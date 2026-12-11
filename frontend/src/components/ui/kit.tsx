import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { initials, num } from '@/lib/format'
import { t } from '@/lib/i18n'

/* ------------------------------------------------------------------ Field */

export function Field({
	label,
	hint,
	required,
	children,
	className = '',
}: {
	label: string
	hint?: string
	required?: boolean
	children: ReactNode
	className?: string
}) {
	return (
		<label className={`block space-y-1.5 ${className}`.trim()}>
			<span className="nb-label">
				{label}
				{required ? <span className="text-danger"> *</span> : null}
			</span>
			{children}
			{hint ? <span className="block text-xs text-ink/50">{hint}</span> : null}
		</label>
	)
}

/* ------------------------------------------------------------------ Switch */

export function Switch({
	checked,
	onChange,
	label,
	description,
	disabled,
}: {
	checked: boolean
	onChange: (value: boolean) => void
	label?: string
	description?: string
	disabled?: boolean
}) {
	return (
		<div className="flex items-start justify-between gap-4 py-2">
			{label ? (
				<div className="min-w-0">
					<p className="text-sm font-semibold text-ink">{label}</p>
					{description ? <p className="mt-0.5 text-xs text-ink/55">{description}</p> : null}
				</div>
			) : null}
			<button
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				disabled={disabled}
				data-on={checked}
				className="nb-switch disabled:opacity-50"
				onClick={() => onChange(!checked)}
			>
				<span className="nb-switch-knob" />
			</button>
		</div>
	)
}

/* ------------------------------------------------------------------ Segmented */

export function Segmented<T extends string>({
	value,
	options,
	onChange,
	size = 'md',
}: {
	value: T
	options: { value: T; label: string }[]
	onChange: (value: T) => void
	size?: 'sm' | 'md'
}) {
	return (
		<div className="inline-flex rounded-lg border border-surface-line bg-paper p-0.5" role="radiogroup">
			{options.map((o) => {
				const active = o.value === value
				return (
					<button
						key={o.value}
						type="button"
						role="radio"
						aria-checked={active}
						className={`rounded-md font-semibold transition duration-200 ${size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'} ${
							active ? 'bg-brand text-white shadow-sm' : 'text-ink/60 hover:text-ink'
						}`}
						onClick={() => onChange(o.value)}
					>
						{o.label}
					</button>
				)
			})}
		</div>
	)
}

/* ------------------------------------------------------------------ Avatar */

export function Avatar({ name, image, size = 36 }: { name?: string | null; image?: string | null; size?: number }) {
	if (image) {
		return <img src={image} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
	}
	return (
		<span className="nb-avatar" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }} aria-hidden>
			{initials(name)}
		</span>
	)
}

/* ------------------------------------------------------------------ KPI */

export function Kpi({
	label,
	value,
	sub,
	icon: Icon,
	tone = 'brand',
	trend,
}: {
	label: string
	value: ReactNode
	sub?: ReactNode
	icon?: ComponentType<{ size?: number; className?: string }>
	tone?: 'brand' | 'accent' | 'success' | 'danger' | 'info'
	trend?: number | null
}) {
	const toneCls = {
		brand: 'bg-brand/10 text-brand',
		accent: 'bg-warning-surface text-warning-text',
		success: 'bg-success-surface text-success-text',
		danger: 'bg-danger-surface text-danger-text',
		info: 'bg-info-surface text-info-text',
	}[tone]
	return (
		<div className="nb-kpi">
			<div className="flex items-center justify-between gap-2">
				<p className="text-xs font-semibold text-ink/55">{label}</p>
				{Icon ? (
					<span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${toneCls}`}>
						<Icon size={17} />
					</span>
				) : null}
			</div>
			<p className="tabular text-2xl font-bold tracking-tight text-brand">{value}</p>
			<div className="flex items-center gap-2 text-xs text-ink/55">
				{trend != null && Number.isFinite(trend) ? (
					<span className={`font-semibold ${trend >= 0 ? 'text-success-text' : 'text-danger-text'}`}>
						{trend >= 0 ? '▲' : '▼'} {num(Math.abs(trend), 1)}%
					</span>
				) : null}
				{sub}
			</div>
		</div>
	)
}

/* ------------------------------------------------------------------ Section card */

export function Section({
	title,
	subtitle,
	actions,
	children,
	className = '',
	padded = true,
}: {
	title?: ReactNode
	subtitle?: ReactNode
	actions?: ReactNode
	children: ReactNode
	className?: string
	padded?: boolean
}) {
	return (
		<section className={`nb-panel ${className}`.trim()}>
			{title || actions ? (
				<header className="flex flex-wrap items-start justify-between gap-3 border-b border-surface-line px-5 py-4">
					<div className="min-w-0">
						{title ? <h2 className="text-base font-bold text-brand">{title}</h2> : null}
						{subtitle ? <p className="mt-0.5 text-xs text-ink/55">{subtitle}</p> : null}
					</div>
					{actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
				</header>
			) : null}
			<div className={padded ? 'px-5 py-4' : ''}>{children}</div>
		</section>
	)
}

/* ------------------------------------------------------------------ Bar chart (SVG, RTL-aware) */

export function BarChart({
	data,
	height = 180,
	color = 'var(--brand)',
	format = (v: number) => num(v),
	labelEvery = 1,
}: {
	data: { label: string; value: number; hint?: string }[]
	height?: number
	color?: string
	format?: (v: number) => string
	labelEvery?: number
}) {
	const [hover, setHover] = useState<number | null>(null)
	const max = Math.max(1, ...data.map((d) => d.value))
	const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl'
	const items = rtl ? [...data].reverse() : data
	const barW = 100 / Math.max(1, items.length)
	const active = hover != null ? items[hover] : null
	return (
		<div className="relative">
			<div className="mb-2 h-5 text-xs font-semibold text-brand-deep">
				{active ? `${active.hint || active.label}: ${format(active.value)}` : ''}
			</div>
			<svg viewBox={`0 0 100 ${height / 3}`} preserveAspectRatio="none" className="block w-full" style={{ height }} role="img">
				{[0.25, 0.5, 0.75].map((g) => (
					<line key={g} x1="0" x2="100" y1={(height / 3) * g} y2={(height / 3) * g} stroke="var(--line)" strokeWidth="0.15" />
				))}
				{items.map((d, i) => {
					const h = (d.value / max) * (height / 3 - 2)
					return (
						<rect
							key={i}
							x={i * barW + barW * 0.18}
							y={height / 3 - h}
							width={barW * 0.64}
							height={Math.max(h, d.value ? 0.6 : 0)}
							rx="0.6"
							fill={color}
							opacity={hover == null || hover === i ? 0.9 : 0.35}
							onMouseEnter={() => setHover(i)}
							onMouseLeave={() => setHover(null)}
						>
							<title>{`${d.hint || d.label}: ${format(d.value)}`}</title>
						</rect>
					)
				})}
			</svg>
			{/* flex follows document direction, so iterate in source order to line up with the bars */}
			<div className="mt-1 flex text-[10px] text-ink/45">
				{data.map((d, i) => (
					<span key={i} className="flex-1 truncate text-center">
						{i % labelEvery === 0 ? d.label : ''}
					</span>
				))}
			</div>
		</div>
	)
}

/* ------------------------------------------------------------------ Donut */

const DONUT_COLORS = ['#001427', '#e36414', '#2a9d8e', '#2f4858', '#f4a261', '#6c757d', '#8ab17d', '#c44b3a']

export function Donut({
	data,
	format = (v: number) => num(v),
	size = 140,
}: {
	data: { label: string; value: number }[]
	format?: (v: number) => string
	size?: number
}) {
	const total = data.reduce((s, d) => s + d.value, 0)
	if (!total) return <p className="py-6 text-center text-sm text-ink/45">{t('No data yet')}</p>
	let acc = 0
	const r = 15.9155
	return (
		<div className="flex flex-wrap items-center gap-5">
			<svg viewBox="0 0 42 42" style={{ width: size, height: size }} className="shrink-0 -rotate-90">
				<circle cx="21" cy="21" r={r} fill="transparent" stroke="var(--line)" strokeWidth="5" />
				{data.map((d, i) => {
					const pct = (d.value / total) * 100
					const el = (
						<circle
							key={i}
							cx="21"
							cy="21"
							r={r}
							fill="transparent"
							stroke={DONUT_COLORS[i % DONUT_COLORS.length]}
							strokeWidth="5"
							strokeDasharray={`${pct} ${100 - pct}`}
							strokeDashoffset={-acc}
						>
							<title>{`${d.label}: ${format(d.value)}`}</title>
						</circle>
					)
					acc += pct
					return el
				})}
			</svg>
			<ul className="min-w-0 flex-1 space-y-1.5 text-sm">
				{data.map((d, i) => (
					<li key={i} className="flex items-center justify-between gap-3">
						<span className="flex min-w-0 items-center gap-2">
							<span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
							<span className="truncate">{d.label}</span>
						</span>
						<span className="tabular shrink-0 text-ink/70">{format(d.value)}</span>
					</li>
				))}
			</ul>
		</div>
	)
}

/* ------------------------------------------------------------------ Progress list */

export function BarList({
	rows,
	format = (v: number) => num(v),
}: {
	rows: { label: ReactNode; value: number; sub?: ReactNode }[]
	format?: (v: number) => string
}) {
	const max = Math.max(1, ...rows.map((r) => r.value))
	if (!rows.length) return <p className="py-6 text-center text-sm text-ink/45">{t('No data yet')}</p>
	return (
		<ul className="space-y-3">
			{rows.map((r, i) => (
				<li key={i}>
					<div className="mb-1 flex items-center justify-between gap-3 text-sm">
						<span className="min-w-0 truncate font-medium">{r.label}</span>
						<span className="tabular shrink-0 text-ink/70">
							{format(r.value)}
							{r.sub ? <span className="ms-2 text-xs text-ink/45">{r.sub}</span> : null}
						</span>
					</div>
					<div className="h-2 overflow-hidden rounded-full bg-surface-muted">
						<div className="h-full rounded-full bg-brand-deep" style={{ width: `${(r.value / max) * 100}%` }} />
					</div>
				</li>
			))}
		</ul>
	)
}

/* ------------------------------------------------------------------ Toasts */

type Toast = { id: number; tone: 'success' | 'error' | 'info'; message: string }
type ToastCtx = { push: (message: string, tone?: Toast['tone']) => void }
const ToastContext = createContext<ToastCtx | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
	const [items, setItems] = useState<Toast[]>([])
	const seq = useRef(0)
	const push = useCallback((message: string, tone: Toast['tone'] = 'success') => {
		const id = ++seq.current
		setItems((prev) => [...prev, { id, tone, message }])
		window.setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 4200)
	}, [])
	const value = useMemo(() => ({ push }), [push])
	return (
		<ToastContext.Provider value={value}>
			{children}
			<div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4" aria-live="polite">
				{items.map((x) => (
					<div
						key={x.id}
						className={`pointer-events-auto max-w-md rounded-lg px-4 py-2.5 text-sm font-semibold shadow-soft ${
							x.tone === 'error' ? 'bg-danger text-white' : x.tone === 'info' ? 'bg-brand text-white' : 'bg-success text-white'
						}`}
					>
						{x.message}
					</div>
				))}
			</div>
		</ToastContext.Provider>
	)
}

export function useToast(): ToastCtx {
	const ctx = useContext(ToastContext)
	return ctx || { push: () => undefined }
}

/* ------------------------------------------------------------------ Days picker */

export const WEEK_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const

export function DaysPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
	const selected = new Set(value.split(',').map((d) => d.trim()).filter(Boolean))
	return (
		<div className="flex flex-wrap gap-1.5">
			{WEEK_DAYS.map((d) => {
				const on = selected.has(d)
				return (
					<button
						key={d}
						type="button"
						aria-pressed={on}
						className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
							on ? 'border-brand bg-brand text-white' : 'border-surface-line bg-paper text-ink/60 hover:border-brand/40'
						}`}
						onClick={() => {
							const next = new Set(selected)
							if (on) next.delete(d)
							else next.add(d)
							onChange(WEEK_DAYS.filter((x) => next.has(x)).join(','))
						}}
					>
						{t(d)}
					</button>
				)
			})}
		</div>
	)
}
