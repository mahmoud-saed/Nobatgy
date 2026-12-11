import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { ageFromDob, fmtDate } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { ClinicFooter, HandRule, Letterhead, Pen, PrintShell, SignatureBlock, type PrintClinic, type PrintDoctor, type PrintPatient, type PrintSize, type PrintStyle } from './kit'

type NotePrint = {
	name: string
	status?: string
	date?: string | null
	clinic: PrintClinic
	doctor: PrintDoctor
	patient: PrintPatient
	chief_complaint?: string | null
	vitals: { bp_systolic?: number; bp_diastolic?: number; pulse?: number; temperature?: number; spo2?: number; blood_sugar?: number; weight?: number }
	examination?: string | null
	diagnosis?: string | null
	medical_opinion?: string | null
	treatment_plan?: string | null
	follow_up_date?: string | null
}

function vitalsLine(v: NotePrint['vitals']): string {
	return [
		v.bp_systolic ? `الضغط ${v.bp_systolic}/${v.bp_diastolic || '-'}` : '',
		v.pulse ? `النبض ${v.pulse}` : '',
		v.temperature ? `الحرارة ${v.temperature}` : '',
		v.spo2 ? `الأكسجين ${v.spo2}%` : '',
		v.blood_sugar ? `السكر العشوائي ${v.blood_sugar}` : '',
		v.weight ? `الوزن ${v.weight} كجم` : '',
	]
		.filter(Boolean)
		.join(' — ')
}

/** The تقرير طبي, written the way Egyptian doctors word it on their pad. */
export function OpinionPrint() {
	const { noteId = '' } = useParams()
	const [style, setStyle] = useState<PrintStyle>('hand')
	const [size, setSize] = useState<PrintSize>('A5')
	const { data, error, isLoading } = useFrappeGetCall<{ message: NotePrint }>('nobatgy.api.clinical.get_note_print', { clinical_note: noteId }, `note-print-${noteId}`)
	const d = unwrapMessage<NotePrint>(data)

	if (isLoading) return <div className="p-8"><LoadingBlock /></div>
	if (error) return <div className="p-8"><ErrorBlock message={errMessage(error)} /></div>
	if (!d) return null

	const hand = style === 'hand'
	const age = ageFromDob(d.patient.dob)
	const female = d.patient.sex === 'Female'
	const vitals = vitalsLine(d.vitals || {})

	const paragraphs: [string, string | null | undefined][] = [
		['', `حضر${female ? 'ت' : ''} إلينا ${female ? 'السيدة' : 'السيد'}/ ${d.patient.patient_name || ''}${age ? ` — السن ${age}` : ''} بتاريخ ${d.date ? fmtDate(d.date, { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''}`],
		[female ? 'تشكو من:' : 'يشكو من:', d.chief_complaint],
		['وبالكشف:', [vitals, d.examination].filter(Boolean).join('\n')],
		['التشخيص:', d.diagnosis],
		['الرأي الطبي:', d.medical_opinion],
		[female ? 'وتحتاج إلى:' : 'ويحتاج إلى:', d.treatment_plan],
		['المتابعة:', d.follow_up_date ? fmtDate(d.follow_up_date, { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }) : null],
	]

	return (
		<PrintShell backTo={`/clinical/notes/${encodeURIComponent(d.name)}`} style={style} setStyle={setStyle} size={size} setSize={setSize} draft={d.status !== 'Approved'} fitKey={d.name}>
			<Letterhead clinic={d.clinic} doctor={d.doctor} subtitle="تقرير طبي" />

			<section className="flex-1 space-y-[2.2mm] px-[8mm] pt-[5mm] leading-[2]">
				{paragraphs
					.filter(([, v]) => v && String(v).trim())
					.map(([label, value], i) => (
						<div key={i}>
							{label ? <Pen text={label} hand={hand} size={1.45} seed={600 + i} bold /> : null}{' '}
							{String(value)
								.split('\n')
								.map((line, j) => (
									<span key={j} className={j ? 'block ps-[4mm]' : ''}>
										<Pen text={line} hand={hand} size={1.38} seed={700 + i * 10 + j} />
									</span>
								))}
						</div>
					))}

				<HandRule seed={88} hand={hand} width="45%" />
				<p>
					<Pen text={`وقد أُعطي هذا التقرير بناءً على طلب${female ? 'ها' : 'ه'} لتقديمه لمن يهمه الأمر دون أدنى مسؤولية على العيادة.`} hand={hand} size={1.25} seed={99} />
				</p>
			</section>

			<SignatureBlock clinic={d.clinic} doctor={d.doctor} hand={hand} />
			<ClinicFooter clinic={d.clinic} />
		</PrintShell>
	)
}
