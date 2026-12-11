/**
 * Thin re-exports / helpers around frappe-react-sdk.
 * Feature code should import from here, not from the SDK directly.
 */
export {
	FrappeProvider,
	useFrappeAuth,
	useFrappeGetCall,
	useFrappePostCall,
	useFrappeGetDoc,
	useFrappeGetDocList,
	useFrappeCreateDoc,
	useFrappeUpdateDoc,
	useFrappeDeleteDoc,
	useFrappeEventListener,
	useSearch,
	useFrappeFileUpload,
} from 'frappe-react-sdk'

/** Site name for socket / multi-tenant benches (v15+). */
export function getSiteName(): string | undefined {
	const w = window as Window & {
		boot?: { site_name?: string }
		frappe?: { boot?: { sitename?: string } }
	}
	return w.frappe?.boot?.sitename || w.boot?.site_name
}

export function errMessage(error: unknown): string {
	if (!error) return 'Something went wrong'
	if (typeof error === 'string') return error
	const e = error as { message?: string; _server_messages?: string; exception?: string }
	if (e._server_messages) {
		try {
			const parsed = JSON.parse(e._server_messages) as string[]
			const first = parsed[0]
			if (first) {
				const inner = JSON.parse(first) as { message?: string }
				if (inner.message) return String(inner.message).replace(/<[^>]+>/g, '')
			}
		} catch {
			/* fall through */
		}
	}
	return e.message || e.exception || 'Request failed'
}

/**
 * frappe-react-sdk getCall/postCall resolve to `{ message: T }` (full axios data).
 * Doc hooks already unwrap; call hooks do not — normalize here.
 */
export function unwrapMessage<T>(data: unknown): T | undefined {
	if (data == null) return undefined
	if (typeof data === 'object' && data !== null && 'message' in data) {
		return (data as { message: T }).message
	}
	return data as T
}
