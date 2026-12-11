import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { IconCheck, IconHeartbeat, IconPencil, IconPulse } from '@/components/ui/Icons'
import { Field } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { fmtDateTime, num } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetDoc, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'

export type Intake = {
	chief_complaint?: string | null
	intake_notes?: string | null
	bp_systolic?: number | null
	bp_diastolic?: number | null
	pulse?: number | null
	respiratory_rate?: number | null
	temperature?: number | null
	spo2?: number | null
	blood_sugar?: number | null
	weight?: number | null
	height?: number | null
	bmi?: number | null
	intake_by?: string | null
	intake_by_name?: string | null
	intake_on?: string | null
	notes?: string | null
}

type Flag = 'low' | 'high' | 'ok'

/** Simple adult reference ranges — enough to draw the doctor's eye, not to diagnose. */
function flagFor(key: string, v?: number | null, v2?: number | null): Flag {
	if (!v) return 'ok'
	switch (key) {
		case 'bp':
			if (v >= 140 || (v2 || 0) >= 90) return 'high'
			if (v < 90 || (v2 || 99) < 60) return 'low'
			return 'ok'
		case 'pulse':
			return v > 100 ? 'high' : v < 60 ? 'low' : 'ok'
		case 'temperature':
			return v >= 37.8 ? 'high' : v < 35.5 ? 'low' : 'ok'
		case 'spo2':
			return v < 94 ? 'low' : 'ok'
		case 'blood_sugar':
			return v > 200 ? 'high' : v < 70 ? 'low' : 'ok'
		case 'respiratory_rate':
			return v > 22 ? 'high' : v < 10 ? 'low' : 'ok'
		case 'bmi':
			return v >= 30 ? 'high' : v < 18.5 ? 'low' : 'ok'
		default:
			return 'ok'
	}
}

export function hasIntake(i?: Intake | null): boolean {
	if (!i) return false
	return !!(i.chief_complaint || i.intake_notes || i.bp_systolic || i.pulse || i.temperature || i.spo2 || i.blood_sugar || i.weight || i.height || i.respiratory_rate)
}

function VitalTile({ label, value, unit, flag }: { label: string; value: ReactNode; unit?: string; flag: Flag }) {
	const tone =
		flag === 'high' ? 'border-danger/30 bg-danger-surface text-danger-text' : flag === 'low' ? 'border-warning/30 bg-warning-surface text-warning-text' : 'border-surface-line bg-paper text-brand'
	return (
		<div className={`rounded-xl border px-3 py-2.5 ${tone}`}>
			<p className="text-[11px] font-medium opacity-75">{label}</p>
			<p className="tabular mt-0.5 text-lg font-bold leading-tight" dir="ltr">
				{value}
				{unit ? <span className="ms-1 text-[11px] font-medium opacity-70">{unit}</span> : null}
			</p>
			{flag !== 'ok' ? <p className="mt-0.5 text-[10px] font-semibold">{flag === 'high' ? t('High') : t('Low')}</p> : null}
		</div>
	)
}

export function VitalsGrid({ i }: { i: Intake }) {
	const tiles: ReactNode[] = []
	if (i.bp_systolic)
		tiles.push(<VitalTile key="bp" label={t('Blood pressure')} value={`${i.bp_systolic}/${i.bp_diastolic || '—'}`} unit="mmHg" flag={flagFor('bp', i.bp_systolic, i.bp_diastolic)} />)
	if (i.pulse) tiles.push(<VitalTile key="pulse" label={t('Pulse')} value={i.pulse} unit="bpm" flag={flagFor('pulse', i.pulse)} />)
	if (i.temperature) tiles.push(<VitalTile key="temp" label={t('Temperature')} value={num(i.temperature, 1)} unit="°C" flag={flagFor('temperature', i.temperature)} />)
	if (i.spo2) tiles.push(<VitalTile key="spo2" label={t('Oxygen (SpO₂)')} value={i.spo2} unit="%" flag={flagFor('spo2', i.spo2)} />)
	if (i.respiratory_rate) tiles.push(<VitalTile key="rr" label={t('Respiratory rate')} value={i.respiratory_rate} unit="/min" flag={flagFor('respiratory_rate', i.respiratory_rate)} />)
	if (i.blood_sugar) tiles.push(<VitalTile key="sugar" label={t('Blood sugar')} value={i.blood_sugar} unit="mg/dL" flag={flagFor('blood_sugar', i.blood_sugar)} />)
	if (i.weight) tiles.push(<VitalTile key="w" label={t('Weight')} value={num(i.weight, 1)} unit="kg" flag="ok" />)
	if (i.height) tiles.push(<VitalTile key="h" label={t('Height')} value={num(i.height, 1)} unit="cm" flag="ok" />)
	if (i.bmi) tiles.push(<VitalTile key="bmi" label="BMI" value={num(i.bmi, 1)} flag={flagFor('bmi', i.bmi)} />)
	if (!tiles.length) return null
	return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">{tiles}</div>
}

/** What reception / nursing recorded before the doctor opened the case. */
export function IntakeSummary({ intake, onEdit, title }: { intake?: Intake | null; onEdit?: () => void; title?: string }) {
	const filled = hasIntake(intake)
	return (
		<section className="nb-panel overflow-hidden">
			<header className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-line bg-gradient-to-l from-accent/5 to-transparent px-5 py-3.5">
				<div className="flex items-center gap-2.5">
					<span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10 text-accent">
						<IconPulse size={18} />
					</span>
					<div>
						<h2 className="text-base font-bold text-brand">{title || t('Complaint & vital signs')}</h2>
						<p className="text-[11px] text-ink/50">
							{intake?.intake_on
								? t('Recorded by {name} · {when}', { name: intake.intake_by_name || intake.intake_by || '—', when: fmtDateTime(intake.intake_on) })
								: t('Recorded by reception or nursing before the consultation')}
						</p>
					</div>
				</div>
				{onEdit ? (
					<button type="button" className="nb-btn-ghost !py-1.5 text-xs" onClick={onEdit}>
						<IconPencil size={14} />
						{filled ? t('Edit') : t('Add')}
					</button>
				) : null}
			</header>
			<div className="space-y-4 px-5 py-4">
				{!filled ? (
					<p className="py-4 text-center text-sm text-ink/45">{t('No complaint or vitals recorded yet.')}</p>
				) : (
					<>
						{intake?.chief_complaint ? (
							<div>
								<p className="text-[11px] font-semibold text-ink/50">{t('Chief complaint')}</p>
								<p className="mt-1 whitespace-pre-wrap text-[15px] font-semibold leading-7 text-ink">{intake.chief_complaint}</p>
							</div>
						) : null}
						{intake ? <VitalsGrid i={intake} /> : null}
						{intake?.intake_notes ? (
							<div className="rounded-lg bg-surface px-3 py-2.5">
								<p className="text-[11px] font-semibold text-ink/50">{t('Notes from reception')}</p>
								<p className="mt-0.5 whitespace-pre-wrap text-sm text-ink/80">{intake.intake_notes}</p>
							</div>
						) : null}
					</>
				)}
				{intake?.notes ? (
					<div className="rounded-lg border border-dashed border-surface-line px-3 py-2.5">
						<p className="text-[11px] font-semibold text-ink/50">{t('Booking notes')}</p>
						<p className="mt-0.5 whitespace-pre-wrap text-sm text-ink/75">{intake.notes}</p>
					</div>
				) : null}
			</div>
		</section>
	)
}

const COMPLAINT_CHIPS = ['Fever', 'Headache', 'Cough', 'Abdominal pain', 'Follow-up', 'Back pain', 'Sore throat', 'Vomiting', 'Diarrhea', 'Dizziness', 'Chest pain', 'Skin rash']

type NumKey = 'bp_systolic' | 'bp_diastolic' | 'pulse' | 'respiratory_rate' | 'temperature' | 'spo2' | 'blood_sugar' | 'weight' | 'height'

export function IntakeModal({
	appointment,
	patientName,
	initial,
	onClose,
	onSaved,
}: {
	appointment: string
	patientName?: string
	initial?: Intake | null
	onClose: () => void
	onSaved: (i: Intake) => void
}) {
	const { call, loading } = useFrappePostCall('nobatgy.api.appointment.save_intake')
	const [error, setError] = useState<string | null>(null)
	const [f, setF] = useState<Intake>({ ...(initial || {}) })
	const [ready, setReady] = useState(false)
	// Always edit the full current intake (queue cards only carry a subset of fields).
	const { data: fresh } = useFrappeGetDoc<Intake & { name: string }>('Appointment', appointment)
	useEffect(() => {
		if (fresh && !ready) {
			setF({
				chief_complaint: fresh.chief_complaint,
				intake_notes: fresh.intake_notes,
				bp_systolic: fresh.bp_systolic || null,
				bp_diastolic: fresh.bp_diastolic || null,
				pulse: fresh.pulse || null,
				respiratory_rate: fresh.respiratory_rate || null,
				temperature: fresh.temperature || null,
				spo2: fresh.spo2 || null,
				blood_sugar: fresh.blood_sugar || null,
				weight: fresh.weight || null,
				height: fresh.height || null,
			})
			setReady(true)
		}
	}, [fresh, ready])

	async function save() {
		setError(null)
		try {
			const res = unwrapMessage<Intake>(
				await call({
					appointment,
					values: intakePayload(f),
				})
			)
			if (res) onSaved(res)
		} catch (e) {
			setError(errMessage(e))
		}
	}


	return (
		<Modal
			open
			wide
			onClose={onClose}
			title={patientName ? t('Intake · {name}', { name: patientName }) : t('Complaint & vital signs')}
			footer={
				<div className="flex items-center justify-between gap-2">
					<p className="hidden text-xs text-ink/50 sm:block">{t('The doctor sees this in the visit overview.')}</p>
					<div className="flex gap-2">
						<button type="button" className="nb-btn-ghost" onClick={onClose}>
							{t('Cancel')}
						</button>
						<button type="button" className="nb-btn-primary" disabled={loading || !ready} onClick={() => void save()}>
							<IconCheck size={16} />
							{loading ? t('Saving…') : t('Save for the doctor')}
						</button>
					</div>
				</div>
			}
		>
			<div className="space-y-4">
				{error ? <Alert tone="error">{error}</Alert> : null}
				<IntakeFields value={f} onChange={setF} autoFocus />
			</div>
		</Modal>
	)
}


/** Values to send to the server ('' clears a field). */
export function intakePayload(f: Intake) {
	return {
		chief_complaint: f.chief_complaint || '',
		intake_notes: f.intake_notes || '',
		bp_systolic: f.bp_systolic ?? '',
		bp_diastolic: f.bp_diastolic ?? '',
		pulse: f.pulse ?? '',
		respiratory_rate: f.respiratory_rate ?? '',
		temperature: f.temperature ?? '',
		spo2: f.spo2 ?? '',
		blood_sugar: f.blood_sugar ?? '',
		weight: f.weight ?? '',
		height: f.height ?? '',
	}
}

/** Only the filled intake fields, for creating a new appointment in one request. */
export function intakeForCreate(f: Intake) {
	const out: Record<string, string | number> = {}
	for (const [k, v] of Object.entries(intakePayload(f))) if (v !== '' && v !== null && v !== undefined) out[k] = typeof v === 'string' ? v.trim() : v
	return out
}

/** Complaint + vitals + notes form, shared by the intake dialog, booking / walk-in and edit forms. */
export function IntakeFields({ value: f, onChange, autoFocus, compact }: { value: Intake; onChange: (next: Intake) => void; autoFocus?: boolean; compact?: boolean }) {
	const setF = (next: Intake) => onChange(next)
	const setNum = (k: NumKey, v: string) => onChange({ ...f, [k]: v === '' ? null : Number(v) })
	const numVal = (k: NumKey) => (f[k] ? String(f[k]) : '')
	const bmi = f.weight && f.height ? f.weight / (f.height / 100) ** 2 : null
	function addChip(c: string) {
		const label = t(c)
		const cur = (f.chief_complaint || '').trim()
		if (cur.includes(label)) return
		onChange({ ...f, chief_complaint: cur ? `${cur}، ${label}` : label })
	}

	const numInput = (k: NumKey, label: string, unit: string, opts: { step?: string; placeholder?: string } = {}) => (
		<label className="block">
			<span className="nb-label">{label}</span>
			<div className="relative mt-1.5">
				<input
					className="nb-input tabular pe-14 text-lg font-semibold"
					dir="ltr"
					inputMode="decimal"
					type="number"
					step={opts.step || '1'}
					placeholder={opts.placeholder}
					value={numVal(k)}
					onChange={(e) => setNum(k, e.target.value)}
				/>
				<span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] text-ink/40" dir="ltr">
					{unit}
				</span>
			</div>
		</label>
	)

	return (
		<div className={compact ? 'space-y-4' : 'space-y-5'}>
			<div className="space-y-2">
				<Field label={t('Chief complaint')}>
					<textarea
						className="nb-input min-h-[84px] text-[15px]"
						autoFocus={autoFocus}
						value={f.chief_complaint || ''}
						onChange={(e) => setF({ ...f, chief_complaint: e.target.value })}
						placeholder={t('In the patient’s own words — what brought them today?')}
					/>
				</Field>
				<div className="flex flex-wrap gap-1.5">
					{COMPLAINT_CHIPS.map((c) => (
						<button key={c} type="button" onClick={() => addChip(c)} className="rounded-full border border-surface-line bg-paper px-2.5 py-1 text-[11px] font-medium text-ink/65 transition hover:border-accent/50 hover:text-accent">
							+ {t(c)}
						</button>
					))}
				</div>
			</div>

			<section className="space-y-3 rounded-xl border border-surface-line bg-surface/60 p-4">
				<h3 className="flex items-center gap-2 text-sm font-bold text-brand">
					<IconHeartbeat size={16} />
					{t('Vital signs')}
					<span className="text-[11px] font-normal text-ink/45">({t('optional')})</span>
				</h3>
				<div className="grid gap-3 sm:grid-cols-4">
					<div className="sm:col-span-2">
						<span className="nb-label">{t('Blood pressure')}</span>
						<div className="mt-1.5 flex items-center gap-2" dir="ltr">
							<input className="nb-input tabular text-center text-lg font-semibold" type="number" inputMode="numeric" placeholder="120" value={numVal('bp_systolic')} onChange={(e) => setNum('bp_systolic', e.target.value)} aria-label={t('Systolic')} />
							<span className="text-xl text-ink/30">/</span>
							<input className="nb-input tabular text-center text-lg font-semibold" type="number" inputMode="numeric" placeholder="80" value={numVal('bp_diastolic')} onChange={(e) => setNum('bp_diastolic', e.target.value)} aria-label={t('Diastolic')} />
							<span className="text-[11px] text-ink/40">mmHg</span>
						</div>
					</div>
					{numInput('pulse', t('Pulse'), 'bpm', { placeholder: '80' })}
					{numInput('temperature', t('Temperature'), '°C', { step: '0.1', placeholder: '37.0' })}
					{numInput('spo2', t('Oxygen (SpO₂)'), '%', { placeholder: '98' })}
					{numInput('respiratory_rate', t('Respiratory rate'), '/min', { placeholder: '16' })}
					{numInput('blood_sugar', t('Blood sugar'), 'mg/dL', { placeholder: '110' })}
					<div className="hidden sm:block" />
					{numInput('weight', t('Weight'), 'kg', { step: '0.1' })}
					{numInput('height', t('Height'), 'cm', { step: '0.1' })}
					<div className="flex items-end sm:col-span-2">
						{bmi ? (
							<p className="w-full rounded-lg bg-paper px-3 py-2.5 text-sm">
								BMI <span className="tabular font-bold text-brand">{num(bmi, 1)}</span>
							</p>
						) : null}
					</div>
				</div>
			</section>

			<Field label={t('Notes for the doctor')}>
				<textarea className="nb-input min-h-[70px]" value={f.intake_notes || ''} onChange={(e) => setF({ ...f, intake_notes: e.target.value })} placeholder={t('Allergies mentioned, previous reports brought, anything the doctor should know…')} />
			</Field>
		</div>
	)
}

/* ------------------------------------------------------------------ launcher context (used by queue cards) */

type LaunchRow = { name: string; patient_name?: string } & Intake
type Launcher = { open: (row: LaunchRow) => void }
const IntakeCtx = createContext<Launcher | null>(null)

export function IntakeLauncherProvider({ children, onSaved }: { children: ReactNode; onSaved?: () => void }) {
	const [row, setRow] = useState<LaunchRow | null>(null)
	return (
		<IntakeCtx.Provider value={{ open: setRow }}>
			{children}
			{row ? (
				<IntakeModal
					appointment={row.name}
					patientName={row.patient_name}
					initial={row}
					onClose={() => setRow(null)}
					onSaved={() => {
						setRow(null)
						onSaved?.()
					}}
				/>
			) : null}
		</IntakeCtx.Provider>
	)
}

export function useIntakeLauncher(): Launcher | null {
	return useContext(IntakeCtx)
}
