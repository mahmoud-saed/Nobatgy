import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { IconCalendarCheck, IconHandCoins, IconPencil, IconPlus, IconShield, IconUsers } from '@/components/ui/Icons'
import { Kpi, Segmented, useToast } from '@/components/ui/kit'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { addDaysISO, egp, fmtDate, num, todayISO } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { localized, t } from '@/lib/i18n'
import { InsuranceCompanyForm, type InsuranceCompany } from './InsuranceCompanyForm'
import { InsuredPatientsPanel } from './InsuredPatientsPanel'

type CompanyRow = InsuranceCompany & { patients: number; visits: number; gross: number; covered: number; patient_paid: number }
type Overview = {
	range: { from: string; to: string }
	companies: CompanyRow[]
	totals: { companies: number; patients: number; visits: number; covered: number; patient_paid: number }
}

type Period = 'month' | '90' | 'year'

function periodRange(p: Period): { from: string; to: string } {
	const to = todayISO()
	if (p === 'month') return { from: `${to.slice(0, 7)}-01`, to }
	if (p === '90') return { from: addDaysISO(to, -89), to }
	return { from: `${to.slice(0, 4)}-01-01`, to }
}

export function InsurancePage() {
	const [params, setParams] = useSearchParams()
	const tab = params.get('patient') || params.get('tab') === 'patients' ? 'patients' : 'companies'
	return (
		<div className="space-y-5">
			<PageHeader eyebrow={t('Billing')} title={t('Insurance')} subtitle={t('Contracted insurance companies, insured patients, and what each company owes you.')} />
			<Tabs
				value={tab}
				onChange={(id) => setParams(id === 'patients' ? { tab: 'patients' } : {})}
				items={[
					{ id: 'companies', label: t('Insurance companies') },
					{ id: 'patients', label: t('Insured patients') },
				]}
			/>
			{tab === 'companies' ? <CompaniesPanel /> : <InsuredPatientsPanel />}
		</div>
	)
}

function CompaniesPanel() {
	const toast = useToast()
	const [period, setPeriod] = useState<Period>('month')
	const [editing, setEditing] = useState<InsuranceCompany | 'new' | null>(null)
	const range = periodRange(period)
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Overview }>(
		'nobatgy.api.insurance.list_companies',
		{ include_inactive: 1, from_date: range.from, to_date: range.to },
		`ins-companies-${range.from}`
	)
	const o = unwrapMessage<Overview>(data)

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Segmented<Period>
					value={period}
					onChange={setPeriod}
					options={[
						{ value: 'month', label: t('This month') },
						{ value: '90', label: t('Last 90 days') },
						{ value: 'year', label: t('This year') },
					]}
				/>
				<button type="button" className="nb-btn-accent" onClick={() => setEditing('new')}>
					<IconPlus size={16} />
					{t('Register company')}
				</button>
			</div>

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading && !o ? <LoadingBlock /> : null}

			{o ? (
				<>
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<Kpi label={t('Active companies')} value={num(o.totals.companies)} icon={IconShield} />
						<Kpi label={t('Insured patients')} value={num(o.totals.patients)} icon={IconUsers} tone="info" />
						<Kpi label={t('Insured visits')} value={num(o.totals.visits)} icon={IconCalendarCheck} />
						<Kpi label={t('Owed by insurers')} value={egp(o.totals.covered)} icon={IconHandCoins} tone="success" sub={`${fmtDate(o.range.from)} – ${fmtDate(o.range.to)}`} />
					</div>

					{!o.companies.length ? (
						<EmptyState title={t('No insurance companies yet')} body={t('Register the companies and contracts you work with. Reception will pick from this list only.')} />
					) : (
						<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
							{o.companies.map((c) => (
								<article key={c.name} className={`nb-panel relative overflow-hidden ${c.is_active ? '' : 'opacity-60'}`}>
									<div className="h-1.5" style={{ background: c.color || 'var(--brand-deep)' }} />
									<div className="space-y-4 px-5 py-4">
										<div className="flex items-start justify-between gap-3">
											<Link to={`/insurance/companies/${encodeURIComponent(c.name)}`} className="min-w-0">
												<p className="truncate text-lg font-bold text-brand hover:underline">{localized(c.company_name, c.company_name_ar)}</p>
												<p className="text-xs text-ink/55">
													{t(c.company_type || 'Insurance Company')}
													{' · '}
													{c.coverage_type === 'Fixed Amount' ? t('Covers {amount}', { amount: egp(c.coverage_amount) }) : t('Covers {n}%', { n: num(c.coverage_percent) })}
												</p>
											</Link>
											<button type="button" className="nb-btn-ghost !px-2 !py-1.5" aria-label={t('Edit')} onClick={() => setEditing(c)}>
												<IconPencil size={15} />
											</button>
										</div>
										<dl className="grid grid-cols-3 gap-2 text-center">
											<div className="rounded-lg bg-surface px-2 py-2">
												<dt className="text-[11px] text-ink/55">{t('Patients')}</dt>
												<dd className="tabular font-bold text-brand">{num(c.patients)}</dd>
											</div>
											<div className="rounded-lg bg-surface px-2 py-2">
												<dt className="text-[11px] text-ink/55">{t('Visits')}</dt>
												<dd className="tabular font-bold text-brand">{num(c.visits)}</dd>
											</div>
											<div className="rounded-lg bg-success-surface px-2 py-2">
												<dt className="text-[11px] text-success-text">{t('Owed')}</dt>
												<dd className="tabular font-bold text-success-text">{egp(c.covered)}</dd>
											</div>
										</dl>
										<div className="flex items-center justify-between border-t border-surface-line pt-3 text-xs text-ink/55">
											<span>{c.contract_end ? t('Contract until {date}', { date: fmtDate(c.contract_end) }) : t('No contract end date')}</span>
											<Link to={`/insurance/companies/${encodeURIComponent(c.name)}`} className="font-semibold text-accent hover:underline">
												{t('Details')}
											</Link>
										</div>
									</div>
								</article>
							))}
						</div>
					)}
				</>
			) : null}

			{editing ? (
				<InsuranceCompanyForm
					company={editing === 'new' ? null : editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null)
						toast.push(t('Insurance company saved'))
						void mutate()
					}}
				/>
			) : null}
		</div>
	)
}
