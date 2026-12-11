export type QueueStatus = 'Booked' | 'Waiting' | 'Inside' | 'Done' | 'Cancelled' | 'No-show'
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Partial'

export type ReceptionRow = {
	name: string
	chief_complaint?: string | null
	intake_on?: string | null
	bp_systolic?: number | null
	bp_diastolic?: number | null
	pulse?: number | null
	temperature?: number | null
	weight?: number | null
	patient: string
	patient_name?: string
	patient_mobile?: string
	doctor?: string
	doctor_name?: string
	appointment_date?: string
	appointment_time?: string
	consultation_type?: string
	consultation_type_name?: string
	consultation_price?: number
	payment_method?: string
	payment_status?: PaymentStatus | string
	discount_percent?: number
	discount_amount?: number
	amount_due?: number
	amount_paid?: number
	paid_on?: string
	notes?: string
	patient_confirmation?: string
	reminder_sent_on?: string
	last_wa_status?: string | null
	last_wa_event?: string | null
	queue_status: QueueStatus | string
	arrival_time?: string
	queue_number?: number
	is_walk_in?: number
	clinic?: string
}

export type BoardStatusFilter = 'Booked' | 'Waiting' | 'Inside' | 'Done' | 'closed' | null

export type DoctorQueueRow = {
	chief_complaint?: string | null
	name: string
	patient: string
	patient_name?: string
	patient_mobile?: string
	patient_dob?: string | null
	patient_sex?: string | null
	queue_number?: number
	appointment_time?: string
	consultation_type?: string
	consultation_type_name?: string
	consultation_price?: number
	payment_status?: string
	amount_due?: number
	doctor?: string
	clinic?: string
	completed_time?: string
}

export type DoctorBoardSummary = {
	scheduled: number
	waiting: number
	inside: number
	done: number
	remaining: number
}

export type DoctorBoard = {
	doctor?: string | null
	current?: DoctorQueueRow | null
	waiting: DoctorQueueRow[]
	/** Today's Done visits (newest first). */
	completed: DoctorQueueRow[]
	/** Daily glance counts from A5. */
	summary: DoctorBoardSummary
	recent_notes: Array<{
		name: string
		patient_name?: string
		note_status?: string
		consultation_date?: string
	}>
	doctor_can_call_next: boolean
	allow_multiple_inside: boolean
}

export type VisitCompletionStatus = {
	appointment: string
	queue_status?: string
	draft_notes: string[]
	draft_prescriptions: string[]
	has_drafts: boolean
}

export type TimelineKind = 'visit' | 'note' | 'prescription' | 'investigation'

export type TimelineEntry = {
	kind?: TimelineKind
	doctype: string
	name: string
	appointment?: string | null
	date?: string
	time?: string | null
	status?: string
	title?: string
	summary?: string
	doctor?: string
	doctor_name?: string
	file_url?: string | null
	details?: {
		price?: number
		amount_due?: number
		amount_paid?: number
		insurance_covered?: number
		payment_status?: string
		payment_method?: string
		insurance?: string | null
		walk_in?: number
		chief_complaint?: string | null
		examination?: string | null
		diagnosis?: string | null
		treatment_plan?: string | null
		follow_up_date?: string | null
		items?: { medicine_name?: string; dose?: string; frequency?: string; duration?: string; route?: string; timing?: string }[]
		category?: string
		source?: string
	}
}

export type PatientInvestigationRow = {
	name: string
	title?: string
	category?: string
	source?: string
	uploaded_on?: string
	attach?: string | null
	file_url?: string | null
	notes?: string | null
}

export type ConsultationContext = {
	intake?: import('@/features/clinical/intake').Intake | null
	appointment: {
		name: string
		patient?: string
		patient_name?: string
		patient_mobile?: string
		doctor?: string
		clinic?: string
		appointment_date?: string
		appointment_time?: string
		consultation_type?: string
		consultation_type_name?: string
		consultation_price?: number
		queue_status?: string
		queue_number?: number
		payment_status?: string
		is_walk_in?: number
		notes?: string
	}
	patient: {
		name: string
		first_name?: string | null
		middle_name?: string | null
		last_name?: string | null
		patient_name?: string
		mobile?: string
		email?: string | null
		dob?: string | null
		sex?: string | null
		blood_group?: string | null
		marital_status?: string | null
		governorate?: string | null
		preferred_language?: string | null
		clinic?: string | null
		status?: string | null
		whatsapp_consent?: number | boolean | null
		has_insurance?: number | boolean | null
		insurance_provider?: string | null
		insurance_policy_number?: string | null
		insurance_member_id?: string | null
		insurance_notes?: string | null
		medical_history_summary?: string | null
		family_account?: string | null
		phones?: Array<{ phone?: string; phone_type?: string; is_primary?: number }>
	} | null
	clinical_note: { name: string; note_status?: string } | null
	prescriptions: Array<{ name: string; prescription_status?: string; creation?: string }>
	investigation_count: number
	family: Array<{
		patient?: string
		patient_name?: string
		relationship?: string
		family?: string
		family_title?: string
	}>
}

export type PatientSearchHit = {
	name: string
	patient_name?: string
	mobile?: string
	mobile_normalized?: string
	dob?: string
	sex?: string
	clinic?: string
}

export type FamilyMember = {
	patient: string
	patient_name?: string
	relationship?: string
	mobile?: string
	sex?: string
	dob?: string
	is_self?: boolean
	family?: string
	family_title?: string
}

export type PatientReceptionContact = {
	name: string
	patient_name?: string
	mobile?: string
	email?: string
	sex?: string
	dob?: string
	status?: string
	clinic?: string
	whatsapp_consent?: number | boolean
	family_account?: string
	has_insurance?: number | boolean
	insurance_provider?: string
	insurance_coverage_type?: string
	insurance_coverage_percent?: number
	insurance_coverage_amount?: number
}

export type PatientReceptionAppointment = {
	name: string
	appointment_date?: string
	appointment_time?: string
	doctor?: string
	consultation_type?: string
	consultation_type_name?: string
	queue_status?: string
	payment_status?: string
	amount_due?: number
	amount_paid?: number
	is_walk_in?: number
}

export type PatientReceptionSummary = {
	contact: PatientReceptionContact
	family: FamilyMember[]
	recent_appointments: PatientReceptionAppointment[]
	upcoming_appointments: PatientReceptionAppointment[]
	outstanding_payments: number
}

export type MedicineDosage = {
	route?: string | null
	dose?: string | null
	frequency?: string | null
	duration?: string | null
	timing?: string | null
	instructions?: string | null
}

export type MedicineHit = {
	name: string
	brand_name?: string
	brand_name_ar?: string
	medicine_name?: string
	generic_name?: string
	strength?: string
	dosage_form?: string
	category?: string
	is_favorite?: number | boolean
	is_private?: boolean
	default_route?: string | null
	default_dose?: string | null
	default_frequency?: string | null
	default_duration?: string | null
	default_timing?: string | null
	default_instructions?: string | null
	last_used?: MedicineDosage | null
}

/** Whether reception should offer WhatsApp booking resend for this row. */
export function canResendBookingWhatsApp(row: ReceptionRow): boolean {
	if (['Cancelled', 'No-show'].includes(String(row.queue_status))) return false
	if (row.patient_confirmation === 'Cancelled by Patient') return false
	if (row.last_wa_status === 'Failed' || row.last_wa_status === 'Skipped') return true
	if (!row.patient_confirmation || row.patient_confirmation === 'Pending') return true
	return false
}
