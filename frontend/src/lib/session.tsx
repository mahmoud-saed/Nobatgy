import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'

export type ClinicRole = 'Owner' | 'Admin' | 'Doctor' | 'Receptionist' | 'Nurse' | 'Accountant'

export type ActiveClinic = {
	name: string
	clinic_name: string
	clinic_name_ar?: string | null
	specialty?: string | null
	logo?: string | null
	brand_color?: string | null
	currency?: string | null
	default_language?: 'Arabic' | 'English' | null
	plan?: string | null
	subscription_status?: string | null
	trial_ends_on?: string | null
	phone?: string | null
	address?: string | null
	reception_queue_alert_sound?: number
	require_payment_before_inside?: number
	doctor_can_call_next?: number
	working_days?: string | null
	opening_time?: string | null
	closing_time?: string | null
	slot_minutes?: number | null
}

export type Membership = {
	clinic: string
	clinic_name: string
	clinic_name_ar?: string | null
	logo?: string | null
	role: ClinicRole
	specialty?: string | null
}

export type SessionContext = {
	user?: string
	full_name?: string | null
	user_image?: string | null
	language?: string | null
	clinic?: ActiveClinic | null
	clinic_role?: ClinicRole | null
	memberships?: Membership[]
	needs_onboarding?: boolean
	is_platform_admin?: boolean
	roles?: string[]
	persona?: 'admin' | 'reception' | 'doctor' | 'patient' | 'staff' | string
	home?: string
	is_admin?: boolean
	is_reception?: boolean
	is_doctor?: boolean
	is_patient?: boolean
	doctor?: string | null
	patient?: {
		name: string
		patient_name?: string
		mobile?: string
		clinic?: string
		email?: string
	} | null
}

export type NavArea =
	| 'home'
	| 'dashboard'
	| 'reception'
	| 'doctor'
	| 'patients'
	| 'insurance'
	| 'appointments'
	| 'messaging'
	| 'reports'
	| 'expenses'
	| 'staff'
	| 'doctors'
	| 'services'
	| 'settings'
	| 'medicines'
	| 'my'

type Ctx = {
	session: SessionContext | null
	isLoading: boolean
	error: string | null
	mutate: () => void
	canAccess: (area: NavArea) => boolean
	isClinicAdmin: boolean
}

const SessionCtx = createContext<Ctx | null>(null)

/** Which areas each clinic role can open (admins/owners: everything). */
const ROLE_AREAS: Record<ClinicRole, NavArea[]> = {
	Owner: ['dashboard', 'reception', 'doctor', 'patients', 'insurance', 'appointments', 'messaging', 'reports', 'expenses', 'staff', 'doctors', 'services', 'settings', 'medicines'],
	Admin: ['dashboard', 'reception', 'doctor', 'patients', 'insurance', 'appointments', 'messaging', 'reports', 'expenses', 'staff', 'doctors', 'services', 'settings', 'medicines'],
	Doctor: ['dashboard', 'doctor', 'patients', 'appointments', 'medicines', 'insurance'],
	Receptionist: ['dashboard', 'reception', 'patients', 'insurance', 'appointments', 'messaging', 'expenses'],
	Nurse: ['dashboard', 'reception', 'patients', 'appointments'],
	Accountant: ['dashboard', 'reports', 'expenses', 'appointments', 'insurance'],
}

function homeFor(role: ClinicRole | null | undefined, isDoctor: boolean, isPatient: boolean): string {
	if (isPatient) return '/my'
	switch (role) {
		case 'Owner':
		case 'Admin':
			return '/dashboard'
		case 'Doctor':
			return '/doctor'
		case 'Receptionist':
		case 'Nurse':
			return '/reception'
		case 'Accountant':
			return '/reports'
		default:
			return isDoctor ? '/doctor' : '/dashboard'
	}
}

function normalizeSession(raw: unknown): SessionContext | null {
	const session = unwrapMessage<SessionContext>(raw)
	if (!session || typeof session !== 'object') return null
	const roles = session.roles || []
	const is_admin = !!(session.is_admin || roles.includes('System Manager') || roles.includes('Nobatgy Clinic Admin'))
	const is_reception = !!(session.is_reception || is_admin || roles.includes('Nobatgy Receptionist'))
	const is_doctor = !!(session.is_doctor || roles.includes('Nobatgy Doctor') || !!session.doctor)
	const is_patient = !!(session.is_patient || (roles.includes('Nobatgy Patient') && !is_reception && !is_doctor))
	return {
		...session,
		roles,
		is_admin,
		is_reception,
		is_doctor,
		is_patient,
		home: homeFor(session.clinic_role, is_doctor, is_patient),
	}
}

export function SessionProvider({ children }: { children: ReactNode }) {
	const { data, isLoading, error, mutate } = useFrappeGetCall<SessionContext | { message: SessionContext }>(
		'nobatgy.api.portal.get_session_context',
		undefined,
		'nobatgy-session',
		{ revalidateOnFocus: true }
	)

	const value = useMemo<Ctx>(() => {
		const session = normalizeSession(data)
		const role = session?.clinic_role || null
		const isClinicAdmin = role === 'Owner' || role === 'Admin' || (!!session?.is_platform_admin && !role)
		return {
			session,
			isLoading,
			error: error ? errMessage(error) : null,
			mutate: () => {
				void mutate()
			},
			isClinicAdmin,
			canAccess: (area: NavArea) => {
				if (!session) return false
				if (area === 'my') return !!session.is_patient
				if (session.is_patient) return false
				if (area === 'home') return true
				if (!session.clinic) return false
				if (!role) return !!session.is_platform_admin
				const allowed = ROLE_AREAS[role] || []
				if (allowed.includes(area)) return true
				// A receptionist/owner who also holds a doctor profile can consult.
				if ((area === 'doctor' || area === 'medicines') && session.is_doctor) return true
				return false
			},
		}
	}, [data, isLoading, error, mutate])

	return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}

export function useSession() {
	const ctx = useContext(SessionCtx)
	if (!ctx) throw new Error('useSession must be used within SessionProvider')
	return ctx
}

export function clinicDisplayName(clinic?: { clinic_name?: string | null; clinic_name_ar?: string | null } | null, lang: 'ar' | 'en' = 'ar'): string {
	if (!clinic) return ''
	return (lang === 'ar' ? clinic.clinic_name_ar || clinic.clinic_name : clinic.clinic_name || clinic.clinic_name_ar) || ''
}
