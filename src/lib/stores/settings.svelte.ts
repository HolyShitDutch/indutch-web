import { browser } from '$app/environment';
import { speaker, type VoiceSlot } from '$lib/domain/speaker';
import type {
	Language,
	ThemeMode,
	TranslationLanguageSetting,
	UiLanguageSetting
} from '$lib/domain/types';

const STORAGE_KEY = 'indutch_settings_v1';
const DEVICE_ID_KEY = 'indutch_device_id';
const THEME_KEY = 'indutch_theme';

interface PersistedSettings {
	autoAdvance: boolean;
	chimesMuted: boolean;
	dailyGoalMinutes: number;
	theme: ThemeMode;
	uiLanguage: UiLanguageSetting;
	translationLanguage: TranslationLanguageSetting;
	voiceSlot: VoiceSlot;
	flashcardsDutchFirst: boolean;
	keyboardShortcuts: boolean;
	deckStarts: Record<string, number>;
	hiddenFromHome: Record<string, number>;
}

const DEFAULT_SETTINGS: PersistedSettings = {
	autoAdvance: false,
	chimesMuted: false,
	dailyGoalMinutes: 15,
	theme: 'system',
	uiLanguage: 'system',
	translationLanguage: 'app',
	voiceSlot: 1,
	flashcardsDutchFirst: true,
	keyboardShortcuts: true,
	deckStarts: {},
	hiddenFromHome: {}
};

function detectBrowserLanguage(): Language {
	if (!browser) return 'en';
	const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
	for (const l of langs) {
		if (l && l.toLowerCase().startsWith('zh')) return 'zh-Hant';
		if (l && l.toLowerCase().startsWith('en')) return 'en';
	}
	return 'en';
}

function loadSettings(): PersistedSettings {
	if (!browser) return { ...DEFAULT_SETTINGS };
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return { ...DEFAULT_SETTINGS };
		const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
		return {
			...DEFAULT_SETTINGS,
			...parsed,
			voiceSlot: parsed.voiceSlot === 2 ? 2 : 1,
			deckStarts: parsed.deckStarts ?? {},
			hiddenFromHome: parsed.hiddenFromHome ?? {}
		};
	} catch {
		return { ...DEFAULT_SETTINGS };
	}
}

export function getOrCreateDeviceId(): string {
	if (!browser) return '00000000-0000-4000-8000-000000000000';
	let id = localStorage.getItem(DEVICE_ID_KEY);
	if (!id) {
		id = crypto.randomUUID();
		localStorage.setItem(DEVICE_ID_KEY, id);
	}
	return id;
}

class SettingsStore {
	private data = $state<PersistedSettings>(loadSettings());

	constructor() {
		if (browser) {
			speaker.preferredSlot = this.data.voiceSlot;
			speaker.chimesMuted = this.data.chimesMuted;
			this.applyTheme(this.data.theme);
			this.applyDocumentLang();
			window
				.matchMedia('(prefers-color-scheme: dark)')
				.addEventListener('change', () => {
					if (this.data.theme === 'system') {
						this.applyTheme('system');
					}
				});
		}
	}

	private persist() {
		if (!browser) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
			localStorage.setItem(THEME_KEY, this.data.theme);
		} catch {
			// ignore storage quota errors
		}
	}

	private applyTheme(mode: ThemeMode) {
		if (!browser) return;
		const isDark =
			mode === 'dark' ||
			(mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
		document.documentElement.classList.toggle('dark', isDark);
	}

	/** Keep `<html lang>` in sync with the UI language (WCAG 3.1.1). */
	applyDocumentLang(lang: Language = this.appLang) {
		if (!browser) return;
		document.documentElement.lang = lang;
	}

	get autoAdvance() {
		return this.data.autoAdvance;
	}
	set autoAdvance(v: boolean) {
		this.data.autoAdvance = v;
		this.persist();
	}

	get chimesMuted() {
		return this.data.chimesMuted;
	}
	set chimesMuted(v: boolean) {
		this.data.chimesMuted = v;
		speaker.chimesMuted = v;
		this.persist();
	}

	get dailyGoalMinutes() {
		return this.data.dailyGoalMinutes;
	}
	set dailyGoalMinutes(v: number) {
		this.data.dailyGoalMinutes = Math.max(0, Math.min(480, v));
		this.persist();
	}

	get theme() {
		return this.data.theme;
	}
	set theme(v: ThemeMode) {
		this.data.theme = v;
		this.applyTheme(v);
		this.persist();
	}

	get uiLanguage() {
		return this.data.uiLanguage;
	}
	set uiLanguage(v: UiLanguageSetting) {
		this.data.uiLanguage = v;
		this.applyDocumentLang();
		this.persist();
	}

	get translationLanguage() {
		return this.data.translationLanguage;
	}
	set translationLanguage(v: TranslationLanguageSetting) {
		this.data.translationLanguage = v;
		this.persist();
	}

	get voiceSlot() {
		return this.data.voiceSlot;
	}
	set voiceSlot(v: VoiceSlot) {
		this.data.voiceSlot = v;
		speaker.preferredSlot = v;
		this.persist();
	}

	get flashcardsDutchFirst() {
		return this.data.flashcardsDutchFirst;
	}
	set flashcardsDutchFirst(v: boolean) {
		this.data.flashcardsDutchFirst = v;
		this.persist();
	}

	/** Single-key shortcuts (1–4, Enter, Space, arrows) can be turned off (WCAG 2.1.4). */
	get keyboardShortcuts() {
		return this.data.keyboardShortcuts;
	}
	set keyboardShortcuts(v: boolean) {
		this.data.keyboardShortcuts = v;
		this.persist();
	}

	get deckStarts() {
		return this.data.deckStarts;
	}

	get hiddenFromHome() {
		return this.data.hiddenFromHome;
	}

	noteDeckStarted(deckId: string) {
		this.data.deckStarts = {
			...this.data.deckStarts,
			[deckId]: Date.now()
		};
		this.persist();
	}

	hideDeckFromHome(deckId: string) {
		this.data.hiddenFromHome = {
			...this.data.hiddenFromHome,
			[deckId]: Date.now()
		};
		this.persist();
	}

	get appLang(): Language {
		if (this.data.uiLanguage === 'system') return detectBrowserLanguage();
		return this.data.uiLanguage;
	}

	get meaningLang(): Language {
		if (this.data.translationLanguage === 'app') return this.appLang;
		return this.data.translationLanguage;
	}
}

export const settings = new SettingsStore();
