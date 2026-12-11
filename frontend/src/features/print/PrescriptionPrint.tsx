import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Switch } from '@/components/ui/kit'
import { ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { fmtDate } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { ClinicFooter, HandRule, Letterhead, PatientLine, Pen, PrintShell, SignatureBlock, WrittenRx, type PrintClinic, type PrintDoctor, type PrintPatient, type PrintSize, type PrintStyle } from './kit'

type PrintData = {
	name: string
	status?: string
	date?: string
	notes?: string
	diagnosis?: string | null
	follow_up_date?: string | null
	clinic: PrintClinic
	doctor: PrintDoctor
	patient: PrintPatient
	items: { medicine_name?: string; route?: string; dose?: string; frequency?: string; duration?: string; timing?: string; instructions?: string }[]
	investigations: { investigation_type?: string; test_name?: string; urgent?: number; notes?: string }[]
}

export function PrescriptionPrint() {
	const { prescriptionId = '' } = useParams()
	const [style, setStyle] = useState<PrintStyle>('hand')
	const [size, setSize] = useState<PrintSize>('A5')
	const [showDx, setShowDx] = useState(false)
	const { data, error, isLoading } = useFrappeGetCall<{ message: PrintData }>('nobatgy.api.clinical.get_prescription_print', { prescription: prescriptionId }, `rx-print-${prescriptionId}`)
	const d = unwrapMessage<PrintData>(data)

	if (isLoading) return <div className="p-8"><LoadingBlock /></div>
	if (error) return <div className="p-8"><ErrorBlock message={errMessage(error)} /></div>
	if (!d) return null

	const hand = style === 'hand'
	const brand = d.clinic.brand_color || '#001427'
	const labs = d.investigations

	return (
		<PrintShell
			backTo={`/prescriptions/${encodeURIComponent(d.name)}`}
			style={style}
			setStyle={setStyle}
			size={size}
			setSize={setSize}
			draft={d.status !== 'Approved'}
			fitKey={`${showDx}-${d.items.length}-${labs.length}`}
			extraControls={
				d.diagnosis ? (
					<div className="w-56 rounded-lg border border-surface-line px-3 [&_div]:py-1">
						<Switch checked={showDx} onChange={setShowDx} label={t('Show diagnosis')} />
					</div>
				) : null
			}
		>
			<Letterhead clinic={d.clinic} doctor={d.doctor} />
			<PatientLine patient={d.patient} date={d.date} hand={hand} />

			<section className="relative flex-1 px-[7mm] pt-[3mm]">
				<WrittenRx hand={hand} brand={brand} />

				{showDx && d.diagnosis ? (
					<p className="mt-1">
						<span className="font-semibold text-[#3d4b55]" style={{ fontSize: '0.8em' }}>
							التشخيص:{' '}
						</span>
						<Pen text={d.diagnosis} hand={hand} size={1.25} seed={5} />
					</p>
				) : null}

				<ol className="mt-[1.5mm]" dir="ltr">
					{d.items.map((it, i) => {
						const how = [it.dose, it.frequency, it.timing].filter(Boolean).join(' ')
						const extra = [it.duration ? `لمدة ${it.duration}` : '', it.route && it.route !== 'Oral' ? t(it.route) : ''].filter(Boolean).join(' — ')
						const sig = [how, extra].filter(Boolean).join(' — ') + (it.instructions ? ` (${it.instructions})` : '')
						return (
							<li key={i} className="pb-[0.5mm]">
								<p className="leading-tight">
									<Pen text={`- ${it.medicine_name || ''}`} hand={hand} size={2.05} seed={100 + i} bold />
								</p>
								{sig.trim() ? (
									<p className="ps-[7mm] leading-snug" dir="rtl" style={{ textAlign: 'left' }}>
										<Pen text={sig} hand={hand} size={1.4} seed={200 + i} />
									</p>
								) : null}
								{i < d.items.length - 1 ? <HandRule seed={i + 3} hand={hand} width="62%" /> : null}
							</li>
						)
					})}
				</ol>

				{labs.length ? (
					<div className="mt-[4mm]">
						<HandRule seed={41} hand={hand} width="100%" />
						<p className="mt-[1mm]">
							<Pen text="مطلوب عمل:" hand={hand} size={1.45} seed={42} bold />
						</p>
						<ul className="mt-[0.5mm] grid grid-cols-2 gap-x-[4mm]" dir="ltr">
							{labs.map((inv, i) => (
								<li key={i} className="flex items-baseline gap-1">
									<Pen text={`- ${inv.test_name || ''}`} hand={hand} size={1.6} seed={300 + i} />
									{inv.urgent ? (
										<span className="rounded border px-1 text-[0.7em] font-bold" style={{ borderColor: '#b42318', color: '#b42318', transform: 'rotate(-4deg)' }}>
											عاجل
										</span>
									) : null}
									{inv.notes ? <Pen text={`(${inv.notes})`} hand={hand} size={1.1} seed={400 + i} /> : null}
								</li>
							))}
						</ul>
					</div>
				) : null}

				{d.notes ? (
					<div className="mt-[3mm] whitespace-pre-line leading-relaxed">
						{d.notes.split('\n').map((line, i) => (
							<p key={i}>
								<Pen text={line} hand={hand} size={1.35} seed={500 + i} />
							</p>
						))}
					</div>
				) : null}
			</section>

			<SignatureBlock
				clinic={d.clinic}
				doctor={d.doctor}
				hand={hand}
				left={
					d.follow_up_date ? (
						<p>
							<span className="font-semibold text-[#3d4b55]" style={{ fontSize: '0.8em' }}>
								الإعادة:{' '}
							</span>
							<Pen text={fmtDate(d.follow_up_date, { weekday: 'long', day: 'numeric', month: 'numeric' })} hand={hand} size={1.35} seed={9} />
						</p>
					) : null
				}
			/>
			<ClinicFooter clinic={d.clinic} />
		</PrintShell>
	)
}
