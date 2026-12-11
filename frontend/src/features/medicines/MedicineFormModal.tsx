import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Field } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappePostCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import type { MedicineHit } from '@/lib/types'
import { DOSAGE_FORMS, DOSE_CHIPS, DURATION_CHIPS, FREQUENCY_CHIPS, ROUTES, TIMING_CHIPS } from './medicineOptions'

export type MedicineRecord = MedicineHit & {
	manufacturer?: string
	alternative_names?: string
	is_active?: number
	clinic?: string | null
}

type Form = {
	brand_name: string
	brand_name_ar: string
	generic_name: string
	strength: string
	dosage_form: string
	manufacturer: string
	category: string
	default_route: string
	default_dose: string
	default_frequency: string
	default_duration: string
	default_timing: string
	default_instructions: string
}

export function ChipInput({ value, onChange, chips, placeholder }: { value: string; onChange: (v: string) => void; chips: string[]; placeholder?: string }) {
	return (
		<div className="space-y-1.5">
			<input className="nb-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
			<div className="flex flex-wrap gap-1">
				{chips.map((c) => (
					<button
						key={c}
						type="button"
						onClick={() => onChange(t(c))}
						className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
							value === t(c) ? 'border-brand bg-brand text-white' : 'border-surface-line bg-paper text-ink/65 hover:border-brand/40'
						}`}
					>
						{t(c)}
					</button>
				))}
			</div>
		</div>
	)
}

/** Create (or edit) a clinic medicine with its default dosage. */
export function MedicineFormModal({
	open,
	initialName = '',
	medicine,
	onClose,
	onSaved,
}: {
	open: boolean
	initialName?: string
	medicine?: MedicineRecord | null
	onClose: () => void
	onSaved: (m: MedicineRecord) => void
}) {
	const { call, loading } = useFrappePostCall('nobatgy.api.medicine.save_medicine')
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState<Form>(() => ({
		brand_name: medicine?.brand_name || initialName,
		brand_name_ar: medicine?.brand_name_ar || '',
		generic_name: medicine?.generic_name || '',
		strength: medicine?.strength || '',
		dosage_form: medicine?.dosage_form || 'Tablet',
		manufacturer: medicine?.manufacturer || '',
		category: medicine?.category || '',
		default_route: medicine?.default_route || 'Oral',
		default_dose: medicine?.default_dose || '',
		default_frequency: medicine?.default_frequency || '',
		default_duration: medicine?.default_duration || '',
		default_timing: medicine?.default_timing || '',
		default_instructions: medicine?.default_instructions || '',
	}))
	const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			const res = unwrapMessage<MedicineRecord>(await call({ name: medicine?.name, values: form }))
			if (res) onSaved({ ...res, is_private: true })
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open={open}
			wide
			onClose={onClose}
			title={medicine ? t('Edit medicine') : t('New medicine')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="medicine-form" className="nb-btn-primary" disabled={loading}>
						{loading ? t('Saving…') : medicine ? t('Save') : t('Save medicine')}
					</button>
				</div>
			}
		>
			<form id="medicine-form" className="space-y-5" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<section className="space-y-3">
					<h3 className="text-sm font-bold text-brand">{t('Medicine details')}</h3>
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label={t('Trade name')} required>
							<input className="nb-input" dir="ltr" required autoFocus value={form.brand_name} onChange={(e) => set('brand_name', e.target.value)} placeholder="Panadol Extra" />
						</Field>
						<Field label={t('Arabic name')}>
							<input className="nb-input" dir="rtl" value={form.brand_name_ar} onChange={(e) => set('brand_name_ar', e.target.value)} placeholder="بنادول اكسترا" />
						</Field>
						<Field label={t('Active ingredient')}>
							<input className="nb-input" dir="ltr" value={form.generic_name} onChange={(e) => set('generic_name', e.target.value)} placeholder="Paracetamol + Caffeine" />
						</Field>
						<div className="grid grid-cols-2 gap-3">
							<Field label={t('Strength')}>
								<input className="nb-input" dir="ltr" value={form.strength} onChange={(e) => set('strength', e.target.value)} placeholder="500 mg" />
							</Field>
							<Field label={t('Form')}>
								<select className="nb-select" value={form.dosage_form} onChange={(e) => set('dosage_form', e.target.value)}>
									{DOSAGE_FORMS.map((f) => (
										<option key={f} value={f}>
											{t(f)}
										</option>
									))}
								</select>
							</Field>
						</div>
						<Field label={t('Manufacturer')}>
							<input className="nb-input" value={form.manufacturer} onChange={(e) => set('manufacturer', e.target.value)} />
						</Field>
						<Field label={t('Category')}>
							<input className="nb-input" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder={t('e.g. Analgesic')} />
						</Field>
					</div>
				</section>

				<section className="space-y-3 rounded-xl border border-surface-line bg-surface/60 p-4">
					<div>
						<h3 className="text-sm font-bold text-brand">{t('Default dosage')}</h3>
						<p className="text-xs text-ink/55">{t('Filled in automatically every time you prescribe this medicine. You can still change it per patient.')}</p>
					</div>
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label={t('Route')}>
							<select className="nb-select" value={form.default_route} onChange={(e) => set('default_route', e.target.value)}>
								{ROUTES.map((r) => (
									<option key={r} value={r}>
										{t(r)}
									</option>
								))}
							</select>
						</Field>
						<Field label={t('Dose')}>
							<ChipInput value={form.default_dose} onChange={(v) => set('default_dose', v)} chips={DOSE_CHIPS} />
						</Field>
						<Field label={t('Frequency')}>
							<ChipInput value={form.default_frequency} onChange={(v) => set('default_frequency', v)} chips={FREQUENCY_CHIPS} />
						</Field>
						<Field label={t('Duration')}>
							<ChipInput value={form.default_duration} onChange={(v) => set('default_duration', v)} chips={DURATION_CHIPS} />
						</Field>
						<Field label={t('Timing')}>
							<ChipInput value={form.default_timing} onChange={(v) => set('default_timing', v)} chips={TIMING_CHIPS} />
						</Field>
						<Field label={t('Instructions')}>
							<textarea className="nb-input min-h-[74px]" value={form.default_instructions} onChange={(e) => set('default_instructions', e.target.value)} />
						</Field>
					</div>
				</section>
			</form>
		</Modal>
	)
}

/** Dosage to prefill when a medicine is added to a prescription. */
export function dosageFor(m: MedicineHit) {
	const last = m.last_used || null
	return {
		route: m.default_route || last?.route || 'Oral',
		dose: m.default_dose || last?.dose || '',
		frequency: m.default_frequency || last?.frequency || '',
		duration: m.default_duration || last?.duration || '',
		timing: m.default_timing || last?.timing || '',
		instructions: m.default_instructions || last?.instructions || '',
	}
}
