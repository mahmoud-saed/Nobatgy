import type { ComponentType, SVGProps } from 'react'
import {
	ArrowLeft,
	ArrowRight,
	Buildings,
	CalendarBlank,
	Check,
	ClipboardText,
	DoorOpen,
	Layout,
	List,
	PencilSimple,
	SignOut,
	Stethoscope,
	ChatCircle,
	User,
	UserPlus,
	Users,
	DotsThree,
	X,
	Clock,
	ShieldCheck,
	Phone,
	Heartbeat,
	IdentificationCard,
} from '@phosphor-icons/react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function wrap(Icon: ComponentType<{ size?: number | string; className?: string; weight?: 'regular' | 'bold' | 'duotone' | 'fill' | 'light' | 'thin' }>) {
	return function PhosphorIcon({ size = 18, className, ...rest }: IconProps) {
		return <Icon size={size} className={className} weight="regular" {...(rest as object)} />
	}
}

export const IconLayoutDashboard = wrap(Layout)
export const IconUsers = wrap(Users)
export const IconCalendar = wrap(CalendarBlank)
export const IconMessage = wrap(ChatCircle)
export const IconStethoscope = wrap(Stethoscope)
export const IconBuilding = wrap(Buildings)
export const IconClipboard = wrap(ClipboardText)
export const IconDoorOpen = wrap(DoorOpen)
export const IconUserPlus = wrap(UserPlus)
export const IconLogOut = wrap(SignOut)
export const IconMenu = wrap(List)
export const IconPencil = wrap(PencilSimple)
export const IconCheck = wrap(Check)
export const IconArrowLeft = wrap(ArrowLeft)
export const IconArrowRight = wrap(ArrowRight)
export const IconUser = wrap(User)
export const IconDots = wrap(DotsThree)
export const IconClose = wrap(X)
export const IconClock = wrap(Clock)
export const IconShield = wrap(ShieldCheck)
export const IconPhone = wrap(Phone)
export const IconHeartbeat = wrap(Heartbeat)
export const IconIdCard = wrap(IdentificationCard)
