import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { errMessage, unwrapMessage, useFrappeGetCall } from '@/lib/frappe'

export type SessionContext = {
	user?: string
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

type Ctx = {
	session: SessionContext | null
	isLoading: boolean
	error: string | null
	mutate: () => void
	canAccess: (area: NavArea) => boolean
}

export type NavArea =
	| 'home'
	| 'reception'
	| 'doctor'
	| 'patients'
	| 'insurance'
	| 'appointments'
	| 'messaging'
	| 'my'

const SessionCtx = createContext<Ctx | null>(null)

function normalizeSession(raw: unknown): SessionContext | null {
	const session = unwrapMessage<SessionContext>(raw)
	if (!session || typeof session !== 'object') return null
	const roles = session.roles || []
	const is_admin = !!(session.is_admin || roles.includes('System Manager') || roles.includes('Nobatgy Clinic Admin'))
	const is_reception = !!(session.is_reception || is_admin || roles.includes('Nobatgy Receptionist'))
	const is_doctor = !!(session.is_doctor || is_admin || roles.includes('Nobatgy Doctor'))
	const is_patient = !!(session.is_patient || (roles.includes('Nobatgy Patient') && !is_reception && !is_doctor))
	let persona = session.persona
	if (!persona || persona === 'staff') {
		if (is_patient) persona = 'patient'
		else if (is_admin) persona = 'admin'
		else if (is_reception && !is_doctor) persona = 'reception'
		else if (is_doctor && !is_reception) persona = 'doctor'
		else if (is_reception) persona = 'reception'
		else if (is_doctor) persona = 'doctor'
		else persona = 'staff'
	}
	const home =
		session.home ||
		(is_patient ? '/my' : is_reception && !is_doctor ? '/reception' : is_doctor && !is_reception ? '/doctor' : '/')
	return {
		...session,
		roles,
		is_admin,
		is_reception,
		is_doctor,
		is_patient,
		persona,
		home,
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
		return {
			session,
			isLoading,
			error: error ? errMessage(error) : null,
			mutate: () => {
				void mutate()
			},
			canAccess: (area: NavArea) => {
				if (!session) return false
				if (session.is_admin) return area !== 'my' || !!session.is_patient
				if (session.is_patient) return area === 'my'
				if (area === 'home') return false
				if (area === 'reception') return !!session.is_reception
				if (area === 'doctor') return !!session.is_doctor
				if (area === 'patients' || area === 'insurance' || area === 'appointments')
					return !!(session.is_reception || session.is_doctor)
				if (area === 'messaging') return !!(session.is_reception || session.is_doctor)
				if (area === 'my') return !!session.is_patient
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
