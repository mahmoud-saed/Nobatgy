import { Link } from 'react-router-dom'
import { unwrapMessage, useFrappeGetCall } from '@/lib/frappe'
import { localized, t } from '@/lib/i18n'

export type CompanyOption = {
	name: string
	company_name: string
	company_name_ar?: string
	coverage_type?: 'Percent' | 'Fixed Amount'
	coverage_percent?: number
	coverage_amount?: number
	requires_approval?: number
	color?: string
}

export function useInsuranceCompanies() {
	const { data, isLoading, mutate } = useFrappeGetCall<{ message: CompanyOption[] }>(
		'nobatgy.api.insurance.active_companies',
		undefined,
		'insurance-companies-active'
	)
	return { companies: unwrapMessage<CompanyOption[]>(data) || [], isLoading, mutate }
}

/** Pick only from the clinic's registered insurance companies. */
export function InsuranceCompanySelect({
	value,
	onChange,
	disabled,
	className = 'nb-select',
}: {
	value?: string | null
	onChange: (company: CompanyOption | null) => void
	disabled?: boolean
	className?: string
}) {
	const { companies, isLoading } = useInsuranceCompanies()
	if (!isLoading && !companies.length) {
		return (
			<p className="rounded-lg border border-dashed border-surface-line px-3 py-2 text-xs text-ink/60">
				{t('No insurance companies registered yet.')}{' '}
				<Link to="/insurance" className="font-semibold text-accent hover:underline">
					{t('Register one')}
				</Link>
			</p>
		)
	}
	return (
		<select
			className={className}
			value={value || ''}
			disabled={disabled || isLoading}
			onChange={(e) => onChange(companies.find((c) => c.name === e.target.value) || null)}
		>
			<option value="">{t('Select insurance company…')}</option>
			{companies.map((c) => (
				<option key={c.name} value={c.name}>
					{localized(c.company_name, c.company_name_ar)}
				</option>
			))}
		</select>
	)
}
