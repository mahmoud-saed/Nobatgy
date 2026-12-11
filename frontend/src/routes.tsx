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
import { NotFoundPage } from '@/pages/NotFoundPage'
import { HomeRedirect } from '@/pages/HomeRedirect'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ReportsPage } from '@/features/finance/ReportsPage'
import { ExpensesPage } from '@/features/finance/ExpensesPage'
import { StaffPage } from '@/features/admin/StaffPage'
import { DoctorsPage } from '@/features/admin/DoctorsPage'
import { ServicesPage } from '@/features/admin/ServicesPage'
import { SettingsPage } from '@/features/admin/SettingsPage'
import { OnboardingPage } from '@/features/admin/OnboardingPage'
import { MedicinesPage } from '@/features/medicines/MedicinesPage'
import { PrescriptionPrint } from '@/features/print/PrescriptionPrint'
import { OpinionPrint } from '@/features/print/OpinionPrint'
import { InsuranceCompanyPage } from '@/features/insurance/InsuranceCompanyPage'

export function AppRoutes() {
	return (
		<Routes>
			<Route element={<AppShell />}>
				<Route index element={<HomeRedirect />} />
				<Route path="onboarding" element={<OnboardingPage />} />
				<Route
					path="dashboard"
					element={
						<RoleGate area="dashboard">
							<DashboardPage />
						</RoleGate>
					}
				/>
				<Route
					path="reports"
					element={
						<RoleGate area="reports">
							<ReportsPage />
						</RoleGate>
					}
				/>
				<Route
					path="expenses"
					element={
						<RoleGate area="expenses">
							<ExpensesPage />
						</RoleGate>
					}
				/>
				<Route
					path="staff"
					element={
						<RoleGate area="staff">
							<StaffPage />
						</RoleGate>
					}
				/>
				<Route
					path="doctors"
					element={
						<RoleGate area="doctors">
							<DoctorsPage />
						</RoleGate>
					}
				/>
				<Route
					path="services"
					element={
						<RoleGate area="services">
							<ServicesPage />
						</RoleGate>
					}
				/>
				<Route
					path="medicines"
					element={
						<RoleGate area="medicines">
							<MedicinesPage />
						</RoleGate>
					}
				/>
				<Route
					path="insurance/companies/:companyId"
					element={
						<RoleGate area="insurance">
							<InsuranceCompanyPage />
						</RoleGate>
					}
				/>
				<Route
					path="settings"
					element={
						<RoleGate area="settings">
							<SettingsPage />
						</RoleGate>
					}
				/>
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
			<Route path="print/rx/:prescriptionId" element={<PrescriptionPrint />} />
			<Route path="print/opinion/:noteId" element={<OpinionPrint />} />
			<Route path="login-redirect" element={<Navigate to="/" replace />} />
		</Routes>
	)
}
