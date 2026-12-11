export type CoverageType = 'Percent' | 'Fixed Amount' | string

export type InsuranceCoverageInput = {
	has_insurance?: number | boolean | null
	insurance_coverage_type?: CoverageType | null
	insurance_coverage_percent?: number | string | null
	insurance_coverage_amount?: number | string | null
}

export type InsuranceSplit = {
	total: number
	covered: number
	patientPays: number
	coveredPct: number
	mode: 'Percent' | 'Fixed Amount' | 'None'
	label: string
}

function num(v: number | string | null | undefined): number {
	const n = typeof v === 'string' ? Number(v) : Number(v ?? 0)
	return Number.isFinite(n) ? n : 0
}

/** Split a visit total into insurer vs patient share. */
export function splitInsuranceCoverage(total: number, policy?: InsuranceCoverageInput | null): InsuranceSplit {
	const price = Math.max(0, num(total))
	if (!policy?.has_insurance) {
		return {
			total: price,
			covered: 0,
			patientPays: price,
			coveredPct: 0,
			mode: 'None',
			label: 'No insurance',
		}
	}

	const mode = policy.insurance_coverage_type === 'Fixed Amount' ? 'Fixed Amount' : 'Percent'
	let covered = 0
	if (mode === 'Percent') {
		const pct = Math.min(100, Math.max(0, num(policy.insurance_coverage_percent)))
		covered = (price * pct) / 100
	} else {
		covered = Math.max(0, num(policy.insurance_coverage_amount))
	}
	covered = Math.min(covered, price)
	const patientPays = Math.max(0, price - covered)
	const coveredPct = price > 0 ? (covered / price) * 100 : 0
	const label =
		mode === 'Percent'
			? `${Math.round(coveredPct)}% covered by insurer`
			: `${covered.toLocaleString(undefined, { maximumFractionDigits: 2 })} EGP covered by insurer`

	return { total: price, covered, patientPays, coveredPct, mode, label }
}

export function coverageBadgeText(policy?: InsuranceCoverageInput | null): string | null {
	if (!policy?.has_insurance) return null
	if (policy.insurance_coverage_type === 'Fixed Amount') {
		const amt = num(policy.insurance_coverage_amount)
		return amt > 0 ? `Insured · ${amt} EGP` : 'Insured'
	}
	const pct = num(policy.insurance_coverage_percent)
	return pct > 0 ? `Insured · ${pct}%` : 'Insured'
}
