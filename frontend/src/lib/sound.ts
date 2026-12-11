let audioCtx: AudioContext | null = null

export function playQueueAlert(): void {
	try {
		const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
		if (!AudioCtx) return
		if (!audioCtx) audioCtx = new AudioCtx()
		const ctx = audioCtx
		if (ctx.state === 'suspended') void ctx.resume()
		const now = ctx.currentTime
		;[880, 1174].forEach((freq, idx) => {
			const osc = ctx.createOscillator()
			const gain = ctx.createGain()
			osc.type = 'sine'
			osc.frequency.value = freq
			gain.gain.setValueAtTime(0.0001, now + idx * 0.12)
			gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.12 + 0.02)
			gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.2)
			osc.connect(gain)
			gain.connect(ctx.destination)
			osc.start(now + idx * 0.12)
			osc.stop(now + idx * 0.12 + 0.22)
		})
	} catch {
		/* ignore autoplay / audio errors */
	}
}
