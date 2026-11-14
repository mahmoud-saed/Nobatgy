import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SoftBadge } from '@/components/ui/Badge'
import { ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { HandwritingPad } from '@/features/clinical/HandwritingPad'
import { ShareModal } from '@/features/messaging/ShareModal'
import { errMessage, useFrappeGetDoc, useFrappeGetDocList, useFrappePostCall, useFrappeUpdateDoc } from '@/lib/frappe'
import { printUrl } from '@/lib/format'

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

const FIELDS: Array<{ key: keyof Note; label: string; rows?: number }> = [
	{ key: 'chief_complaint', label: 'Chief complaint', rows: 3 },
	{ key: 'examination', label: 'Examination', rows: 4 },
	{ key: 'diagnosis', label: 'Diagnosis', rows: 3 },
	{ key: 'medical_opinion', label: 'Medical opinion', rows: 6 },
	{ key: 'treatment_plan', label: 'Treatment plan', rows: 3 },
	{ key: 'additional_notes', label: 'Additional notes', rows: 3 },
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
			chief_complaint: data.chief_complaint,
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
			setMsg('Note saved')
		} catch (e) {
			setErr(errMessage(e))
		}
	}

	function applyTemplate(t: { target_field?: string; body?: string }) {
		const field = (t.target_field || 'additional_notes') as keyof Note
		const prev = String(draft[field] || '')
		const next = prev ? `${prev}\n${t.body || ''}` : t.body || ''
		setDraft({ ...draft, [field]: next })
	}

	if (isLoading) return <LoadingBlock />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!data) return <ErrorBlock message="Note not found" />

	const approved = data.note_status === 'Approved'

	const actions = (
		<>
			{!embedded && data.patient ? (
				<Link className="nb-btn-ghost" to={`/patients/${data.patient}/timeline`}>
					Timeline
				</Link>
			) : null}
			<button type="button" className="nb-btn-ghost" onClick={() => setPadOpen(true)}>
				Handwriting
			</button>
			<a className="nb-btn-ghost" href={printUrl('Clinical Note', data.name, 'Medical Opinion')} target="_blank" rel="noreferrer">
				Print opinion
			</a>
			{approved ? (
				<button type="button" className="nb-btn-accent" onClick={() => setShareOpen(true)}>
					Share
				</button>
			) : null}
			<button type="button" className="nb-btn-primary" disabled={saving} onClick={() => void save()}>
				{saving ? 'Saving…' : 'Save'}
			</button>
			{!approved ? (
				<button type="button" className="nb-btn-accent" disabled={saving} onClick={() => void save({ note_status: 'Approved' })}>
					Approve
				</button>
			) : null}
		</>
	)

	return (
		<div>
			{embedded ? (
				<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap items-center gap-2">
						<SoftBadge>{data.note_status || 'Draft'}</SoftBadge>
						<span className="text-sm text-ink/55">{data.name}</span>
					</div>
					<div className="flex flex-wrap gap-2">{actions}</div>
				</div>
			) : (
				<>
					<PageHeader
						eyebrow="Clinical note"
						title={data.patient_name || data.name}
						subtitle={`${data.consultation_date || ''} · ${data.doctor || ''}`}
						actions={actions}
					/>
					<div className="mb-4 flex flex-wrap gap-2">
						<SoftBadge>{data.note_status || 'Draft'}</SoftBadge>
						{data.appointment ? (
							<Link className="text-sm font-semibold text-brand underline-offset-2 hover:underline" to={`/appointments/${data.appointment}`}>
								Appointment {data.appointment}
							</Link>
						) : null}
					</div>
				</>
			)}
			{msg ? <p className="mb-3 text-sm text-brand">{msg}</p> : null}
			{err ? <div className="mb-3"><ErrorBlock message={err} /></div> : null}

			<div className="grid gap-4 lg:grid-cols-[1fr_240px]">
				<section className="space-y-3">
					{FIELDS.map((f) => (
						<label key={f.key} className="nb-panel block p-4">
							<span className="nb-label">{f.label}</span>
							<textarea
								className="nb-input mt-2 min-h-[88px]"
								rows={f.rows || 3}
								value={String(draft[f.key] || '')}
								disabled={approved}
								onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
							/>
						</label>
					))}
					<label className="nb-panel block p-4">
						<span className="nb-label">Follow-up date</span>
						<input
							type="date"
							className="nb-input mt-2 max-w-xs"
							value={String(draft.follow_up_date || '')}
							disabled={approved}
							onChange={(e) => setDraft({ ...draft, follow_up_date: e.target.value })}
						/>
					</label>
					{data.handwriting_image ? (
						<div className="nb-panel p-4">
							<p className="nb-label mb-2">Saved handwriting</p>
							<img src={data.handwriting_image} alt="Handwriting" className="max-h-64 rounded-lg border border-surface-line" />
						</div>
					) : null}
				</section>

				<aside className="nb-panel h-fit p-4">
					<p className="nb-label mb-3">Templates</p>
					<ul className="max-h-[70vh] space-y-1 overflow-auto">
						{(templates || []).map((t) => (
							<li key={t.name}>
								<button
									type="button"
									className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-muted disabled:opacity-50"
									disabled={approved}
									onClick={() => applyTemplate(t)}
								>
									<span className="font-medium text-brand-deep">{t.title || t.name}</span>
									<span className="block text-xs text-ink/45">{t.target_field}</span>
								</button>
							</li>
						))}
					</ul>
				</aside>
			</div>

			<Modal open={padOpen} onClose={() => setPadOpen(false)} title="Handwriting pad" wide>
				<HandwritingPad
					saving={savingHw}
					onSave={(image_data) =>
						void saveHandwriting({ clinical_note: noteId, image_data })
							.then(async () => {
								setPadOpen(false)
								setMsg('Handwriting saved')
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
