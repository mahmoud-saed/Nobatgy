import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Field, Segmented, Switch } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { errMessage, useFrappeCreateDoc, useFrappeUpdateDoc } from '@/lib/frappe'
import { t } from '@/lib/i18n'

export type InsuranceCompany = {
	name: string
	company_name: string
	company_name_ar?: string
	company_type?: string
	code?: string
	is_active?: number
	color?: string
	coverage_type?: 'Percent' | 'Fixed Amount'
	coverage_percent?: number
	coverage_amount?: number
	requires_approval?: number
	claim_cycle_days?: number
	max_visit_amount?: number
	contact_person?: string
	phone?: string
	email?: string
	address?: string
	contract_start?: string
	contract_end?: string
	notes?: string
}

export const COMPANY_TYPES = ['Insurance Company', 'Medical Network (TPA)', 'Corporate Contract', 'Syndicate', 'Government', 'Other'] as const

const FIELDS: (keyof InsuranceCompany)[] = [
	'company_name',
	'company_name_ar',
	'company_type',
	'code',
	'is_active',
	'color',
	'coverage_type',
	'coverage_percent',
	'coverage_amount',
	'requires_approval',
	'claim_cycle_days',
	'max_visit_amount',
	'contact_person',
	'phone',
	'email',
	'address',
	'contract_start',
	'contract_end',
	'notes',
]

export function InsuranceCompanyForm({ company, onClose, onSaved }: { company: InsuranceCompany | null; onClose: () => void; onSaved: () => void }) {
	const { createDoc, loading: creating } = useFrappeCreateDoc()
	const { updateDoc, loading: updating } = useFrappeUpdateDoc()
	const [error, setError] = useState<string | null>(null)
	const [f, setF] = useState<Partial<InsuranceCompany>>(
		company || { company_type: 'Insurance Company', is_active: 1, coverage_type: 'Percent', coverage_percent: 80, claim_cycle_days: 30, color: '#2f4858' }
	)
	const set = <K extends keyof InsuranceCompany>(k: K, v: InsuranceCompany[K]) => setF((x) => ({ ...x, [k]: v }))

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		const payload: Record<string, unknown> = {}
		for (const k of FIELDS) if (k in f) payload[k] = f[k] === '' ? null : f[k]
		payload.company_name = String(f.company_name || f.company_name_ar || '').trim()
		if (!payload.company_name) {
			setError(t('Company name is required.'))
			return
		}
		try {
			if (company) await updateDoc('Insurance Company', company.name, payload)
			else await createDoc('Insurance Company', payload)
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open
			wide
			onClose={onClose}
			title={company ? t('Edit insurance company') : t('Register insurance company')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="ins-company" className="nb-btn-primary" disabled={creating || updating}>
						{t('Save')}
					</button>
				</div>
			}
		>
			<form id="ins-company" className="space-y-5" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-3 sm:grid-cols-2">
					<Field label={t('Name (English)')} required>
						<input className="nb-input" dir="ltr" value={f.company_name || ''} onChange={(e) => set('company_name', e.target.value)} placeholder="MetLife Egypt" autoFocus />
					</Field>
					<Field label={t('Name (Arabic)')}>
						<input className="nb-input" dir="rtl" value={f.company_name_ar || ''} onChange={(e) => set('company_name_ar', e.target.value)} placeholder="ميتلايف مصر" />
					</Field>
					<Field label={t('Type')}>
						<select className="nb-select" value={f.company_type || 'Insurance Company'} onChange={(e) => set('company_type', e.target.value)}>
							{COMPANY_TYPES.map((x) => (
								<option key={x} value={x}>
									{t(x)}
								</option>
							))}
						</select>
					</Field>
					<div className="grid grid-cols-[1fr_5rem] gap-3">
						<Field label={t('Code / contract no.')}>
							<input className="nb-input" value={f.code || ''} onChange={(e) => set('code', e.target.value)} />
						</Field>
						<Field label={t('Color')}>
							<input type="color" className="h-10 w-full cursor-pointer rounded-lg border border-surface-line bg-paper p-1" value={f.color || '#2f4858'} onChange={(e) => set('color', e.target.value)} />
						</Field>
					</div>
				</div>

				<section className="space-y-3 rounded-xl border border-surface-line bg-surface/60 p-4">
					<h3 className="text-sm font-bold text-brand">{t('Default coverage')}</h3>
					<p className="-mt-2 text-xs text-ink/55">{t('Applied to new insured patients of this company. Each patient can still have their own terms.')}</p>
					<Segmented<'Percent' | 'Fixed Amount'>
						value={f.coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent'}
						onChange={(v) => set('coverage_type', v)}
						options={[
							{ value: 'Percent', label: t('Percent of visit') },
							{ value: 'Fixed Amount', label: t('Fixed amount') },
						]}
					/>
					<div className="grid gap-3 sm:grid-cols-3">
						{f.coverage_type === 'Fixed Amount' ? (
							<Field label={t('Covered amount (EGP)')}>
								<input type="number" min="0" className="nb-input" value={f.coverage_amount ?? ''} onChange={(e) => set('coverage_amount', Number(e.target.value))} />
							</Field>
						) : (
							<Field label={t('Covered %')}>
								<input type="number" min="0" max="100" className="nb-input" value={f.coverage_percent ?? ''} onChange={(e) => set('coverage_percent', Number(e.target.value))} />
							</Field>
						)}
						<Field label={t('Max covered per visit (EGP)')} hint={t('0 = no cap')}>
							<input type="number" min="0" className="nb-input" value={f.max_visit_amount ?? ''} onChange={(e) => set('max_visit_amount', Number(e.target.value))} />
						</Field>
						<Field label={t('Claim settlement (days)')}>
							<input type="number" min="0" className="nb-input" value={f.claim_cycle_days ?? ''} onChange={(e) => set('claim_cycle_days', Number(e.target.value))} />
						</Field>
					</div>
					<Switch checked={!!f.requires_approval} onChange={(v) => set('requires_approval', v ? 1 : 0)} label={t('Requires pre-approval')} description={t('Reception records an approval number on each visit.')} />
				</section>

				<div className="grid gap-3 sm:grid-cols-2">
					<Field label={t('Contact person')}>
						<input className="nb-input" value={f.contact_person || ''} onChange={(e) => set('contact_person', e.target.value)} />
					</Field>
					<Field label={t('Phone')}>
						<input className="nb-input ltr-field" value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} />
					</Field>
					<Field label={t('Email')}>
						<input className="nb-input ltr-field" type="email" value={f.email || ''} onChange={(e) => set('email', e.target.value)} />
					</Field>
					<div className="grid grid-cols-2 gap-3">
						<Field label={t('Contract start')}>
							<input type="date" className="nb-input" value={f.contract_start || ''} onChange={(e) => set('contract_start', e.target.value)} />
						</Field>
						<Field label={t('Contract end')}>
							<input type="date" className="nb-input" value={f.contract_end || ''} onChange={(e) => set('contract_end', e.target.value)} />
						</Field>
					</div>
					<Field label={t('Contract notes')} className="sm:col-span-2">
						<textarea className="nb-input min-h-[70px]" value={f.notes || ''} onChange={(e) => set('notes', e.target.value)} />
					</Field>
				</div>
				<div className="rounded-lg border border-surface-line px-4">
					<Switch checked={f.is_active !== 0} onChange={(v) => set('is_active', v ? 1 : 0)} label={t('Active')} description={t('Inactive companies cannot be selected for new visits.')} />
				</div>
			</form>
		</Modal>
	)
}
