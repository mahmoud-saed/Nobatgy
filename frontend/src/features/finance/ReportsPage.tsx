import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconHandCoins, IconMoney, IconPrinter, IconReceipt, IconTag, IconTrendDown, IconUsers } from '@/components/ui/Icons'
import { BarList, Donut, Field, Kpi, Section, Segmented } from '@/components/ui/kit'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { addDaysISO, egp, fmtDate, fmtWeekday, num, todayISO } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { t, useI18n } from '@/lib/i18n'
import { clinicDisplayName, useSession } from '@/lib/session'

type Report = {
	range: { from: string; to: string }
	totals: { visits: number; gross: number; discounts: number; collected: number; outstanding: number; expenses: number; net: number }
	daily: { date: string; visits: number; gross: number; discounts: number; collected: number; outstanding: number; expenses: number; net: number }[]
	by_doctor: { doctor: string; doctor_name: string; visits: number; collected: number; discounts: number }[]
	by_payment_method: { method: string; amount: number }[]
	expenses: { name: string; expense_date: string; category: string; amount: number; description?: string }[]
	expense_by_category: { category: string; amount: number }[]
}

type Unpaid = {
	name: string
	appointment_date: string
	patient: string
	patient_name: string
	patient_mobile?: string
	doctor_name?: string
	amount_due: number
	amount_paid: number
	balance: number
	payment_status: string
}

type Preset = 'today' | 'week' | 'month' | 'custom'

function monthStart(iso: string): string {
	return `${iso.slice(0, 7)}-01`
}

export function ReportsPage() {
	const { session } = useSession()
	const { lang } = useI18n()
	const today = todayISO()
	const [preset, setPreset] = useState<Preset>('today')
	const [from, setFrom] = useState(today)
	const [to, setTo] = useState(today)
	const [doctor, setDoctor] = useState('')
	const [tab, setTab] = useState('summary')

	const range = useMemo(() => {
		if (preset === 'today') return { from: today, to: today }
		if (preset === 'week') return { from: addDaysISO(today, -6), to: today }
		if (preset === 'month') return { from: monthStart(today), to: today }
		return { from, to }
	}, [preset, from, to, today])

	const { data, error, isLoading } = useFrappeGetCall<{ message: Report }>(
		'nobatgy.api.reports.get_financial_report',
		{ from_date: range.from, to_date: range.to, doctor: doctor || undefined },
		`fin-${range.from}-${range.to}-${doctor}`
	)
	const { data: doctorsData } = useFrappeGetCall<{ message: { name: string; doctor_name: string }[] }>('nobatgy.api.saas.list_doctors', undefined, 'doctors-list')
	const { data: unpaidData } = useFrappeGetCall<{ message: Unpaid[] }>(
		'nobatgy.api.reports.get_unpaid_visits',
		undefined,
		tab === 'unpaid' ? 'unpaid-visits' : null
	)
	const r = unwrapMessage<Report>(data)
	const doctors = unwrapMessage<{ name: string; doctor_name: string }[]>(doctorsData) || []
	const unpaid = unwrapMessage<Unpaid[]>(unpaidData) || []

	return (
		<div className="space-y-5">
			<PageHeader
				eyebrow={clinicDisplayName(session?.clinic, lang)}
				title={t('Financial reports')}
				subtitle={t('Daily closing, collections, discounts, and expenses.')}
				actions={
					<>
						<button type="button" className="nb-btn-ghost no-print" onClick={() => window.print()}>
							<IconPrinter size={16} />
							{t('Print')}
						</button>
						<Link to="/expenses" className="nb-btn-primary no-print">
							<IconReceipt size={16} />
							{t('Expenses')}
						</Link>
					</>
				}
			/>

			<div className="nb-panel no-print flex flex-wrap items-end gap-3 px-4 py-3">
				<Segmented<Preset>
					value={preset}
					onChange={setPreset}
					options={[
						{ value: 'today', label: t('Today') },
						{ value: 'week', label: t('Last 7 days') },
						{ value: 'month', label: t('This month') },
						{ value: 'custom', label: t('Custom') },
					]}
				/>
				{preset === 'custom' ? (
					<>
						<Field label={t('From')}>
							<input type="date" className="nb-input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
						</Field>
						<Field label={t('To')}>
							<input type="date" className="nb-input" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
						</Field>
					</>
				) : null}
				<Field label={t('Doctor')} className="min-w-[12rem]">
					<select className="nb-select" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
						<option value="">{t('All doctors')}</option>
						{doctors.map((d) => (
							<option key={d.name} value={d.name}>
								{d.doctor_name}
							</option>
						))}
					</select>
				</Field>
				<p className="ms-auto text-xs text-ink/50">
					{fmtDate(range.from)} – {fmtDate(range.to)}
				</p>
			</div>

			<Tabs
				className="no-print"
				value={tab}
				onChange={setTab}
				items={[
					{ id: 'summary', label: t('Summary') },
					{ id: 'daily', label: t('Daily closing') },
					{ id: 'expenses', label: t('Expenses') },
					{ id: 'unpaid', label: t('Unpaid balances') },
				]}
			/>

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading && !r ? <LoadingBlock rows={3} /> : null}

			{r && tab === 'summary' ? (
				<div className="space-y-4">
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
						<Kpi label={t('Visits')} value={num(r.totals.visits)} icon={IconUsers} />
						<Kpi label={t('Gross fees')} value={egp(r.totals.gross)} icon={IconTag} tone="info" />
						<Kpi label={t('Discounts')} value={egp(r.totals.discounts)} icon={IconTrendDown} tone="accent" />
						<Kpi label={t('Collected')} value={egp(r.totals.collected)} icon={IconMoney} tone="success" />
						<Kpi label={t('Outstanding')} value={egp(r.totals.outstanding)} icon={IconHandCoins} tone="danger" />
						<Kpi label={t('Net (after expenses)')} value={egp(r.totals.net)} sub={t('Expenses {amount}', { amount: egp(r.totals.expenses) })} icon={IconReceipt} />
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						<Section title={t('Collections by doctor')}>
							<BarList
								rows={r.by_doctor.map((d) => ({ label: d.doctor_name || d.doctor, value: d.collected, sub: t('{n} visits', { n: d.visits }) }))}
								format={egp}
							/>
						</Section>
						<Section title={t('Collections by payment method')}>
							<Donut data={r.by_payment_method.map((p) => ({ label: t(p.method), value: p.amount }))} format={egp} />
						</Section>
					</div>
				</div>
			) : null}

			{r && tab === 'daily' ? (
				<Section padded={false}>
					{r.daily.length ? (
						<div className="overflow-x-auto">
							<table className="nb-table">
								<thead>
									<tr>
										<th>{t('Date')}</th>
										<th>{t('Visits')}</th>
										<th>{t('Gross fees')}</th>
										<th>{t('Discounts')}</th>
										<th>{t('Collected')}</th>
										<th>{t('Outstanding')}</th>
										<th>{t('Expenses')}</th>
										<th>{t('Net')}</th>
									</tr>
								</thead>
								<tbody>
									{r.daily.map((d) => (
										<tr key={d.date}>
											<td>
												<span className="font-semibold">{fmtDate(d.date)}</span>
												<span className="block text-xs text-ink/45">{fmtWeekday(d.date)}</span>
											</td>
											<td className="tabular">{num(d.visits)}</td>
											<td className="tabular">{egp(d.gross)}</td>
											<td className="tabular text-warning-text">{egp(d.discounts)}</td>
											<td className="tabular font-semibold text-success-text">{egp(d.collected)}</td>
											<td className="tabular text-danger-text">{egp(d.outstanding)}</td>
											<td className="tabular">{egp(d.expenses)}</td>
											<td className="tabular font-bold">{egp(d.net)}</td>
										</tr>
									))}
								</tbody>
								<tfoot>
									<tr className="bg-surface-muted/60 font-bold">
										<td className="px-3 py-2.5">{t('Total')}</td>
										<td className="tabular px-3">{num(r.totals.visits)}</td>
										<td className="tabular px-3">{egp(r.totals.gross)}</td>
										<td className="tabular px-3">{egp(r.totals.discounts)}</td>
										<td className="tabular px-3">{egp(r.totals.collected)}</td>
										<td className="tabular px-3">{egp(r.totals.outstanding)}</td>
										<td className="tabular px-3">{egp(r.totals.expenses)}</td>
										<td className="tabular px-3">{egp(r.totals.net)}</td>
									</tr>
								</tfoot>
							</table>
						</div>
					) : (
						<div className="p-4">
							<EmptyState title={t('No activity in this period')} />
						</div>
					)}
				</Section>
			) : null}

			{r && tab === 'expenses' ? (
				<div className="grid gap-4 lg:grid-cols-3">
					<Section title={t('By category')}>
						<Donut data={r.expense_by_category.map((c) => ({ label: t(c.category), value: c.amount }))} format={egp} />
					</Section>
					<Section className="lg:col-span-2" padded={false} title={t('Expense entries')} actions={<Link to="/expenses" className="nb-btn-ghost !py-1.5 text-xs">{t('Manage')}</Link>}>
						{r.expenses.length ? (
							<div className="overflow-x-auto">
								<table className="nb-table">
									<thead>
										<tr>
											<th>{t('Date')}</th>
											<th>{t('Category')}</th>
											<th>{t('Description')}</th>
											<th>{t('Amount')}</th>
										</tr>
									</thead>
									<tbody>
										{r.expenses.map((e) => (
											<tr key={e.name}>
												<td>{fmtDate(e.expense_date)}</td>
												<td>{t(e.category)}</td>
												<td className="text-ink/65">{e.description || '—'}</td>
												<td className="tabular font-semibold">{egp(e.amount)}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						) : (
							<div className="p-4">
								<EmptyState title={t('No expenses recorded')} />
							</div>
						)}
					</Section>
				</div>
			) : null}

			{tab === 'unpaid' ? (
				<Section padded={false} title={t('Visits with unpaid balance')} subtitle={t('Follow up on partial and unpaid visits.')}>
					{unpaid.length ? (
						<div className="overflow-x-auto">
							<table className="nb-table">
								<thead>
									<tr>
										<th>{t('Date')}</th>
										<th>{t('Patient')}</th>
										<th>{t('Doctor')}</th>
										<th>{t('Due')}</th>
										<th>{t('Paid')}</th>
										<th>{t('Balance')}</th>
										<th />
									</tr>
								</thead>
								<tbody>
									{unpaid.map((u) => (
										<tr key={u.name}>
											<td>{fmtDate(u.appointment_date)}</td>
											<td>
												<Link to={`/patients/${encodeURIComponent(u.patient)}`} className="font-semibold text-brand hover:underline">
													{u.patient_name}
												</Link>
												<span className="ltr-field block text-xs text-ink/45">{u.patient_mobile}</span>
											</td>
											<td>{u.doctor_name}</td>
											<td className="tabular">{egp(u.amount_due)}</td>
											<td className="tabular">{egp(u.amount_paid)}</td>
											<td className="tabular font-bold text-danger-text">{egp(u.balance)}</td>
											<td>
												<Link to={`/appointments/${encodeURIComponent(u.name)}`} className="nb-btn-ghost !py-1 text-xs">
													{t('Open')}
												</Link>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					) : (
						<div className="p-4">
							<EmptyState title={t('No unpaid balances 🎉')} />
						</div>
					)}
				</Section>
			) : null}
		</div>
	)
}
