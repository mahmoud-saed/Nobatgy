import type { ReactNode } from 'react'

export type TabItem = {
	id: string
	label: string
	disabled?: boolean
}

export function Tabs({
	items,
	value,
	onChange,
	className = '',
}: {
	items: TabItem[]
	value: string
	onChange: (id: string) => void
	className?: string
}) {
	return (
		<div className={`flex flex-wrap gap-1 ${className}`.trim()} role="tablist">
			{items.map((item) => {
				const active = item.id === value
				return (
					<button
						key={item.id}
						type="button"
						role="tab"
						aria-selected={active}
						disabled={item.disabled}
						className={active ? 'nb-tab-active' : 'nb-tab'}
						onClick={() => onChange(item.id)}
					>
						{item.label}
					</button>
				)
			})}
		</div>
	)
}

export function TabPanel({
	when,
	active,
	children,
}: {
	when: string
	active: string
	children: ReactNode
}) {
	if (when !== active) return null
	return <div role="tabpanel">{children}</div>
}
