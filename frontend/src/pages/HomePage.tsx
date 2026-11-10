import { Link, Navigate } from 'react-router-dom'
import { LoadingBlock } from '@/components/ui/PageHeader'
import { useFrappeAuth } from '@/lib/frappe'
import { useSession } from '@/lib/session'

const staffTiles = [
	{ to: '/reception', title: 'Reception', body: 'Queue board, walk-ins, payments, queue links.', area: 'reception' as const },
	{ to: '/doctor', title: 'Doctor', body: 'Current visit, call next, notes and prescriptions.', area: 'doctor' as const },
	{ to: '/patients', title: 'Patients', body: 'Search, register, family, upload links.', area: 'patients' as const },
	{ to: '/appointments', title: 'Appointments', body: 'Day schedule with status at a glance.', area: 'appointments' as const },
	{ to: '/messaging', title: 'WhatsApp', body: 'Message log for booking and shares.', area: 'messaging' as const },
]

export function HomePage() {
	const { currentUser } = useFrappeAuth()
	const { session, isLoading, canAccess } = useSession()

	if (isLoading) return <LoadingBlock />

	// Patients land on their portal; single-role staff go to their main board.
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
			<section className="nb-panel px-6 py-10 sm:px-10">
				<p className="nb-label">Nobatgy</p>
				<h1 className="mt-2 max-w-xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">Clinic desk</h1>
				<p className="mt-3 max-w-xl text-sm text-ink/65 sm:text-base">
					Signed in as <span className="font-medium text-ink">{currentUser}</span>
					{session?.persona ? ` · ${session.persona}` : ''}.
				</p>
			</section>

			<div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{tiles.map((tile) => (
					<Link key={tile.to} to={tile.to} className="rounded-panel border border-surface-line bg-paper p-5 shadow-soft transition hover:border-ink">
						<h2 className="text-2xl font-bold text-ink">{tile.title}</h2>
						<p className="mt-2 text-sm text-ink/65">{tile.body}</p>
					</Link>
				))}
			</div>
		</div>
	)
}
