import { t } from '@/lib/i18n'

export const SPECIALTIES = [
	'General Practice',
	'Internal Medicine',
	'Pediatrics',
	'Obstetrics & Gynecology',
	'Dermatology',
	'Dentistry',
	'Ophthalmology',
	'ENT',
	'Orthopedics',
	'Cardiology',
	'Neurology',
	'Psychiatry',
	'Urology',
	'Gastroenterology',
	'Endocrinology',
	'Chest & Pulmonology',
	'Nephrology',
	'Physiotherapy',
	'Nutrition',
	'General Surgery',
	'Plastic Surgery',
	'Oncology',
	'Rheumatology',
	'Radiology',
	'Laboratory',
	'Multi-specialty',
	'Other',
] as const

export const GOVERNORATES = [
	'Cairo',
	'Giza',
	'Alexandria',
	'Dakahlia',
	'Red Sea',
	'Beheira',
	'Fayoum',
	'Gharbia',
	'Ismailia',
	'Menofia',
	'Minya',
	'Qaliubiya',
	'New Valley',
	'Suez',
	'Aswan',
	'Assiut',
	'Beni Suef',
	'Port Said',
	'Damietta',
	'Sharkia',
	'South Sinai',
	'Kafr El Sheikh',
	'Matrouh',
	'Qena',
	'North Sinai',
	'Sohag',
	'Luxor',
] as const

export const CLINIC_ROLES = ['Owner', 'Admin', 'Doctor', 'Receptionist', 'Nurse', 'Accountant'] as const

export function roleDescription(role: string): string {
	switch (role) {
		case 'Owner':
			return t('Full control, billing and staff')
		case 'Admin':
			return t('Manage clinic, staff and settings')
		case 'Doctor':
			return t('Consultations, notes and prescriptions')
		case 'Receptionist':
			return t('Bookings, queue and payments')
		case 'Nurse':
			return t('Check-in, queue and patient intake')
		case 'Accountant':
			return t('Reports, expenses and collections')
		default:
			return ''
	}
}

export const EXPENSE_CATEGORIES = [
	'Rent',
	'Salaries',
	'Medical Supplies',
	'Utilities',
	'Maintenance',
	'Marketing',
	'Lab & Imaging',
	'Taxes & Fees',
	'Other',
] as const

export const PAYMENT_METHODS = ['Cash', 'Card', 'Bank Transfer', 'Wallet'] as const
