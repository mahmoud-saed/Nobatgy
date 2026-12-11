import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { IconClock, IconPencil, IconPlus, IconTag } from '@/components/ui/Icons'
import { Field, Section, Switch, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { egp, num } from '@/lib/format'
import { errMessage, useFrappeCreateDoc, useFrappeGetDocList, useFrappeUpdateDoc } from '@/lib/frappe'
import { localized, t } from '@/lib/i18n'

type Service = {
	name: string
	type_name: string
	type_name_ar?: string
	default_price: number
	duration_minutes?: number
	is_active: number
	is_follow_up?: number
	color?: string
	description?: string
}

export function ServicesPage() {
	const toast = useToast()
	const { data, error, isLoading, mutate } = useFrappeGetDocList<Service>('Consultation Type', {
		fields: ['name', 'type_name', 'type_name_ar', 'default_price', 'duration_minutes', 'is_active', 'is_follow_up', 'color', 'description'],
		orderBy: { field: 'creation', order: 'asc' },
		limit: 200,
	})
	const [editing, setEditing] = useState<Service | 'new' | null>(null)
	const rows = data || []

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Services & prices')}
				subtitle={t('Consultation types, procedures and their default fees. Reception can still adjust the price per visit.')}
				actions={
					<button type="button" className="nb-btn-accent" onClick={() => setEditing('new')}>
						<IconPlus size={16} />
						{t('Add service')}
					</button>
				}
			/>
			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading ? <LoadingBlock /> : null}
			{!isLoading && !rows.length ? <EmptyState title={t('No services yet')} body={t('Add your consultation fee to start booking.')} /> : null}

			{rows.length ? (
				<Section padded={false}>
					<ul className="divide-y divide-surface-line">
						{rows.map((s) => (
							<li key={s.name} className={`flex flex-wrap items-center gap-4 px-5 py-4 ${s.is_active ? '' : 'opacity-55'}`}>
								<span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: s.color || 'var(--brand-deep)' }}>
									<IconTag size={18} />
								</span>
								<div className="min-w-0 flex-1">
									<p className="font-semibold">{localized(s.type_name, s.type_name_ar)}</p>
									<p className="flex flex-wrap items-center gap-3 text-xs text-ink/55">
										<span className="inline-flex items-center gap-1">
											<IconClock size={13} />
											{t('{n} min', { n: num(s.duration_minutes || 0) })}
										</span>
										{s.is_follow_up ? <span className="nb-chip bg-info-surface text-info-text">{t('Follow-up')}</span> : null}
										{!s.is_active ? <span className="nb-chip bg-surface-muted text-ink/55">{t('Hidden')}</span> : null}
									</p>
								</div>
								<p className="tabular text-lg font-bold text-brand">{egp(s.default_price)}</p>
								<button type="button" className="nb-btn-ghost !px-2 !py-1.5" onClick={() => setEditing(s)} aria-label={t('Edit')}>
									<IconPencil size={15} />
								</button>
							</li>
						))}
					</ul>
				</Section>
			) : null}

			{editing ? (
				<ServiceModal
					service={editing === 'new' ? null : editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null)
						toast.push(t('Service saved'))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}

function ServiceModal({ service, onClose, onSaved }: { service: Service | null; onClose: () => void; onSaved: () => void }) {
	const { createDoc, loading: creating } = useFrappeCreateDoc()
	const { updateDoc, loading: updating } = useFrappeUpdateDoc()
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState({
		type_name: service?.type_name || '',
		type_name_ar: service?.type_name_ar || '',
		default_price: String(service?.default_price ?? ''),
		duration_minutes: String(service?.duration_minutes ?? 15),
		is_active: service ? !!service.is_active : true,
		is_follow_up: !!service?.is_follow_up,
		color: service?.color || '#2f4858',
		description: service?.description || '',
	})

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		const payload = {
			type_name: form.type_name.trim() || form.type_name_ar.trim(),
			type_name_ar: form.type_name_ar.trim(),
			default_price: Number(form.default_price) || 0,
			duration_minutes: Number(form.duration_minutes) || 15,
			is_active: form.is_active ? 1 : 0,
			is_follow_up: form.is_follow_up ? 1 : 0,
			color: form.color,
			description: form.description,
		}
		if (!payload.type_name) {
			setError(t('Service name is required.'))
			return
		}
		try {
			if (service) await updateDoc('Consultation Type', service.name, payload)
			else await createDoc('Consultation Type', payload)
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open
			onClose={onClose}
			title={service ? t('Edit service') : t('Add service')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="service-form" className="nb-btn-primary" disabled={creating || updating}>
						{t('Save')}
					</button>
				</div>
			}
		>
			<form id="service-form" className="space-y-4" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label={t('Name (Arabic)')}>
						<input className="nb-input" dir="rtl" value={form.type_name_ar} onChange={(e) => setForm({ ...form, type_name_ar: e.target.value })} placeholder="كشف" />
					</Field>
					<Field label={t('Name (English)')}>
						<input className="nb-input" dir="ltr" value={form.type_name} onChange={(e) => setForm({ ...form, type_name: e.target.value })} placeholder="Consultation" />
					</Field>
					<Field label={t('Default price (EGP)')} required>
						<input type="number" min="0" className="nb-input" required value={form.default_price} onChange={(e) => setForm({ ...form, default_price: e.target.value })} />
					</Field>
					<Field label={t('Duration (minutes)')}>
						<input type="number" min="5" step="5" className="nb-input" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} />
					</Field>
				</div>
				<Field label={t('Color')}>
					<input type="color" className="h-10 w-24 cursor-pointer rounded-lg border border-surface-line bg-paper p-1" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
				</Field>
				<div className="divide-y divide-surface-line rounded-lg border border-surface-line px-4">
					<Switch checked={form.is_follow_up} onChange={(v) => setForm({ ...form, is_follow_up: v })} label={t('Follow-up visit')} description={t('Marks re-visits (استشارة) for reporting.')} />
					<Switch checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} label={t('Available for booking')} />
				</div>
			</form>
		</Modal>
	)
}
