export const ROUTES = ['Oral', 'Topical', 'Inhalation', 'Injection (IM)', 'Injection (IV)', 'Injection (SC)', 'Eye drops', 'Ear drops', 'Nasal', 'Rectal', 'Vaginal', 'Other'] as const

export const DOSAGE_FORMS = ['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Drops', 'Injection', 'Cream', 'Ointment', 'Gel', 'Spray', 'Inhaler', 'Suppository', 'Sachet', 'Lotion', 'Other'] as const

/** Quick-pick chips — Egyptian prescriptions are usually written this way. */
export const DOSE_CHIPS = ['1 tab', '2 tabs', '½ tab', '5 ml', '10 ml', '1 cap', '1 drop', '2 drops', '1 puff', '1 sachet']
export const FREQUENCY_CHIPS = ['Once daily', 'Twice daily', '3 times daily', 'Every 8 hours', 'Every 12 hours', 'At bedtime', 'When needed']
export const DURATION_CHIPS = ['3 days', '5 days', '7 days', '10 days', '14 days', '1 month', 'Continuous']
export const TIMING_CHIPS = ['Before meals', 'After meals', 'With meals', 'Empty stomach', 'Morning', 'Evening']
