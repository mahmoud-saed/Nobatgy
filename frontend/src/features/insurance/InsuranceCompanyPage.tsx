import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { IconArrowLeft, IconCalendarCheck, IconHandCoins, IconMail, IconMoney, IconPencil, IconPhone, IconPrinter, IconSearch, IconUsers } from '@/components/ui/Icons'
import { BarChart, Kpi, Section, useToast } from '@/components/ui/kit'
import { EmptyState, ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { egp, fmtDate, num } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { intlLocale, localized, t } from '@/lib/i18n'
import { InsuranceCompanyForm, type InsuranceCompany } from './InsuranceCompanyForm'

type Report = {
	company: InsuranceCompany
	range: { from: string; to: string }
	totals: { visits: number; patients: number; gross: number; covered: number; patient_paid: number; this_month_covered: number; avg_covered_per_visit: number }
	monthly: { month: string; visits: number; gross: number; covered: number; patient_paid: number }[]
	patients: { patient: string; patient_name: string; visits: number; covered: number; last_visit?: string | null; mobile?: string; policy?: string; member_id?: string }[]
	visits: {
		name: string
		appointment_date: string
		patient: string
		patient_name: string
		doctor_name?: string
		consultation_type_name?: string
		consultation_price: number
		discount_amount: number
		insurance_covered: number
		amount_due: number
		amount_paid: number
		payment_status: string
		queue_status: string
		approval_number?: string
	}[]
}

function monthLabel(ym: string): string {
	const d = new Date(`${ym}-01T00:00:00`)
	return d.toLocaleDateString(intlLocale(), { month: 'short', year: '2-digit' })
}

export function InsuranceCompanyPage() {
	const { companyId = '' } = useParams()
	const toast = useToast()
	const [tab, setTab] = useState('visits')
	const [q, setQ] = useState('')
	const [editing, setEditing] = useState(false)
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Report }>(
		'nobatgy.api.insurance.get_company_report',
		{ company: companyId },
		`ins-company-${companyId}`
	)
	const r = unwrapMessage<Report>(data)

	const visits = useMemo(() => {
		const needle = q.trim().toLowerCase()
		const rows = r?.visits || []
		return needle ? rows.filter((v) => [v.patient_name, v.patient, v.doctor_name, v.approval_number, v.consultation_type_name].join(' ').toLowerCase().includes(needle)) : rows
	}, [r, q])
	const patients = useMemo(() => {
		const needle = q.trim().toLowerCase()
		const rows = r?.patients || []
		return needle ? rows.filter((p) => [p.patient_name, p.patient, p.mobile, p.policy, p.member_id].join(' ').toLowerCase().includes(needle)) : rows
	}, [r, q])

	if (isLoading && !r) return <LoadingBlock rows={4} />
	if (error) return <ErrorBlock message={errMessage(error)} />
	if (!r) return null
	const c = r.company

	return (
		<div className="space-y-5">
			<Link to="/insurance" className="no-print inline-flex items-center gap-1.5 text-sm font-semibold text-brand-deep hover:underline">
				<IconArrowLeft size={15} />
				{t('Insurance companies')}
			</Link>

			<header className="nb-panel overflow-hidden">
				<div className="h-2" style={{ background: c.color || 'var(--brand-deep)' }} />
				<div className="flex flex-wrap items-start justify-between gap-4 px-6 py-5">
					<div className="min-w-0">
						<p className="nb-label">{t(c.company_type || 'Insurance Company')}</p>
						<h1 className="mt-1 text-3xl font-bold tracking-tight text-brand">{localized(c.company_name, c.company_name_ar)}</h1>
						<div className="mt-3 flex flex-wrap gap-2 text-xs">
							<span className="nb-chip bg-success-surface text-success-text">
								{c.coverage_type === 'Fixed Amount' ? t('Covers {amount}', { amount: egp(c.coverage_amount) }) : t('Covers {n}%', { n: num(c.coverage_percent) })}
							</span>
							{c.max_visit_amount ? <span className="nb-chip bg-surface-muted text-brand-deep">{t('Max {amount} / visit', { amount: egp(c.max_visit_amount) })}</span> : null}
							{c.requires_approval ? <span className="nb-chip bg-warning-surface text-warning-text">{t('Requires pre-approval')}</span> : null}
							{c.claim_cycle_days ? <span className="nb-chip bg-surface-muted text-brand-deep">{t('Settles in {n} days', { n: c.claim_cycle_days })}</span> : null}
							{!c.is_active ? <span className="nb-chip bg-danger-surface text-danger-text">{t('Inactive')}</span> : null}
						</div>
					</div>
					<div className="flex flex-col items-end gap-2 text-sm">
						<div className="no-print flex gap-2">
							<button type="button" className="nb-btn-ghost" onClick={() => window.print()}>
								<IconPrinter size={16} />
								{t('Print statement')}
							</button>
							<button type="button" className="nb-btn-primary" onClick={() => setEditing(true)}>
								<IconPencil size={16} />
								{t('Edit')}
							</button>
						</div>
						{c.contact_person ? <span className="text-ink/70">{c.contact_person}</span> : null}
						{c.phone ? (
							<span className="ltr-field inline-flex items-center gap-1.5 text-ink/70">
								<IconPhone size={14} />
								{c.phone}
							</span>
						) : null}
						{c.email ? (
							<span className="inline-flex items-center gap-1.5 text-ink/70">
								<IconMail size={14} />
								{c.email}
							</span>
						) : null}
						{c.contract_start || c.contract_end ? (
							<span className="text-xs text-ink/50">
								{t('Contract')}: {fmtDate(c.contract_start)} – {fmtDate(c.contract_end)}
							</span>
						) : null}
					</div>
				</div>
			</header>

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
				<Kpi label={t('Patients')} value={num(r.totals.patients)} icon={IconUsers} />
				<Kpi label={t('Visits')} value={num(r.totals.visits)} icon={IconCalendarCheck} tone="info" />
				<Kpi label={t('Owed by company')} value={egp(r.totals.covered)} icon={IconHandCoins} tone="success" sub={t('This month {amount}', { amount: egp(r.totals.this_month_covered) })} />
				<Kpi label={t('Paid by patients')} value={egp(r.totals.patient_paid)} icon={IconMoney} />
				<Kpi label={t('Avg. per visit')} value={egp(r.totals.avg_covered_per_visit)} />
			</div>

			<Section title={t('Amount owed per month')} subtitle={`${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}`}>
				<BarChart data={r.monthly.map((m) => ({ label: monthLabel(m.month), value: m.covered, hint: `${monthLabel(m.month)} · ${t('{n} visits', { n: m.visits })}` }))} color="var(--success)" format={egp} height={160} />
			</Section>

			<div className="no-print flex flex-wrap items-center justify-between gap-3">
				<Tabs
					value={tab}
					onChange={setTab}
					items={[
						{ id: 'visits', label: t('Visits ({n})', { n: r.visits.length }) },
						{ id: 'patients', label: t('Patients ({n})', { n: r.patients.length }) },
						{ id: 'monthly', label: t('Monthly summary') },
					]}
				/>
				<div className="relative w-full max-w-xs">
					<IconSearch size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink/40" />
					<input className="nb-input ps-9" placeholder={t('Search patient, doctor, approval no.')} value={q} onChange={(e) => setQ(e.target.value)} />
				</div>
			</div>

			{tab === 'visits' ? (
				<Section padded={false}>
					{visits.length ? (
						<div className="overflow-x-auto">
							<table className="nb-table">
								<thead>
									<tr>
										<th>{t('Date')}</th>
										<th>{t('Patient')}</th>
										<th>{t('Service')}</th>
										<th>{t('Doctor')}</th>
										<th>{t('Approval no.')}</th>
										<th>{t('Visit total')}</th>
										<th>{t('Company owes')}</th>
										<th>{t('Patient paid')}</th>
									</tr>
								</thead>
								<tbody>
									{visits.map((v) => (
										<tr key={v.name}>
											<td className="whitespace-nowrap">
												<Link to={`/appointments/${encodeURIComponent(v.name)}`} className="font-semibold text-brand hover:underline">
													{fmtDate(v.appointment_date)}
												</Link>
											</td>
											<td>
												<Link to={`/patients/${encodeURIComponent(v.patient)}`} className="hover:underline">
													{v.patient_name}
												</Link>
											</td>
											<td>{v.consultation_type_name ? t(v.consultation_type_name) : '—'}</td>
											<td className="text-ink/70">{v.doctor_name}</td>
											<td className="ltr-field text-ink/70">{v.approval_number || '—'}</td>
											<td className="tabular">{egp(v.consultation_price - (v.discount_amount || 0))}</td>
											<td className="tabular font-semibold text-success-text">{egp(v.insurance_covered)}</td>
											<td className="tabular">
												{egp(v.amount_paid)}
												{v.amount_paid < v.amount_due ? <span className="ms-1 text-[11px] text-danger-text">({t('due {amount}', { amount: egp(v.amount_due - v.amount_paid) })})</span> : null}
											</td>
										</tr>
									))}
								</tbody>
								<tfoot>
									<tr className="bg-surface-muted/60 font-bold">
										<td className="px-3 py-2.5" colSpan={5}>
											{t('Total')}
										</td>
										<td className="tabular px-3">{egp(visits.reduce((s, v) => s + v.consultation_price - (v.discount_amount || 0), 0))}</td>
										<td className="tabular px-3 text-success-text">{egp(visits.reduce((s, v) => s + (v.insurance_covered || 0), 0))}</td>
										<td className="tabular px-3">{egp(visits.reduce((s, v) => s + (v.amount_paid || 0), 0))}</td>
									</tr>
								</tfoot>
							</table>
						</div>
					) : (
						<div className="p-4">
							<EmptyState title={t('No insured visits in this period')} />
						</div>
					)}
				</Section>
			) : null}

			{tab === 'patients' ? (
				<Section padded={false}>
					{patients.length ? (
						<div className="overflow-x-auto">
							<table className="nb-table">
								<thead>
									<tr>
										<th>{t('Patient')}</th>
										<th>{t('Mobile')}</th>
										<th>{t('Policy number')}</th>
										<th>{t('Member ID')}</th>
										<th>{t('Visits')}</th>
										<th>{t('Company owes')}</th>
										<th>{t('Last visit')}</th>
									</tr>
								</thead>
								<tbody>
									{patients.map((p) => (
										<tr key={p.patient}>
											<td>
												<Link to={`/patients/${encodeURIComponent(p.patient)}`} className="font-semibold text-brand hover:underline">
													{p.patient_name}
												</Link>
											</td>
											<td className="ltr-field text-ink/70">{p.mobile || '—'}</td>
											<td className="ltr-field">{p.policy || '—'}</td>
											<td className="ltr-field">{p.member_id || '—'}</td>
											<td className="tabular">{num(p.visits)}</td>
											<td className="tabular font-semibold text-success-text">{egp(p.covered)}</td>
											<td>{p.last_visit ? fmtDate(p.last_visit) : '—'}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					) : (
						<div className="p-4">
							<EmptyState title={t('No patients with this company yet')} />
						</div>
					)}
				</Section>
			) : null}

			{tab === 'monthly' ? (
				<Section padded={false}>
					<div className="overflow-x-auto">
						<table className="nb-table">
							<thead>
								<tr>
									<th>{t('Month')}</th>
									<th>{t('Visits')}</th>
									<th>{t('Visit total')}</th>
									<th>{t('Company owes')}</th>
									<th>{t('Patient paid')}</th>
								</tr>
							</thead>
							<tbody>
								{[...r.monthly].reverse().map((m) => (
									<tr key={m.month}>
										<td className="font-semibold">{monthLabel(m.month)}</td>
										<td className="tabular">{num(m.visits)}</td>
										<td className="tabular">{egp(m.gross)}</td>
										<td className="tabular font-semibold text-success-text">{egp(m.covered)}</td>
										<td className="tabular">{egp(m.patient_paid)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</Section>
			) : null}

			{editing ? (
				<InsuranceCompanyForm
					company={c}
					onClose={() => setEditing(false)}
					onSaved={() => {
						setEditing(false)
						toast.push(t('Insurance company saved'))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}
