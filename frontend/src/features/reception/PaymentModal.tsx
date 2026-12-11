import { useEffect, useMemo, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Modal } from '@/components/ui/Modal'
import { errMessage, useFrappeGetDoc, useFrappePostCall } from '@/lib/frappe'
import { egp } from '@/lib/format'
import { splitInsuranceCoverage } from '@/lib/insurance'
import type { PaymentStatus, ReceptionRow } from '@/lib/types'

import { t } from '@/lib/i18n'
type PatientInsurance = {
	has_insurance?: number
	insurance_provider?: string
	insurance_coverage_type?: string
	insurance_coverage_percent?: number
	insurance_coverage_amount?: number
}

type Props = {
	open: boolean
	row: ReceptionRow | null
	onClose: () => void
	onSaved: () => void
}

export function PaymentModal({ open, row, onClose, onSaved }: Props) {
	const [status, setStatus] = useState<PaymentStatus>('Unpaid')
	const [method, setMethod] = useState('Cash')
	const [discountPercent, setDiscountPercent] = useState('0')
	const [discountAmount, setDiscountAmount] = useState('0')
	const [amountPaid, setAmountPaid] = useState('0')
	const [error, setError] = useState<string | null>(null)
	const [busy, setBusy] = useState(false)

	const { call: updatePayment } = useFrappePostCall('nobatgy.api.queue.update_appointment_payment')
	const { data: patientIns } = useFrappeGetDoc<PatientInsurance>(
		'Patient',
		row?.patient || undefined,
		row?.patient && open ? `payment-insurance-${row.patient}` : null
	)

	const price = Number(row?.consultation_price || 0)
	const insuranceSplit = useMemo(() => splitInsuranceCoverage(price, patientIns), [price, patientIns])
	const previewDue = useMemo(() => {
		const pct = Number(discountPercent) || 0
		const amt = Number(discountAmount) || 0
		const discount = pct > 0 ? (price * pct) / 100 : amt
		const afterDiscount = Math.max(0, price - Math.min(Math.max(discount, 0), price))
		// Patient share after insurance coverage of the visit total (discount applies to list price first)
		const insured = splitInsuranceCoverage(afterDiscount, patientIns)
		return insured.patientPays
	}, [price, discountPercent, discountAmount, patientIns])

	const remaining = Math.max(0, previewDue - (Number(amountPaid) || 0))

	useEffect(() => {
		if (!open || !row) return
		setError(null)
		setStatus((row.payment_status as PaymentStatus) || 'Unpaid')
		setMethod(row.payment_method || 'Cash')
		setDiscountPercent(String(row.discount_percent ?? 0))
		setDiscountAmount(String(row.discount_amount ?? 0))
		setAmountPaid(String(row.amount_paid ?? 0))
	}, [open, row])

	async function save(override?: { payment_status?: PaymentStatus; amount_paid?: number }) {
		if (!row) return
		setBusy(true)
		setError(null)
		try {
			await updatePayment({
				appointment: row.name,
				payment_status: override?.payment_status ?? status,
				payment_method: method,
				discount_percent: Number(discountPercent) || 0,
				discount_amount: Number(discountAmount) || 0,
				amount_paid: override?.amount_paid ?? (Number(amountPaid) || 0),
			})
			onSaved()
			onClose()
		} catch (e) {
			setError(errMessage(e))
		} finally {
			setBusy(false)
		}
	}

	async function markPaid() {
		await save({ payment_status: 'Paid', amount_paid: previewDue })
	}

	async function undoPayment() {
		await save({ payment_status: 'Unpaid', amount_paid: 0 })
	}

	if (!row) return null

	const alreadyPaid = status === 'Paid'

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={t("Payment")}
			footer={
				<div className="flex flex-wrap justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose} disabled={busy}>
						{t("Cancel")}
					</button>
					{alreadyPaid ? (
						<button type="button" className="nb-btn-ghost text-warning-text" disabled={busy} onClick={() => void undoPayment()}>
							{t("Undo payment")}
						</button>
					) : (
						<button type="button" className="nb-btn-primary" disabled={busy} onClick={() => void markPaid()}>
							{t("Mark paid")}
						</button>
					)}
					<button type="button" className="nb-btn-accent" disabled={busy} onClick={() => void save()}>
						{busy ? t("Saving…") : t("Save payment")}
					</button>
				</div>
			}
		>
			<div className="space-y-4">
				<div>
					<p className="font-semibold text-ink">{row.patient_name || row.patient}</p>
					<p className="text-sm text-ink/55">
						{t(row.consultation_type_name || row.consultation_type || 'Consultation')} {t("· price")} <span className="tabular">{egp(price)}</span>
					</p>
				</div>

				{error ? <Alert tone="error">{error}</Alert> : null}

				<div className="grid gap-3 sm:grid-cols-2">
					<label className="block text-sm">
						<span className="nb-label mb-1 block">{t("Status")}</span>
						<select className="nb-input" value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus)}>
							<option value="Unpaid">{t("Unpaid")}</option>
							<option value="Partial">{t("Partial")}</option>
							<option value="Paid">{t("Paid")}</option>
						</select>
					</label>
					<label className="block text-sm">
						<span className="nb-label mb-1 block">{t("Method")}</span>
						<select className="nb-input" value={method} onChange={(e) => setMethod(e.target.value)}>
							<option value="Cash">{t("Cash")}</option>
							<option value="Insurance">{t("Insurance")}</option>
							<option value="Mixed">{t("Mixed")}</option>
						</select>
					</label>
					<label className="block text-sm">
						<span className="nb-label mb-1 block">{t("Discount %")}</span>
						<input
							className="nb-input tabular"
							type="number"
							min={0}
							max={100}
							value={discountPercent}
							onChange={(e) => {
								setDiscountPercent(e.target.value)
								if (Number(e.target.value) > 0) setDiscountAmount('0')
							}}
						/>
					</label>
					<label className="block text-sm">
						<span className="nb-label mb-1 block">{t("Discount amount")}</span>
						<input
							className="nb-input tabular"
							type="number"
							min={0}
							value={discountAmount}
							onChange={(e) => {
								setDiscountAmount(e.target.value)
								if (Number(e.target.value) > 0) setDiscountPercent('0')
							}}
						/>
					</label>
					<label className="block text-sm sm:col-span-2">
						<span className="nb-label mb-1 block">{t("Amount paid")}</span>
						<input
							className="nb-input tabular"
							type="number"
							min={0}
							value={amountPaid}
							onChange={(e) => setAmountPaid(e.target.value)}
						/>
					</label>
				</div>

				{insuranceSplit.mode !== 'None' ? (
					<div className="rounded-lg border border-surface-line px-3 py-3 text-sm">
						<p className="mb-2 font-medium text-ink">
							{t(patientIns?.insurance_provider || 'Insurance')} · {insuranceSplit.label}
						</p>
						<div className="mb-2 h-2 overflow-hidden rounded-full bg-surface-muted">
							<div
								className="h-full rounded-full bg-success"
								style={{ width: `${Math.min(100, insuranceSplit.coveredPct)}%` }}
							/>
						</div>
						<div className="flex justify-between gap-2 text-ink/55">
							<span>{t("Insurer covers")}</span>
							<span className="tabular text-success">{egp(insuranceSplit.covered)}</span>
						</div>
						<div className="mt-1 flex justify-between gap-2 text-ink/55">
							<span>{t("Patient share (before discount)")}</span>
							<span className="tabular">{egp(insuranceSplit.patientPays)}</span>
						</div>
					</div>
				) : null}

				<div className="rounded-lg bg-surface-muted px-3 py-3 text-sm">
					<div className="flex justify-between gap-2">
						<span className="text-ink/55">{t("Amount due (patient)")}</span>
						<span className="tabular font-semibold">{egp(previewDue)}</span>
					</div>
					<div className="mt-1 flex justify-between gap-2">
						<span className="text-ink/55">{t("Remaining")}</span>
						<span className="tabular font-semibold">{egp(remaining)}</span>
					</div>
				</div>
			</div>
		</Modal>
	)
}
