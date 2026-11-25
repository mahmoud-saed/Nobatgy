import { Link, Navigate } from 'react-router-dom'
import { LoadingBlock } from '@/components/ui/PageHeader'
import { useFrappeAuth } from '@/lib/frappe'
import { useSession } from '@/lib/session'

const staffTiles = [
	{ to: '/reception', title: 'Front desk', body: 'Queue board, walk-ins, payments, and queue links.', area: 'reception' as const },
	{ to: '/doctor', title: 'Consulting', body: 'Current visit, call next, notes, and prescriptions.', area: 'doctor' as const },
	{ to: '/patients', title: 'Patients', body: 'Search, register, family, and upload links.', area: 'patients' as const },
	{ to: '/appointments', title: 'Appointments', body: 'Day schedule with status at a glance.', area: 'appointments' as const },
	{ to: '/messaging', title: 'WhatsApp', body: 'Message log for booking and document shares.', area: 'messaging' as const },
]

export function HomePage() {
	const { currentUser } = useFrappeAuth()
	const { session, isLoading, canAccess } = useSession()

	if (isLoading) return <LoadingBlock />

	if (session?.is_patient) return <Navigate to="/my" replace />
	if (session?.persona === 'reception' || (session?.is_reception && !session?.is_doctor)) {
		return <Navigate to="/reception" replace />
	}
	if (session?.persona === 'doctor' || (session?.is_doctor && !session?.is_reception)) {
		return <Navigate to="/doctor" replace />
	}

	const tiles = staffTiles.filter((t) => canAccess(t.area))

	return (
		<div>
			<section className="nb-panel px-6 py-8 sm:px-8">
				<p className="nb-label">Nobatgy</p>
				<h1 className="mt-2 max-w-xl text-3xl font-bold tracking-tight text-brand sm:text-4xl">Clinic desk</h1>
				<p className="mt-2 max-w-xl text-sm text-ink/65">
					Signed in as <span className="font-medium text-ink">{currentUser}</span>
					{session?.persona ? ` · ${session.persona}` : ''}.
				</p>
			</section>

			<div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{tiles.map((tile) => (
					<Link
						key={tile.to}
						to={tile.to}
						className="nb-panel p-5 transition duration-300 ease-out hover:border-brand/30"
					>
						<h2 className="text-xl font-bold text-brand">{tile.title}</h2>
						<p className="mt-2 text-sm text-ink/65">{tile.body}</p>
					</Link>
				))}
			</div>
		</div>
	)
}
