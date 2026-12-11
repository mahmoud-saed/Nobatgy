import { useEffect, useRef, useState } from 'react'

import { t } from '@/lib/i18n'
export function HandwritingPad({ onSave, saving }: { onSave: (dataUrl: string) => void; saving?: boolean }) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null)
	const drawing = useRef(false)
	const [ready, setReady] = useState(false)

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		const ctx = canvas.getContext('2d')
		if (!ctx) return
		ctx.fillStyle = '#ffffff'
		ctx.fillRect(0, 0, canvas.width, canvas.height)
		ctx.strokeStyle = '#212529'
		ctx.lineWidth = 2.2
		ctx.lineCap = 'round'
		setReady(true)
	}, [])

	function pos(e: React.PointerEvent<HTMLCanvasElement>) {
		const canvas = canvasRef.current!
		const rect = canvas.getBoundingClientRect()
		return {
			x: ((e.clientX - rect.left) / rect.width) * canvas.width,
			y: ((e.clientY - rect.top) / rect.height) * canvas.height,
		}
	}

	return (
		<div>
			<canvas
				ref={canvasRef}
				width={900}
				height={360}
				className="w-full touch-none rounded-lg border border-surface-line bg-white"
				onPointerDown={(e) => {
					drawing.current = true
					const ctx = canvasRef.current?.getContext('2d')
					if (!ctx) return
					const p = pos(e)
					ctx.beginPath()
					ctx.moveTo(p.x, p.y)
					;(e.target as HTMLCanvasElement).setPointerCapture(e.pointerId)
				}}
				onPointerMove={(e) => {
					if (!drawing.current) return
					const ctx = canvasRef.current?.getContext('2d')
					if (!ctx) return
					const p = pos(e)
					ctx.lineTo(p.x, p.y)
					ctx.stroke()
				}}
				onPointerUp={() => {
					drawing.current = false
				}}
			/>
			<div className="mt-2 flex flex-wrap gap-2">
				<button
					type="button"
					className="nb-btn-ghost"
					onClick={() => {
						const canvas = canvasRef.current
						const ctx = canvas?.getContext('2d')
						if (!canvas || !ctx) return
						ctx.fillStyle = '#ffffff'
						ctx.fillRect(0, 0, canvas.width, canvas.height)
					}}
				>
					{t("Clear")}
				</button>
				<button
					type="button"
					className="nb-btn-accent"
					disabled={!ready || saving}
					onClick={() => {
						const dataUrl = canvasRef.current?.toDataURL('image/png')
						if (dataUrl) onSave(dataUrl)
					}}
				>
					{saving ? t("Saving…") : t("Save handwriting")}
				</button>
			</div>
		</div>
	)
}
