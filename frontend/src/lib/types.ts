export type QueueStatus = 'Booked' | 'Waiting' | 'Inside' | 'Done' | 'Cancelled' | 'No-show'
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Partial'

export type ReceptionRow = {
	name: string
	patient: string
	patient_name?: string
	patient_mobile?: string
	doctor?: string
	doctor_name?: string
	appointment_date?: string
	appointment_time?: string
	consultation_type?: string
	consultation_price?: number
	payment_method?: string
	payment_status?: PaymentStatus | string
	discount_amount?: number
	amount_due?: number
	queue_status: QueueStatus | string
	arrival_time?: string
	queue_number?: number
	is_walk_in?: number
	clinic?: string
}

export type DoctorBoard = {
	doctor?: string
	current?: ReceptionRow | null
	waiting: Array<{
		name: string
		patient: string
		patient_name?: string
		queue_number?: number
		appointment_time?: string
		doctor?: string
		clinic?: string
	}>
	recent_notes: Array<{
		name: string
		patient_name?: string
		note_status?: string
		consultation_date?: string
	}>
	doctor_can_call_next: boolean
	allow_multiple_inside: boolean
}

export type TimelineEntry = {
	doctype: string
	name: string
	date?: string
	status?: string
	title?: string
	summary?: string
	doctor?: string
}

export type PatientSearchHit = {
	name: string
	patient_name?: string
	mobile?: string
	national_id?: string
	clinic?: string
}

export type FamilyMember = {
	patient: string
	patient_name?: string
	relationship?: string
	mobile?: string
}

export type MedicineHit = {
	name: string
	brand_name?: string
	brand_name_ar?: string
	medicine_name?: string
	generic_name?: string
	category?: string
	is_favorite?: number | boolean
}
