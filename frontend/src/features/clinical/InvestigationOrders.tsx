import { useState } from 'react'
import { IconPlus, IconTrash } from '@/components/ui/Icons'
import { Segmented } from '@/components/ui/kit'
import { t } from '@/lib/i18n'

export type InvestigationOrder = {
	name?: string
	investigation_type?: 'Laboratory' | 'Radiology' | 'Other' | string
	test_name?: string
	urgent?: number
	notes?: string
}

type Kind = 'Laboratory' | 'Radiology' | 'Other'

export const LAB_CHIPS = [
	'CBC',
	'ESR',
	'CRP',
	'Fasting blood sugar',
	'HbA1c',
	'Lipid profile',
	'Liver function tests',
	'Kidney function tests',
	'TSH',
	'Urine analysis',
	'Stool analysis',
	'Vitamin D',
	'Serum iron & ferritin',
	'Uric acid',
	'PT / INR',
	'H. pylori Ag in stool',
]

export const RADIOLOGY_CHIPS = [
	'Chest X-ray',
	'Abdominal ultrasound',
	'Pelvic ultrasound',
	'Pelvi-abdominal ultrasound',
	'Echocardiography',
	'ECG',
	'CT brain',
	'MRI lumbar spine',
	'Knee X-ray',
	'Thyroid ultrasound',
	'Doppler lower limbs',
]

const TYPE_TONE: Record<string, string> = {
	Laboratory: 'bg-info-surface text-info-text',
	Radiology: 'bg-warning-surface text-warning-text',
	Other: 'bg-surface-muted text-brand-deep',
}

export function InvestigationOrders({
	orders,
	onChange,
	disabled,
}: {
	orders: InvestigationOrder[]
	onChange: (next: InvestigationOrder[]) => void
	disabled?: boolean
}) {
	const [kind, setKind] = useState<Kind>('Laboratory')
	const [text, setText] = useState('')
	const chips = kind === 'Radiology' ? RADIOLOGY_CHIPS : kind === 'Laboratory' ? LAB_CHIPS : []
	const has = (name: string) => orders.some((o) => (o.test_name || '').toLowerCase() === name.toLowerCase())

	function add(name: string, type: Kind = kind) {
		const clean = name.trim()
		if (!clean || has(clean)) return
		onChange([...orders, { investigation_type: type, test_name: clean, urgent: 0, notes: '' }])
	}

	return (
		<div className="space-y-4">
			{orders.length ? (
				<ul className="space-y-2">
					{orders.map((o, idx) => (
						<li key={`${o.test_name}-${idx}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-surface-line bg-paper px-3 py-2">
							<span className={`nb-chip ${TYPE_TONE[o.investigation_type || 'Other'] || TYPE_TONE.Other}`}>{t(o.investigation_type === 'Radiology' ? 'Imaging' : o.investigation_type === 'Laboratory' ? 'Lab' : 'Other')}</span>
							<span className="min-w-0 flex-1 font-semibold" dir="auto">
								{o.test_name}
							</span>
							<input
								className="nb-input !w-44 !py-1 text-xs"
								placeholder={t('Note (optional)')}
								value={o.notes || ''}
								disabled={disabled}
								onChange={(e) => onChange(orders.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x)))}
							/>
							<button
								type="button"
								disabled={disabled}
								onClick={() => onChange(orders.map((x, i) => (i === idx ? { ...x, urgent: x.urgent ? 0 : 1 } : x)))}
								className={`rounded-md border px-2 py-1 text-[11px] font-bold transition ${o.urgent ? 'border-danger bg-danger text-white' : 'border-surface-line text-ink/50 hover:border-danger/40'}`}
							>
								{t('Urgent')}
							</button>
							{!disabled ? (
								<button type="button" className="nb-btn-ghost !px-2 !py-1 text-ink/45 hover:text-danger-text" aria-label={t('Remove')} onClick={() => onChange(orders.filter((_, i) => i !== idx))}>
									<IconTrash size={14} />
								</button>
							) : null}
						</li>
					))}
				</ul>
			) : (
				<p className="rounded-xl border border-dashed border-surface-line px-4 py-4 text-center text-sm text-ink/45">{t('No tests or imaging requested.')}</p>
			)}

			{!disabled ? (
				<div className="space-y-3 rounded-xl bg-surface/70 p-3">
					<div className="flex flex-wrap items-center gap-2">
						<Segmented<Kind>
							size="sm"
							value={kind}
							onChange={setKind}
							options={[
								{ value: 'Laboratory', label: t('Lab') },
								{ value: 'Radiology', label: t('Imaging') },
								{ value: 'Other', label: t('Other') },
							]}
						/>
						<form
							className="flex min-w-[14rem] flex-1 gap-2"
							onSubmit={(e) => {
								e.preventDefault()
								add(text)
								setText('')
							}}
						>
							<input className="nb-input !py-1.5" dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Type a test or scan and press Enter')} />
							<button type="submit" className="nb-btn-primary !px-2.5 !py-1.5" aria-label={t('Add')}>
								<IconPlus size={15} />
							</button>
						</form>
					</div>
					{chips.length ? (
						<div className="flex flex-wrap gap-1.5">
							{chips.map((c) => {
								const on = has(c)
								return (
									<button
										key={c}
										type="button"
										disabled={on}
										onClick={() => add(c)}
										className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
											on ? 'border-success/30 bg-success-surface text-success-text' : 'border-surface-line bg-paper text-ink/70 hover:border-brand/40'
										}`}
										dir="ltr"
									>
										{on ? '✓ ' : '+ '}
										{c}
									</button>
								)
							})}
						</div>
					) : null}
				</div>
			) : null}
		</div>
	)
}
