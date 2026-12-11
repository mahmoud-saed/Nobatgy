import { useMemo, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { IconPlus, IconReceipt, IconTrash } from '@/components/ui/Icons'
import { Field, Kpi, Section, useToast } from '@/components/ui/kit'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from '@/components/ui/PageHeader'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/lib/constants'
import { egp, fmtDate, todayISO } from '@/lib/format'
import { errMessage, useFrappeCreateDoc, useFrappeDeleteDoc, useFrappeGetDocList } from '@/lib/frappe'
import { t } from '@/lib/i18n'
import { useSession } from '@/lib/session'

type Expense = {
	name: string
	expense_date: string
	category: string
	amount: number
	payment_method: string
	description?: string
	owner: string
}

export function ExpensesPage() {
	const { isClinicAdmin } = useSession()
	const toast = useToast()
	const [month, setMonth] = useState(todayISO().slice(0, 7))
	const [category, setCategory] = useState('')
	const [open, setOpen] = useState(false)
	const start = `${month}-01`
	const endDate = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)
	const end = `${month}-${String(endDate.getDate()).padStart(2, '0')}`

	const filters: [string, string, string | string[]][] = [['expense_date', 'between', [start, end]]]
	if (category) filters.push(['category', '=', category])

	const { data, error, isLoading, mutate } = useFrappeGetDocList<Expense>('Clinic Expense', {
		fields: ['name', 'expense_date', 'category', 'amount', 'payment_method', 'description', 'owner'],
		filters: filters as never,
		orderBy: { field: 'expense_date', order: 'desc' },
		limit: 500,
	})
	const { deleteDoc } = useFrappeDeleteDoc()
	const rows = data || []
	const total = useMemo(() => rows.reduce((s, r) => s + Number(r.amount || 0), 0), [rows])
	const byCategory = useMemo(() => {
		const m = new Map<string, number>()
		rows.forEach((r) => m.set(r.category, (m.get(r.category) || 0) + Number(r.amount || 0)))
		return [...m.entries()].sort((a, b) => b[1] - a[1])
	}, [rows])

	async function remove(name: string) {
		try {
			await deleteDoc('Clinic Expense', name)
			toast.push(t('Expense deleted'))
			void mutate()
		} catch (e) {
			toast.push(errMessage(e), 'error')
		}
	}

	return (
		<div className="space-y-5">
			<PageHeader
				title={t('Expenses')}
				subtitle={t('Track rent, salaries, supplies and every pound leaving the clinic.')}
				actions={
					<button type="button" className="nb-btn-accent" onClick={() => setOpen(true)}>
						<IconPlus size={16} />
						{t('Add expense')}
					</button>
				}
			/>

			<div className="grid gap-3 sm:grid-cols-3">
				<Kpi label={t('Total this month')} value={egp(total)} icon={IconReceipt} tone="danger" />
				<Kpi label={t('Entries')} value={rows.length} />
				<Kpi label={t('Top category')} value={byCategory[0] ? t(byCategory[0][0]) : '—'} sub={byCategory[0] ? egp(byCategory[0][1]) : undefined} />
			</div>

			<div className="nb-panel flex flex-wrap items-end gap-3 px-4 py-3">
				<Field label={t('Month')}>
					<input type="month" className="nb-input" value={month} onChange={(e) => setMonth(e.target.value)} />
				</Field>
				<Field label={t('Category')} className="min-w-[12rem]">
					<select className="nb-select" value={category} onChange={(e) => setCategory(e.target.value)}>
						<option value="">{t('All')}</option>
						{EXPENSE_CATEGORIES.map((c) => (
							<option key={c} value={c}>
								{t(c)}
							</option>
						))}
					</select>
				</Field>
			</div>

			{error ? <ErrorBlock message={errMessage(error)} /> : null}
			{isLoading ? <LoadingBlock /> : null}

			<Section padded={false}>
				{rows.length ? (
					<div className="overflow-x-auto">
						<table className="nb-table">
							<thead>
								<tr>
									<th>{t('Date')}</th>
									<th>{t('Category')}</th>
									<th>{t('Description')}</th>
									<th>{t('Method')}</th>
									<th>{t('Amount')}</th>
									{isClinicAdmin ? <th /> : null}
								</tr>
							</thead>
							<tbody>
								{rows.map((r) => (
									<tr key={r.name}>
										<td className="whitespace-nowrap">{fmtDate(r.expense_date)}</td>
										<td>
											<span className="nb-chip bg-surface-muted text-brand-deep">{t(r.category)}</span>
										</td>
										<td className="text-ink/70">{r.description || '—'}</td>
										<td>{t(r.payment_method || 'Cash')}</td>
										<td className="tabular font-semibold">{egp(r.amount)}</td>
										{isClinicAdmin ? (
											<td className="text-end">
												<button type="button" className="nb-btn-ghost !px-2 !py-1" aria-label={t('Delete')} onClick={() => void remove(r.name)}>
													<IconTrash size={15} />
												</button>
											</td>
										) : null}
									</tr>
								))}
							</tbody>
						</table>
					</div>
				) : !isLoading ? (
					<div className="p-4">
						<EmptyState title={t('No expenses this month')} body={t('Add your first expense to see your real net income.')} />
					</div>
				) : null}
			</Section>

			<ExpenseModal
				open={open}
				onClose={() => setOpen(false)}
				onSaved={() => {
					setOpen(false)
					toast.push(t('Expense saved'))
					void mutate()
				}}
			/>
		</div>
	)
}

function ExpenseModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
	const { createDoc, loading } = useFrappeCreateDoc()
	const [error, setError] = useState<string | null>(null)
	const [form, setForm] = useState({ expense_date: todayISO(), category: 'Medical Supplies', amount: '', payment_method: 'Cash', description: '' })

	async function submit(e: FormEvent) {
		e.preventDefault()
		setError(null)
		if (!Number(form.amount) || Number(form.amount) <= 0) {
			setError(t('Enter an amount greater than zero.'))
			return
		}
		try {
			await createDoc('Clinic Expense', { ...form, amount: Number(form.amount) })
			setForm((f) => ({ ...f, amount: '', description: '' }))
			onSaved()
		} catch (err) {
			setError(errMessage(err))
		}
	}

	return (
		<Modal
			open={open}
			onClose={onClose}
			title={t('Add expense')}
			footer={
				<div className="flex justify-end gap-2">
					<button type="button" className="nb-btn-ghost" onClick={onClose}>
						{t('Cancel')}
					</button>
					<button type="submit" form="expense-form" className="nb-btn-primary" disabled={loading}>
						{loading ? t('Saving…') : t('Save')}
					</button>
				</div>
			}
		>
			<form id="expense-form" className="space-y-4" onSubmit={submit}>
				{error ? <Alert tone="error">{error}</Alert> : null}
				<div className="grid gap-4 sm:grid-cols-2">
					<Field label={t('Date')} required>
						<input type="date" className="nb-input" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
					</Field>
					<Field label={t('Amount (EGP)')} required>
						<input type="number" min="0" step="0.01" className="nb-input" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
					</Field>
					<Field label={t('Category')} required>
						<select className="nb-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
							{EXPENSE_CATEGORIES.map((c) => (
								<option key={c} value={c}>
									{t(c)}
								</option>
							))}
						</select>
					</Field>
					<Field label={t('Payment method')}>
						<select className="nb-select" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
							{PAYMENT_METHODS.map((m) => (
								<option key={m} value={m}>
									{t(m)}
								</option>
							))}
						</select>
					</Field>
				</div>
				<Field label={t('Description')}>
					<textarea className="nb-input min-h-[80px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
				</Field>
			</form>
		</Modal>
	)
}
