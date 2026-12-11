import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { errMessage, unwrapMessage, useFrappePostCall } from '@/lib/frappe'
import { copyText } from '@/lib/format'

import { t } from '@/lib/i18n'
export function ShareModal({
	open,
	onClose,
	doctype,
	name,
}: {
	open: boolean
	onClose: () => void
	doctype: 'Clinical Note' | 'Prescription'
	name: string
}) {
	const { call: share, loading: sharing } = useFrappePostCall('nobatgy.messaging.share.share_document')
	const { call: revoke, loading: revoking } = useFrappePostCall('nobatgy.messaging.share.revoke_document_share')
	const [url, setUrl] = useState<string | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [info, setInfo] = useState<string | null>(null)

	async function onShare() {
		setError(null)
		setInfo(null)
		try {
			const res = unwrapMessage<{ url?: string }>(await share({ doctype, name }))
			setUrl(res?.url || null)
			setInfo(t("Secure link created and WhatsApp share queued (if messaging is enabled)."))
		} catch (e) {
			setError(errMessage(e))
		}
	}

	async function onRevoke() {
		setError(null)
		setInfo(null)
		try {
			await revoke({ doctype, name })
			setUrl(null)
			setInfo(t("Active share links revoked."))
		} catch (e) {
			setError(errMessage(e))
		}
	}

	return (
		<Modal open={open} onClose={onClose} title={`Share ${doctype}`}>
			<p className="mb-4 text-sm text-ink/65">
				{t("Creates a patient link and queues a WhatsApp message when Clinic Settings has messaging enabled.")}
			</p>
			{error ? <p className="mb-3 text-sm text-accent">{error}</p> : null}
			{info ? <p className="mb-3 text-sm text-brand">{info}</p> : null}
			{url ? (
				<div className="mb-4 rounded-lg border border-surface-line bg-surface-muted p-3 text-sm break-all">{url}</div>
			) : null}
			<div className="flex flex-wrap gap-2">
				<button type="button" className="nb-btn-accent" disabled={sharing} onClick={() => void onShare()}>
					{sharing ? t("Sharing…") : t("Share via WhatsApp")}
				</button>
				{url ? (
					<button type="button" className="nb-btn-ghost" onClick={() => void copyText(url)}>
						{t("Copy link")}
					</button>
				) : null}
				<button type="button" className="nb-btn-danger" disabled={revoking} onClick={() => void onRevoke()}>
					{t("Revoke links")}
				</button>
			</div>
		</Modal>
	)
}
