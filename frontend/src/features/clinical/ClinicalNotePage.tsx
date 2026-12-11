import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, SuccessBlock } from '@/components/ui/Alert'
import { SoftBadge } from '@/components/ui/Badge'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { HandwritingPad } from '@/features/clinical/HandwritingPad'
import { ShareModal } from '@/features/messaging/ShareModal'
import { errMessage, useFrappeGetDoc, useFrappeGetDocList, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'

import { t } from '@/lib/i18n'
import { spaPath } from '@/lib/spa'
import { IconStethoscope } from '@/components/ui/Icons'
type Note = {
	name: string
	patient?: string
	patient_name?: string
	doctor?: string
	appointment?: string
	note_status?: string
	consultation_date?: string
	chief_complaint?: string
	examination?: string
	diagnosis?: string
	medical_opinion?: string
	treatment_plan?: string
	additional_notes?: string
	handwriting_image?: string
	follow_up_date?: string
}

// The chief complaint and vitals are recorded at intake (visit overview); this page is the doctor's opinion only.
const FIELD_GROUPS: Array<{ title: string; fields: Array<{ key: keyof Note; label: string; rows?: number; placeholder?: string }> }> = [
	{
		title: t("Examination & diagnosis"),
		fields: [
			{ key: 'examination', label: t("Examination"), rows: 4, placeholder: t("Findings on examination…") },
			{ key: 'diagnosis', label: t("Diagnosis"), rows: 2, placeholder: t("Working / final diagnosis") },
		],
	},
	{
		title: t("Opinion & plan"),
		fields: [
			{ key: 'medical_opinion', label: t("Medical opinion"), rows: 5 },
			{ key: 'treatment_plan', label: t("Treatment plan"), rows: 3 },
			{ key: 'additional_notes', label: t("Additional notes"), rows: 2 },
		],
	},
]

export function ClinicalNotePage({
	noteId: noteIdProp,
	embedded = false,
}: {
	noteId?: string
	embedded?: boolean
} = {}) {
	const { noteId: paramId = '' } = useParams()
	const noteId = noteIdProp || paramId
	const { data, error, isLoading, mutate } = useFrappeGetDoc<Note>('Clinical Note', noteId)
	const { updateDoc, loading: saving } = useFrappeUpdateDoc()
	const { call: saveHandwriting, loading: savingHw } = useFrappePostCall('nobatgy.api.clinical.save_handwriting')
	const { data: templates } = useFrappeGetDocList<{ name: string; title?: string; target_field?: string; body?: string }>('Medical Template', {
		fields: ['name', 'title', 'target_field', 'body'],
		limit: 100,
	})

	const [draft, setDraft] = useState<Partial<Note>>({})
	const [msg, setMsg] = useState<string | null>(null)
	const [err, setErr] = useState<string | null>(null)
	const [padOpen, setPadOpen] = useState(false)
	const [shareOpen, setShareOpen] = useState(false)

	useEffect(() => {
		if (!data) return
		setDraft({
			examination: data.examination,
			diagnosis: data.diagnosis,
			medical_opinion: data.medical_opinion,
			treatment_plan: data.treatment_plan,
			additional_notes: data.additional_notes,
			follow_up_date: data.follow_up_date,
			note_status: data.note_status,
		})
	}, [data])

	async function save(extra?: Partial<Note>) {
		setErr(null)
		try {
			await updateDoc('Clinical Note', noteId, { ...draft, ...extra })
			await mutate()
			setMsg(t("Note saved"))
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	function applyTemplate(tItem: { target_field?: string; body?: string }) {
		const target = tItem.target_field === 'chief_complaint' ? 'additional_notes' : tItem.target_field
		const field = (target || 'additional_notes') as keyof Note
		const prev = String(draft[field] || '')
		const next = prev ? `${prev}\n${tItem.body || ''}` : tItem.body || ''
		setDraft({ ...draft, [field]: next })
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <ErrorBlock message={t("Note not found")} />

	const approved = data.note_status === 'Approved'

	const actions = (
		<>
			{!embedded && data.patient ? (
				<Link className="nb-btn-ghost" to={`/patients/${data.patient}/timeline`}>
					{t("Timeline")}
				</Link>
			) : null}
			<button type="button" className="nb-btn-ghost" onClick={() => setPadOpen(true)}>
				{t("Handwriting")}
			</button>
			<button
				type="button"
				className="nb-btn-ghost"
				disabled={saving}
				onClick={() => {
					const open = () => window.open(spaPath(`/print/opinion/${encodeURIComponent(data.name)}`), '_blank', 'noopener')
					if (approved) open()
					else void save().then(open)
				}}
			>
				{t("Print medical report")}
			</button>
			{approved ? (
				<button type="button" className="nb-btn-accent" onClick={() => setShareOpen(true)}>
					{t("Share")}
				</button>
			) : null}
			<button type="button" className="nb-btn-primary" disabled={saving} onClick={() => void save()}>
				{saving ? t("Saving…") : t("Save")}
			</button>
			{!approved ? (
				<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void save({ note_status: 'Approved' })}>
					{t("Approve")}
				</button>
			) : null}
		</>
	)

	return (
		<div>
			{embedded ? (
				<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
					<SoftBadge>{t(data.note_status || 'Draft')}</SoftBadge>
					<div className="flex flex-wrap gap-2">{actions}</div>
				</div>
			) : (
				<>
					<PageHeader
						eyebrow={t("Clinical note")}
						title={data.patient_name || data.name}
						subtitle={`${data.consultation_date || ''} · ${data.doctor || ''}`}
						actions={actions}
					/>
					<div className="mb-4 flex flex-wrap gap-2">
						<SoftBadge>{t(data.note_status || 'Draft')}</SoftBadge>
						{data.appointment ? (
							<Link className="text-sm font-semibold text-brand underline-offset-2 hover:underline" to={`/appointments/${data.appointment}`}>
								{t("Open appointment")}
							</Link>
						) : null}
					</div>
				</>
			)}
			{msg ? (
				<div className="mb-3">
					<SuccessBlock message={msg} />
				</div>
			) : null}
			{err ? (
				<div className="mb-3">
					<Alert tone="error">{err}</Alert>
				</div>
			) : null}

			<div className="grid gap-4 lg:grid-cols-[1fr_240px]">
				<section className="nb-panel space-y-6 p-4 sm:p-5">
					<div className="flex items-start gap-3 rounded-xl bg-brand/5 px-4 py-3">
						<span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
							<IconStethoscope size={16} />
						</span>
						<div>
							<p className="font-bold text-brand">{t("Doctor's opinion")}</p>
							<p className="text-xs text-ink/55">{t("Only the doctor writes here. The complaint and vital signs are in the visit overview.")}</p>
						</div>
					</div>
					{FIELD_GROUPS.map((g) => (
						<fieldset key={g.title} className="space-y-4">
							<legend className="mb-1 text-xs font-bold uppercase text-accent">{g.title}</legend>
							{g.fields.map((f) => (
								<label key={f.key} className="block">
									<span className="nb-label">{f.label}</span>
									<textarea
										className="nb-input mt-2 leading-7"
										rows={f.rows || 3}
										placeholder={f.placeholder}
										value={String(draft[f.key] || '')}
										disabled={approved}
										onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
									/>
								</label>
							))}
						</fieldset>
					))}
					<label className="block max-w-xs">
						<span className="nb-label">{t("Follow-up date")}</span>
						<input
							type="date"
							className="nb-input mt-2"
							value={String(draft.follow_up_date || '')}
							disabled={approved}
							onChange={(e) => setDraft({ ...draft, follow_up_date: e.target.value })}
						/>
					</label>
					{data.handwriting_image ? (
						<div>
							<p className="nb-label mb-2">{t("Saved handwriting")}</p>
							<img src={data.handwriting_image} alt={t("Handwriting")} className="max-h-64 rounded-lg border border-surface-line" />
						</div>
					) : null}
				</section>

				<aside className="nb-panel h-fit p-4">
					<p className="nb-label mb-3">{t("Templates")}</p>
					<ul className="max-h-[70vh] space-y-1 overflow-auto">
						{(templates || []).map((tItem) => (
							<li key={tItem.name}>
								<button
									type="button"
									className="w-full rounded-lg px-2 py-1.5 text-start text-sm transition duration-300 ease-out hover:bg-surface-muted disabled:opacity-50"
									disabled={approved}
									onClick={() => applyTemplate(tItem)}
								>
									<span className="font-medium text-brand-deep">{tItem.title || tItem.name}</span>
									<span className="block text-xs text-ink/45">{tItem.target_field}</span>
								</button>
							</li>
						))}
					</ul>
				</aside>
			</div>

			<Modal open={padOpen} onClose={() => setPadOpen(false)} title={t("Handwriting pad")} wide>
				<HandwritingPad
					saving={savingHw}
					onSave={(image_data) =>
						void saveHandwriting({ clinical_note: noteId, image_data })
							.then(async () => {
								setPadOpen(false)
								setMsg(t("Handwriting saved"))
								await mutate()
							})
							.catch((e) => setErr(errMessage(e)))
					}
				/>
			</Modal>

			<ShareModal open={shareOpen} onClose={() => setShareOpen(false)} doctype="Clinical Note" name={noteId} />
		</div>
	)
}
