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
	ChartBar,
	ChartLineUp,
	Gear,
	Receipt,
	Wallet,
	Translate,
	CaretDown,
	CaretRight,
	CaretLeft,
	Plus,
	MagnifyingGlass,
	Trash,
	Key,
	FirstAidKit,
	Bell,
	Sparkle,
	CheckCircle,
	WarningCircle,
	Info,
	Money,
	ArrowsClockwise,
	UserCircle,
	UserGear,
	Printer,
	Lock,
	EnvelopeSimple,
	MapPin,
	ListChecks,
	Tag,
	Timer,
	Eye,
	EyeSlash,
	CalendarCheck,
	Pulse,
	HandCoins,
	House,
	Swap,
	SquaresFour,
	Prescription,
	Baby,
	TrendUp,
	TrendDown,
	Hourglass,
	IdentificationBadge,
	Crown,
	Copy,
	FolderOpen,
	Funnel,
} from '@phosphor-icons/react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

type Weight = 'regular' | 'bold' | 'duotone' | 'fill' | 'light' | 'thin'

function wrap(
	Icon: ComponentType<{ size?: number | string; className?: string; weight?: Weight }>,
	opts: { mirror?: boolean } = {}
) {
	return function PhosphorIcon({ size = 18, className, weight = 'regular', ...rest }: IconProps & { weight?: Weight }) {
		const cls = [className, opts.mirror ? 'rtl:-scale-x-100' : ''].filter(Boolean).join(' ') || undefined
		return <Icon size={size} className={cls} weight={weight} {...(rest as object)} />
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
export const IconArrowLeft = wrap(ArrowLeft, { mirror: true })
export const IconArrowRight = wrap(ArrowRight, { mirror: true })
export const IconUser = wrap(User)
export const IconDots = wrap(DotsThree)
export const IconClose = wrap(X)
export const IconClock = wrap(Clock)
export const IconShield = wrap(ShieldCheck)
export const IconPhone = wrap(Phone)
export const IconHeartbeat = wrap(Heartbeat)
export const IconIdCard = wrap(IdentificationCard)
export const IconChart = wrap(ChartBar)
export const IconChartLine = wrap(ChartLineUp)
export const IconSettings = wrap(Gear)
export const IconReceipt = wrap(Receipt)
export const IconWallet = wrap(Wallet)
export const IconTranslate = wrap(Translate)
export const IconCaretDown = wrap(CaretDown)
export const IconCaretNext = wrap(CaretRight, { mirror: true })
export const IconCaretPrev = wrap(CaretLeft, { mirror: true })
export const IconPlus = wrap(Plus)
export const IconSearch = wrap(MagnifyingGlass)
export const IconTrash = wrap(Trash)
export const IconKey = wrap(Key)
export const IconFirstAid = wrap(FirstAidKit)
export const IconBell = wrap(Bell)
export const IconSparkle = wrap(Sparkle)
export const IconCheckCircle = wrap(CheckCircle)
export const IconWarning = wrap(WarningCircle)
export const IconInfo = wrap(Info)
export const IconMoney = wrap(Money)
export const IconRefresh = wrap(ArrowsClockwise)
export const IconUserCircle = wrap(UserCircle)
export const IconUserGear = wrap(UserGear)
export const IconPrinter = wrap(Printer)
export const IconLock = wrap(Lock)
export const IconMail = wrap(EnvelopeSimple)
export const IconMapPin = wrap(MapPin)
export const IconListChecks = wrap(ListChecks)
export const IconTag = wrap(Tag)
export const IconTimer = wrap(Timer)
export const IconEye = wrap(Eye)
export const IconEyeOff = wrap(EyeSlash)
export const IconCalendarCheck = wrap(CalendarCheck)
export const IconPulse = wrap(Pulse)
export const IconHandCoins = wrap(HandCoins)
export const IconHome = wrap(House)
export const IconSwap = wrap(Swap)
export const IconGrid = wrap(SquaresFour)
export const IconRx = wrap(Prescription)
export const IconBaby = wrap(Baby)
export const IconTrendUp = wrap(TrendUp)
export const IconTrendDown = wrap(TrendDown)
export const IconHourglass = wrap(Hourglass)
export const IconBadge = wrap(IdentificationBadge)
export const IconCrown = wrap(Crown)
export const IconCopy = wrap(Copy)
export const IconFolder = wrap(FolderOpen)
export const IconFilter = wrap(Funnel)
