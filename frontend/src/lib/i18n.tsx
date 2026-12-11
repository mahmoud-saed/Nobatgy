/**
 * Lightweight bilingual (Arabic / English) layer.
 *
 * - `t('English text')` returns the Arabic translation when Arabic is active (falls back to English).
 * - `{name}` placeholders: t('Hello {name}', { name: 'Sara' }).
 * - Switching language re-mounts the app tree (see I18nProvider) so plain `t()` calls
 *   anywhere — components, helpers, constants evaluated at render time — pick up the change.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ar } from '@/locales/ar'

export type Lang = 'ar' | 'en'

const STORAGE_KEY = 'nobatgy.lang'

function readStoredLang(): Lang | null {
	try {
		const v = window.localStorage.getItem(STORAGE_KEY)
		return v === 'ar' || v === 'en' ? v : null
	} catch {
		return null
	}
}

let currentLang: Lang = readStoredLang() || 'ar'

export function getLang(): Lang {
	return currentLang
}

export function isRTL(): boolean {
	return currentLang === 'ar'
}

export function t(text: string, vars?: Record<string, string | number | null | undefined>): string {
	let out = currentLang === 'ar' ? ar[text] ?? text : text
	if (vars) {
		for (const [k, v] of Object.entries(vars)) {
			out = out.split(`{${k}}`).join(v == null ? '' : String(v))
		}
	}
	return out
}

/** Pick the localized variant of a record field (e.g. clinic_name / clinic_name_ar). */
export function localized(en?: string | null, arText?: string | null): string {
	if (currentLang === 'ar') return (arText || en || '').trim()
	return (en || arText || '').trim()
}

function applyDocumentLang(lang: Lang) {
	const root = document.documentElement
	root.lang = lang
	root.dir = lang === 'ar' ? 'rtl' : 'ltr'
}

type Ctx = { lang: Lang; setLang: (lang: Lang) => void; toggle: () => void; dir: 'rtl' | 'ltr' }
const I18nCtx = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
	const [lang, setLangState] = useState<Lang>(currentLang)

	useEffect(() => {
		applyDocumentLang(lang)
	}, [lang])

	const setLang = useCallback((next: Lang) => {
		if (next === currentLang) return
		currentLang = next
		let persisted = false
		try {
			window.localStorage.setItem(STORAGE_KEY, next)
			persisted = true
		} catch {
			/* private mode */
		}
		applyDocumentLang(next)
		setLangState(next)
		// Module-level constants (option lists etc.) are evaluated once; a reload
		// guarantees every string is rendered in the new language.
		if (persisted) window.location.reload()
	}, [])

	const value = useMemo<Ctx>(
		() => ({
			lang,
			setLang,
			toggle: () => setLang(lang === 'ar' ? 'en' : 'ar'),
			dir: lang === 'ar' ? 'rtl' : 'ltr',
		}),
		[lang, setLang]
	)

	// key={lang} re-mounts the tree so every t() re-evaluates in the new language.
	return (
		<I18nCtx.Provider value={value}>
			<div key={lang} className="contents">
				{children}
			</div>
		</I18nCtx.Provider>
	)
}

export function useI18n(): Ctx {
	const ctx = useContext(I18nCtx)
	if (!ctx) throw new Error('useI18n must be used within I18nProvider')
	return ctx
}

/** First-visit default: follow the clinic's default language unless the user chose one. */
export function adoptDefaultLanguage(clinicDefault?: string | null, setLang?: (l: Lang) => void) {
	if (readStoredLang() || !setLang) return
	if (clinicDefault === 'English') setLang('en')
	else if (clinicDefault === 'Arabic') setLang('ar')
}

const LOCALE: Record<Lang, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' }

export function intlLocale(): string {
	return LOCALE[currentLang]
}
