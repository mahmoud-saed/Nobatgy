import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Icon({ size = 18, className, children, ...rest }: IconProps & { children: ReactNode }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
			className={className}
			{...rest}
		>
			{children}
		</svg>
	)
}

export function IconLayoutDashboard(props: IconProps) {
	return (
		<Icon {...props}>
			<rect x="3" y="3" width="7" height="9" rx="1" />
			<rect x="14" y="3" width="7" height="5" rx="1" />
			<rect x="14" y="12" width="7" height="9" rx="1" />
			<rect x="3" y="16" width="7" height="5" rx="1" />
		</Icon>
	)
}

export function IconUsers(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
			<circle cx="9" cy="7" r="4" />
			<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
			<path d="M16 3.13a4 4 0 0 1 0 7.75" />
		</Icon>
	)
}

export function IconCalendar(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M8 2v4" />
			<path d="M16 2v4" />
			<rect x="3" y="4" width="18" height="18" rx="2" />
			<path d="M3 10h18" />
		</Icon>
	)
}

export function IconMessage(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
		</Icon>
	)
}

export function IconStethoscope(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
			<path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
			<circle cx="20" cy="10" r="2" />
		</Icon>
	)
}

export function IconBuilding(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
			<path d="M6 12h12" />
			<path d="M6 16h12" />
			<path d="M10 6h4" />
			<path d="M10 10h4" />
			<path d="M10 22v-4h4v4" />
		</Icon>
	)
}

export function IconClipboard(props: IconProps) {
	return (
		<Icon {...props}>
			<rect x="8" y="2" width="8" height="4" rx="1" />
			<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
		</Icon>
	)
}

export function IconDoorOpen(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M13 4h3a2 2 0 0 1 2 2v14" />
			<path d="M2 20h3" />
			<path d="M13 20h9" />
			<path d="M10 12v.01" />
			<path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z" />
		</Icon>
	)
}

export function IconUserPlus(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
			<circle cx="9" cy="7" r="4" />
			<line x1="19" y1="8" x2="19" y2="14" />
			<line x1="22" y1="11" x2="16" y2="11" />
		</Icon>
	)
}

export function IconLogOut(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
			<polyline points="16 17 21 12 16 7" />
			<line x1="21" y1="12" x2="9" y2="12" />
		</Icon>
	)
}

export function IconMenu(props: IconProps) {
	return (
		<Icon {...props}>
			<line x1="4" y1="6" x2="20" y2="6" />
			<line x1="4" y1="12" x2="20" y2="12" />
			<line x1="4" y1="18" x2="20" y2="18" />
		</Icon>
	)
}

export function IconPencil(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M12 20h9" />
			<path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
		</Icon>
	)
}

export function IconCheck(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M20 6 9 17l-5-5" />
		</Icon>
	)
}

export function IconArrowLeft(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="m12 19-7-7 7-7" />
			<path d="M19 12H5" />
		</Icon>
	)
}

export function IconArrowRight(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M5 12h14" />
			<path d="m12 5 7 7-7 7" />
		</Icon>
	)
}

export function IconUser(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
			<circle cx="12" cy="7" r="4" />
		</Icon>
	)
}
