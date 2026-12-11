import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import {
	IconCalendarCheck,
	IconClock,
	IconDoorOpen,
	IconHandCoins,
	IconHourglass,
	IconMoney,
	IconPlus,
	IconReceipt,
	IconSparkle,
	IconUserPlus,
	IconUsers,
	IconWarning,
} from '@/components/ui/Icons'
import { BarChart, BarList, Donut, Kpi, Section, Segmented } from '@/components/ui/kit'
import { ErrorBlock, LoadingBlock } from '@/components/ui/PageHeader'
import { addDaysISO, egp, fmtDateShort, fmtWeekday, num, todayISO } from '@/lib/format'
import { errMessage, unwrapMessage, useFrappeEventListener, useFrappeGetCall } from '@/lib/frappe'
import { localized, t, useI18n } from '@/lib/i18n'
import { clinicDisplayName, useSession } from '@/lib/session'

type Dashboard = {
	range: { from: string; to: string }
	today: {
		total: number
		booked: number
		waiting: number
		inside: number
		done: number
		no_show: number
		cancelled: number
		walk_ins: number
		collected: number | null
		outstanding: number | null
		avg_wait_minutes: number | null
	}
	totals: {
		visits: number
		completed: number
		unique_patients: number
		new_patients: number
		no_show_rate: number
		revenue: number | null
		expenses: number | null
		net: number | null
		avg_ticket: number
		avg_wait_minutes: number | null
		avg_visit_minutes: number | null
	}
	series: { date: string; visits: number; revenue: number; new_patients: number }[]
	by_doctor: { doctor: string; doctor_name: string; visits: number; revenue: number }[]
	by_service: { service: string; service_name: string; service_name_ar?: string; visits: number; revenue: number }[]
	by_payment_method: { method: string; amount: number }[]
	show_money: boolean
}

type Range = '7' | '30' | '90'

function greeting(): string {
	const h = new Date().getHours()
	if (h < 12) return t('Good morning')
	if (h < 18) return t('Good afternoon')
	return t('Good evening')
}

export function DashboardPage() {
	const { session, canAccess } = useSession()
	const { lang } = useI18n()
	const [params] = useSearchParams()
	const [range, setRange] = useState<Range>('30')
	const to = todayISO()
	const from = addDaysISO(to, -(Number(range) - 1))
	const { data, error, isLoading, mutate } = useFrappeGetCall<{ message: Dashboard }>(
		'nobatgy.api.reports.get_dashboard',
		{ from_date: from, to_date: to },
		`dashboard-${from}-${to}`,
		{ refreshInterval: 60_000 }
	)
	useFrappeEventListener('nobatgy_queue_update', () => void mutate())
	const d = unwrapMessage<Dashboard>(data)

	const chartData = useMemo(
		() => (d?.series || []).map((s) => ({ label: fmtDateShort(s.date).split(' ')[0], hint: `${fmtWeekday(s.date)} ${fmtDateShort(s.date)}`, value: s.visits })),
		[d]
	)
	const revenueData = useMemo(
		() => (d?.series || []).map((s) => ({ label: fmtDateShort(s.date).split(' ')[0], hint: `${fmtWeekday(s.date)} ${fmtDateShort(s.date)}`, value: s.revenue })),
		[d]
	)
	const firstName = (session?.full_name || '').split(' ')[0]
	const welcome = params.get('welcome') === '1'

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<p className="nb-label mb-1">{clinicDisplayName(session?.clinic, lang)}</p>
					<h1 className="text-3xl font-bold tracking-tight text-brand">
						{greeting()}
						{firstName ? `، ${firstName}`.replace('،', lang === 'ar' ? '،' : ',') : ''}
					</h1>
					<p className="mt-1 text-sm text-ink/60">
						{fmtWeekday(to)} · {fmtDateShort(to)}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{canAccess('reception') ? (
						<Link to="/reception" className="nb-btn-accent">
							<IconPlus size={16} />
							{t('New booking')}
						</Link>
					) : null}
					<Segmented<Range>
						value={range}
						onChange={setRange}
						options={[
							{ value: '7', label: t('7 days') },
							{ value: '30', label: t('30 days') },
							{ value: '90', label: t('90 days') },
						]}
					/>
				</div>
			</div>

			{welcome ? (
				<Alert tone="success">
					<span className="flex flex-wrap items-center gap-2">
						<IconSparkle size={16} />
						<strong>{t('Your clinic is ready!')}</strong>
						{t('Next steps: review your services & prices, add your team, then book the first patient.')}
						<Link to="/services" className="font-semibold underline">
							{t('Services & prices')}
						</Link>
						·
						<Link to="/staff" className="font-semibold underline">
							{t('Team')}
						</Link>
					</span>
				</Alert>
			) : null}

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading && !d ? <LoadingBlock rows={4} /> : null}

			{d ? (
				<>
					<section>
						<h2 className="mb-3 text-sm font-bold text-brand-deep">{t('Today at the clinic')}</h2>
						<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
							<Kpi label={t('Scheduled')} value={num(d.today.total)} icon={IconCalendarCheck} sub={t('{n} walk-ins', { n: d.today.walk_ins })} />
							<Kpi label={t('Waiting')} value={num(d.today.waiting)} icon={IconHourglass} tone="accent" />
							<Kpi label={t('Inside')} value={num(d.today.inside)} icon={IconDoorOpen} tone="info" />
							<Kpi label={t('Done')} value={num(d.today.done)} icon={IconUsers} tone="success" sub={d.today.no_show ? t('{n} no-show', { n: d.today.no_show }) : undefined} />
							{d.show_money ? (
								<>
									<Kpi label={t('Collected today')} value={egp(d.today.collected)} icon={IconMoney} tone="success" />
									<Kpi label={t('Outstanding today')} value={egp(d.today.outstanding)} icon={IconHandCoins} tone="danger" />
								</>
							) : (
								<Kpi
									label={t('Avg. wait')}
									value={d.today.avg_wait_minutes != null ? t('{n} min', { n: num(d.today.avg_wait_minutes) }) : '—'}
									icon={IconClock}
								/>
							)}
						</div>
					</section>

					<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
						<Kpi label={t('Visits')} value={num(d.totals.visits)} sub={t('{n} unique patients', { n: num(d.totals.unique_patients) })} icon={IconUsers} />
						<Kpi label={t('New patients')} value={num(d.totals.new_patients)} icon={IconUserPlus} tone="info" />
						{d.show_money ? (
							<Kpi
								label={t('Revenue')}
								value={egp(d.totals.revenue)}
								sub={d.totals.expenses ? t('Net {amount}', { amount: egp(d.totals.net) }) : undefined}
								icon={IconMoney}
								tone="success"
							/>
						) : (
							<Kpi label={t('Completed visits')} value={num(d.totals.completed)} icon={IconCalendarCheck} tone="success" />
						)}
						<Kpi label={t('No-show rate')} value={`${num(d.totals.no_show_rate, 1)}%`} icon={IconWarning} tone={d.totals.no_show_rate > 15 ? 'danger' : 'accent'} />
					</section>

					<div className="grid gap-4 xl:grid-cols-3">
						<Section className="xl:col-span-2" title={t('Visits per day')} subtitle={`${fmtDateShort(d.range.from)} – ${fmtDateShort(d.range.to)}`}>
							<BarChart data={chartData} labelEvery={Math.ceil(chartData.length / 10)} format={(v) => t('{n} visits', { n: num(v) })} />
						</Section>
						<Section title={t('Service mix')}>
							<Donut data={d.by_service.map((s) => ({ label: localized(s.service_name, s.service_name_ar), value: s.visits }))} />
						</Section>
					</div>

					{d.show_money ? (
						<div className="grid gap-4 xl:grid-cols-3">
							<Section className="xl:col-span-2" title={t('Collections per day')}>
								<BarChart data={revenueData} color="var(--success)" labelEvery={Math.ceil(revenueData.length / 10)} format={(v) => egp(v)} />
							</Section>
							<Section title={t('Payment methods')}>
								<Donut data={d.by_payment_method.map((p) => ({ label: t(p.method), value: p.amount }))} format={egp} />
							</Section>
						</div>
					) : null}

					<div className="grid gap-4 lg:grid-cols-2">
						<Section title={t('Doctors')} subtitle={t('Visits in the selected period')}>
							<BarList
								rows={d.by_doctor.map((r) => ({
									label: r.doctor_name || r.doctor,
									value: r.visits,
									sub: d.show_money ? egp(r.revenue) : undefined,
								}))}
								format={(v) => t('{n} visits', { n: num(v) })}
							/>
						</Section>
						<Section title={t('Clinic performance')}>
							<dl className="grid grid-cols-2 gap-4 text-sm">
								<div>
									<dt className="text-ink/55">{t('Avg. waiting time')}</dt>
									<dd className="tabular mt-1 text-xl font-bold text-brand">
										{d.totals.avg_wait_minutes != null ? t('{n} min', { n: num(d.totals.avg_wait_minutes) }) : '—'}
									</dd>
								</div>
								<div>
									<dt className="text-ink/55">{t('Avg. consultation time')}</dt>
									<dd className="tabular mt-1 text-xl font-bold text-brand">
										{d.totals.avg_visit_minutes != null ? t('{n} min', { n: num(d.totals.avg_visit_minutes) }) : '—'}
									</dd>
								</div>
								{d.show_money ? (
									<>
										<div>
											<dt className="text-ink/55">{t('Average ticket')}</dt>
											<dd className="tabular mt-1 text-xl font-bold text-brand">{egp(d.totals.avg_ticket)}</dd>
										</div>
										<div>
											<dt className="text-ink/55">{t('Expenses')}</dt>
											<dd className="tabular mt-1 text-xl font-bold text-brand">{egp(d.totals.expenses)}</dd>
										</div>
									</>
								) : null}
							</dl>
							{canAccess('reports') ? (
								<Link to="/reports" className="nb-btn-ghost mt-5 w-full">
									<IconReceipt size={16} />
									{t('Open financial reports')}
								</Link>
							) : null}
						</Section>
					</div>
				</>
			) : null}
		</div>
	)
}
