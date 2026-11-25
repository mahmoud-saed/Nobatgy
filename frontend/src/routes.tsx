import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { RoleGate } from '@/components/layout/RoleGate'
import { AppointmentDetailPage, AppointmentsPage } from '@/features/appointments'
import { ClinicalNotePage, PrescriptionPage, TimelinePage } from '@/features/clinical'
import { ConsultationWorkspace, DoctorPage } from '@/features/doctor'
import { WhatsAppLogPage } from '@/features/messaging'
import { InsurancePage } from '@/features/insurance'
import { PatientDetailPage, PatientPortalPage, PatientsPage } from '@/features/patients'
import { ReceptionPage } from '@/features/reception'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export function AppRoutes() {
	return (
		<Routes>
			<Route element={<AppShell />}>
				<Route index element={<HomePage />} />
				<Route
					path="my"
					element={
						<RoleGate area="my">
							<PatientPortalPage />
						</RoleGate>
					}
				/>
				<Route
					path="reception"
					element={
						<RoleGate area="reception">
							<ReceptionPage />
						</RoleGate>
					}
				/>
				<Route
					path="doctor"
					element={
						<RoleGate area="doctor">
							<DoctorPage />
						</RoleGate>
					}
				/>
				<Route
					path="doctor/consult/:appointmentId"
					element={
						<RoleGate area="doctor">
							<ConsultationWorkspace />
						</RoleGate>
					}
				/>
				<Route
					path="patients"
					element={
						<RoleGate area="patients">
							<PatientsPage />
						</RoleGate>
					}
				/>
				<Route
					path="patients/:patientId"
					element={
						<RoleGate area="patients">
							<PatientDetailPage />
						</RoleGate>
					}
				/>
				<Route
					path="patients/:patientId/timeline"
					element={
						<RoleGate area="patients">
							<TimelinePage />
						</RoleGate>
					}
				/>
				<Route
					path="insurance"
					element={
						<RoleGate area="insurance">
							<InsurancePage />
						</RoleGate>
					}
				/>
				<Route
					path="appointments"
					element={
						<RoleGate area="appointments">
							<AppointmentsPage />
						</RoleGate>
					}
				/>
				<Route
					path="appointments/:appointmentId"
					element={
						<RoleGate area="appointments">
							<AppointmentDetailPage />
						</RoleGate>
					}
				/>
				<Route
					path="clinical/notes/:noteId"
					element={
						<RoleGate area="doctor">
							<ClinicalNotePage />
						</RoleGate>
					}
				/>
				<Route
					path="prescriptions/:prescriptionId"
					element={
						<RoleGate area="doctor">
							<PrescriptionPage />
						</RoleGate>
					}
				/>
				<Route
					path="messaging"
					element={
						<RoleGate area="messaging">
							<WhatsAppLogPage />
						</RoleGate>
					}
				/>
				<Route path="*" element={<NotFoundPage />} />
			</Route>
			<Route path="login-redirect" element={<Navigate to="/" replace />} />
		</Routes>
	)
}
