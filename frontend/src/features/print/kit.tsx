/**
 * Print kit shared by the روشتة and the تقرير طبي.
 *
 * Goal: look like a real Egyptian doctor's pad — a printed letterhead, then the body written
 * by hand in ballpoint: words that wobble, change size and tilt a little, hand-drawn rules
 * between items, a written "R/". Everything is deterministic (seeded) so reprints match.
 */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { IconArrowLeft, IconPrinter } from '@/components/ui/Icons'
import { Segmented } from '@/components/ui/kit'
import { ageFromDob, fmtDate, fmtTime } from '@/lib/format'
import { t } from '@/lib/i18n'

export type PrintClinic = {
	clinic_name?: string
	clinic_name_ar?: string
	specialty?: string
	logo?: string
	stamp?: string
	phone?: string
	whatsapp_number?: string
	address?: string
	city?: string
	governorate?: string
	working_days?: string
	opening_time?: string
	closing_time?: string
	print_header?: string
	print_footer?: string
	brand_color?: string
}

export type PrintDoctor = {
	doctor_name?: string
	doctor_name_ar?: string
	title_prefix?: string
	specialty?: string
	qualifications?: string
	signature?: string
	mobile?: string
} | null

export type PrintPatient = { patient_name?: string; dob?: string; sex?: string; name?: string }

export type PrintStyle = 'hand' | 'print'
export type PrintSize = 'A5' | 'A4'

/** Ballpoint inks — slight variation between words, like real pen pressure. */
const INKS = ['#1a3794', '#1d3c9e', '#16307f', '#203f9c', '#18348a']

const AR_FONT = "'Aref Ruqaa Ink', 'Aref Ruqaa', 'Nothing You Could Do', cursive"
const EN_FONT = "'Nothing You Could Do', 'Reenie Beanie', 'Caveat', 'Aref Ruqaa Ink', cursive"
const EN_SCRIBBLE = "'Reenie Beanie', 'Nothing You Could Do', 'Caveat', cursive"

const ARABIC = /[؀-ۿ]/

/** Tiny deterministic PRNG so the same document always "handwrites" the same way. */
export function rng(seed: number) {
	let x = (seed * 2654435761) % 4294967296 || 1
	return () => {
		x ^= x << 13
		x ^= x >>> 17
		x ^= x << 5
		return ((x >>> 0) % 10000) / 10000
	}
}

export function hashSeed(text: string, base = 0): number {
	let h = 2166136261 ^ base
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
	return Math.abs(h) || 1
}

/**
 * Handwritten text. Each word is its own slightly rotated / shifted / resized span, so lines
 * never look typeset. `size` is in em relative to the sheet's base size.
 */
export function Pen({
	text,
	hand,
	size = 1.3,
	seed = 0,
	scribble = false,
	bold = false,
	className = '',
	style,
	dir,
}: {
	text?: string | number | null
	hand: boolean
	size?: number
	seed?: number
	scribble?: boolean
	bold?: boolean
	className?: string
	style?: CSSProperties
	dir?: 'rtl' | 'ltr' | 'auto'
}) {
	// Strip invisible direction marks (Arabic date formats insert them) — they scramble word order.
	const value = text == null ? '' : String(text).replace(/[\u200E\u200F\u061C\u202A-\u202E]/g, '')
	const words = useMemo(() => value.split(/(\s+)/), [value])
	if (!value) return null
	if (!hand) {
		return (
			<span className={className} dir={dir} style={{ fontSize: `${size * 0.72}em`, fontWeight: bold ? 700 : 500, color: '#111', ...style }}>
				{value}
			</span>
		)
	}
	const r = rng(hashSeed(value, seed))
	const lineTilt = (r() - 0.5) * 2.2

	// Group consecutive Latin words into one left-to-right run. Every word is an inline-block
	// (so it can tilt), which would otherwise break bidi ordering of English inside Arabic.
	type Run = { ltr: boolean; parts: string[] }
	const runs: Run[] = []
	for (const w of words) {
		if (/^\s+$/.test(w)) {
			if (runs.length) runs[runs.length - 1].parts.push(w)
			continue
		}
		const ltr = !ARABIC.test(w)
		const last = runs[runs.length - 1]
		if (last && last.ltr === ltr) {
			last.parts.push(w)
			continue
		}
		// Move the space between scripts out of the previous run so it stays a neutral separator.
		const tail = last?.parts[last.parts.length - 1]
		if (last && tail && /^\s+$/.test(tail)) {
			last.parts.pop()
			runs.push({ ltr: false, parts: [tail] })
		}
		runs.push({ ltr, parts: [w] })
	}

	const renderWord = (w: string, i: number) => {
		// Tilted inline-block words swallow normal spaces, so use a fixed hand-sized gap.
		if (/^\s+$/.test(w)) return <span key={i} aria-hidden style={{ display: 'inline-block', width: `${size * 0.32}em` }}> </span>
		const isAr = ARABIC.test(w)
				const rot = (r() - 0.5) * (isAr ? 4 : 6)
				const dy = (r() - 0.5) * 3.2
				const sc = 0.92 + r() * 0.18
				const ink = INKS[Math.floor(r() * INKS.length)]
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							fontFamily: isAr ? AR_FONT : scribble ? EN_SCRIBBLE : EN_FONT,
							fontSize: `${size * sc * (isAr ? 1 : 0.95)}em`,
							fontWeight: bold && isAr ? 700 : 400,
							color: ink,
							transform: `translateY(${dy}px) rotate(${rot}deg) skewX(${isAr ? 0 : -6}deg)`,
							letterSpacing: isAr ? 0 : `${(r() - 0.4) * 0.04}em`,
							textShadow: `0 0 0.35px ${ink}`,
							lineHeight: 1.25,
						}}
					>
						{w}
					</span>
				)
	}

	let k = 0
	return (
		<span className={`inline ${className}`} dir={dir} style={{ display: 'inline', transform: `rotate(${lineTilt}deg)`, ...style }}>
			{runs.map((run, ri) =>
				run.ltr ? (
					<bdi key={ri} dir="ltr">
						{run.parts.map((w) => renderWord(w, k++))}
					</bdi>
				) : (
					<span key={ri}>{run.parts.map((w) => renderWord(w, k++))}</span>
				)
			)}
		</span>
	)
}

/** A rule drawn by hand across the column (like the dividers between drugs on a real pad). */
export function HandRule({ seed = 1, width = '55%', hand }: { seed?: number; width?: string; hand: boolean }) {
	if (!hand) return <div className="my-[1.5mm] h-px bg-[#c9d1d6]" style={{ width }} />
	const r = rng(seed * 97 + 3)
	const pts: string[] = []
	let y = 6 + (r() - 0.5) * 2
	for (let x = 0; x <= 200; x += 20) {
		y += (r() - 0.5) * 1.6
		pts.push(`${x},${y.toFixed(1)}`)
	}
	return (
		<svg viewBox="0 0 200 12" preserveAspectRatio="none" className="my-[1mm] block" style={{ width, height: '3.2mm', transform: `rotate(${(r() - 0.5) * 2}deg)` }} aria-hidden>
			<polyline points={pts.join(' ')} fill="none" stroke={INKS[0]} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
		</svg>
	)
}

/** "R/" written the way Egyptian doctors start the prescription. */
export function WrittenRx({ hand, brand }: { hand: boolean; brand: string }) {
	if (!hand)
		return (
			<div dir="ltr">
				<span className="font-serif italic leading-none" style={{ color: brand, fontSize: '2.4em' }}>
					℞
				</span>
			</div>
		)
	return (
		<div dir="ltr">
			<span className="inline-block leading-none" style={{ fontFamily: EN_SCRIBBLE, color: INKS[2], fontSize: '3.1em', transform: 'rotate(-8deg)' }}>
				R/
			</span>
		</div>
	)
}

const AR_DAYS: Record<string, string> = { Sat: 'السبت', Sun: 'الأحد', Mon: 'الإثنين', Tue: 'الثلاثاء', Wed: 'الأربعاء', Thu: 'الخميس', Fri: 'الجمعة' }

function stripTitle(n?: string | null) {
	return (n || '').replace(/^\s*(dr|prof|د|أ\.?\s*د)\.?\s+/i, '').trim()
}

export function doctorNames(doc: PrintDoctor) {
	const nameEn = stripTitle(doc?.doctor_name)
	const nameAr = stripTitle(doc?.doctor_name_ar) || nameEn
	const titleAr = doc?.title_prefix === 'Prof.' ? 'أ.د.' : doc?.title_prefix === 'Consultant' ? 'د. استشاري' : 'د.'
	return { nameEn, nameAr, titleAr, titleEn: doc?.title_prefix || 'Dr.' }
}

/** Printed letterhead (this part of a real pad is typeset). */
export function Letterhead({ clinic, doctor, subtitle }: { clinic: PrintClinic; doctor: PrintDoctor; subtitle?: string }) {
	const brand = clinic.brand_color || '#001427'
	const { nameAr, nameEn, titleAr, titleEn } = doctorNames(doctor)
	return (
		<header className="px-[7mm] pt-[6mm]">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 flex-1 text-right">
					<p className="font-bold leading-tight" style={{ color: brand, fontSize: '1.6em' }}>
						{titleAr} {nameAr}
					</p>
					{doctor?.specialty ? (
						<p className="mt-0.5 font-semibold" style={{ color: brand }}>
							{t(doctor.specialty)}
						</p>
					) : null}
					{doctor?.qualifications ? (
						<p className="mt-0.5 whitespace-pre-line leading-snug text-[#3d4b55]" style={{ fontSize: '0.84em' }}>
							{doctor.qualifications}
						</p>
					) : null}
				</div>
				<div className="flex shrink-0 flex-col items-center px-2">
					{clinic.logo ? (
						<img src={clinic.logo} alt="" className="h-[15mm] w-[15mm] object-contain" />
					) : (
						<span className="flex h-[13mm] w-[13mm] items-center justify-center rounded-full text-white" style={{ background: brand, fontSize: '1.5em' }}>
							℞
						</span>
					)}
					<p className="mt-1 max-w-[30mm] text-center font-semibold leading-tight" style={{ color: brand, fontSize: '0.78em' }}>
						{clinic.clinic_name_ar || clinic.clinic_name}
					</p>
				</div>
				<div className="min-w-0 flex-1 text-left" dir="ltr">
					<p className="font-bold leading-tight" style={{ color: brand, fontSize: '1.32em' }}>
						{titleEn} {nameEn}
					</p>
					{doctor?.specialty ? (
						<p className="mt-0.5 font-semibold" style={{ color: brand, fontSize: '0.9em' }}>
							{doctor.specialty}
						</p>
					) : null}
					{clinic.print_header ? (
						<p className="mt-0.5 whitespace-pre-line leading-snug text-[#3d4b55]" style={{ fontSize: '0.8em' }}>
							{clinic.print_header}
						</p>
					) : null}
				</div>
			</div>
			<div className="mt-[3mm] h-[2px]" style={{ background: brand }} />
			<div className="mt-[0.8mm] h-px opacity-40" style={{ background: brand }} />
			{subtitle ? (
				<p className="mx-auto mt-[3mm] w-fit rounded-full border px-4 py-0.5 text-center font-bold" style={{ borderColor: brand, color: brand, fontSize: '1.05em' }}>
					{subtitle}
				</p>
			) : null}
		</header>
	)
}

/** Printed labels with dotted lines, values filled in by hand. */
export function PatientLine({ patient, date, hand }: { patient: PrintPatient; date?: string | null; hand: boolean }) {
	const age = ageFromDob(patient.dob)
	const cells: [string, string | null | undefined][] = [
		['الاسم', patient.patient_name],
		['السن', age],
		['التاريخ', date ? fmtDate(date, { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''],
	]
	return (
		<section className="grid grid-cols-[1fr_auto_auto] items-end gap-x-[5mm] px-[7mm] pt-[4mm]">
			{cells.map(([label, value], i) => (
				<div key={label} className="flex min-w-0 items-end gap-1.5">
					<span className="shrink-0 font-semibold text-[#3d4b55]">{label}:</span>
					<span className="min-w-[14mm] flex-1 truncate border-b border-dotted border-[#8f9ba3] px-1 pb-0.5 leading-none">
						<Pen text={value || ''} hand={hand} size={1.45} seed={i + 11} />
					</span>
				</div>
			))}
		</section>
	)
}

export function SignatureBlock({ clinic, doctor, hand, left }: { clinic: PrintClinic; doctor: PrintDoctor; hand: boolean; left?: ReactNode }) {
	const { nameAr } = doctorNames(doctor)
	return (
		<section className="flex items-end justify-between px-[7mm] pb-[3mm] pt-[2mm]">
			<div className="min-w-[38mm]">{left}</div>
			<div className="relative flex flex-col items-center">
				{clinic.stamp ? (
					<img src={clinic.stamp} alt="" className="absolute -top-[9mm] end-[-10mm] h-[21mm] w-[21mm] rotate-[-14deg] object-contain opacity-75 mix-blend-multiply" />
				) : null}
				{doctor?.signature ? (
					<img src={doctor.signature} alt="" className="h-[13mm] object-contain mix-blend-multiply" />
				) : hand ? (
					<span style={{ transform: 'rotate(-5deg)' }}>
						<Pen text={nameAr} hand size={1.8} seed={77} />
					</span>
				) : (
					<span className="h-[10mm]" />
				)}
				<span className="mt-1 w-[34mm] border-t border-[#9aa6ae] pt-0.5 text-center text-[0.75em] text-[#5c6a73]">توقيع الطبيب</span>
			</div>
		</section>
	)
}

export function ClinicFooter({ clinic }: { clinic: PrintClinic }) {
	const brand = clinic.brand_color || '#001427'
	const days = (clinic.working_days || '')
		.split(',')
		.map((x) => AR_DAYS[x.trim()])
		.filter(Boolean)
	return (
		<>
			<footer className="px-[7mm] pb-[5mm]">
				<div className="h-px opacity-40" style={{ background: brand }} />
				<div className="mt-[1.5mm] flex flex-wrap items-center justify-center gap-x-[4mm] gap-y-0.5 text-center text-[#3d4b55]" style={{ fontSize: '0.8em' }}>
					{clinic.address || clinic.city ? <span>العنوان: {[clinic.address, clinic.city, clinic.governorate ? t(clinic.governorate) : ''].filter(Boolean).join('، ')}</span> : null}
					{clinic.phone ? (
						<span>
							ت: <span dir="ltr">{clinic.phone}</span>
						</span>
					) : null}
				</div>
				{days.length || clinic.opening_time ? (
					<p className="mt-0.5 text-center text-[#3d4b55]" style={{ fontSize: '0.78em' }}>
						مواعيد العيادة: {days.join(' – ')}
						{clinic.opening_time && clinic.closing_time ? ` من ${fmtTime(clinic.opening_time)} إلى ${fmtTime(clinic.closing_time)}` : ''}
					</p>
				) : null}
				{clinic.print_footer ? (
					<p className="mt-0.5 whitespace-pre-line text-center text-[#3d4b55]" style={{ fontSize: '0.78em' }}>
						{clinic.print_footer}
					</p>
				) : null}
			</footer>
			<div className="h-[2.5mm]" style={{ background: brand }} />
		</>
	)
}

const PAPER: Record<PrintSize, { w: string; h: string }> = { A5: { w: '148mm', h: '210mm' }, A4: { w: '210mm', h: '297mm' } }

/** Toolbar + exact-size sheet + auto-fit (long documents shrink slightly to stay on one page). */
export function PrintShell({
	backTo,
	style,
	setStyle,
	size,
	setSize,
	draft,
	extraControls,
	fitKey,
	children,
}: {
	backTo: string
	style: PrintStyle
	setStyle: (s: PrintStyle) => void
	size: PrintSize
	setSize: (s: PrintSize) => void
	draft?: boolean
	extraControls?: ReactNode
	fitKey?: unknown
	children: ReactNode
}) {
	const paper = PAPER[size]
	const [fit, setFit] = useState(1)
	const ref = useRef<HTMLElement | null>(null)
	useLayoutEffect(() => setFit(1), [size, style, fitKey])
	useLayoutEffect(() => {
		const el = ref.current
		if (el && el.scrollHeight > el.clientHeight + 1 && fit > 0.72) setFit((f) => Math.round((f - 0.03) * 100) / 100)
	})
	const base = 11 * (size === 'A4' ? 1.18 : 1) * fit

	return (
		<div className="min-h-dvh bg-[#e6e9eb] print:bg-white">
			<style>{`
				@page { size: ${size} portrait; margin: 0; }
				@media print {
					html, body, #root { background: #fff !important; }
					.rx-sheet { box-shadow: none !important; margin: 0 !important; }
				}
			`}</style>
			<div className="no-print sticky top-0 z-20 border-b border-surface-line bg-paper/95 backdrop-blur">
				<div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-2.5">
					<Link to={backTo} className="nb-btn-ghost !py-1.5 text-sm">
						<IconArrowLeft size={15} />
						{t('Back')}
					</Link>
					<Segmented<PrintStyle>
						size="sm"
						value={style}
						onChange={setStyle}
						options={[
							{ value: 'hand', label: t('Handwritten') },
							{ value: 'print', label: t('Printed') },
						]}
					/>
					<Segmented<PrintSize>
						size="sm"
						value={size}
						onChange={setSize}
						options={[
							{ value: 'A5', label: 'A5' },
							{ value: 'A4', label: 'A4' },
						]}
					/>
					{extraControls}
					{draft ? <span className="nb-chip bg-warning-surface text-warning-text">{t('Draft — not approved yet')}</span> : null}
					<button type="button" className="nb-btn-primary ms-auto" onClick={() => window.print()}>
						<IconPrinter size={16} />
						{t('Print')}
					</button>
				</div>
			</div>
			<div className="flex justify-center px-4 py-8 print:p-0">
				<article
					ref={ref}
					dir="rtl"
					className="rx-sheet relative flex flex-col overflow-hidden bg-white shadow-[0_10px_40px_rgba(0,20,39,0.18)]"
					style={{ width: paper.w, height: paper.h, fontSize: `${base}px`, fontFamily: "'IBM Plex Sans Arabic', Geist, sans-serif" }}
				>
					{children}
				</article>
			</div>
		</div>
	)
}
