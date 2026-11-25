/** True when running Vite (`yarn dev`), false for the Frappe `/frontend` build. */
export function isViteDev(): boolean {
	return Boolean(import.meta.env.DEV)
}

/**
 * Absolute URL path for a SPA route.
 * Vite mounts at `/`; production is under `/frontend`.
 */
export function spaPath(path = '/'): string {
	const clean = path.startsWith('/') ? path : `/${path}`
	if (isViteDev()) return clean === '/frontend' ? '/' : clean.replace(/^\/frontend/, '') || '/'
	if (clean === '/' || clean === '') return '/frontend'
	if (clean.startsWith('/frontend')) return clean
	return `/frontend${clean}`
}
