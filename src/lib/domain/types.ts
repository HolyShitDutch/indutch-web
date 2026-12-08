export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export const LEVEL_ORDER: Record<Level, number> = {
	A1: 0,
	A2: 1,
	B1: 2,
	B2: 3,
	C1: 4,
	C2: 5
};

export function parseLevel(value?: string | null): Level {
	if (value && value in LEVEL_ORDER) return value as Level;
	return 'A1';
}

export type Language = 'en' | 'zh-Hant';
export type UiLanguageSetting = 'system' | Language;
export type TranslationLanguageSetting = 'app' | Language;
export type ThemeMode = 'system' | 'light' | 'dark';

export type LocalizedText = Record<string, string>;

export function resolveText(text: LocalizedText | undefined, lang: Language): string {
	if (!text) return '';
	if (text[lang]) return text[lang];
	if (text['en']) return text['en'];
	const first = Object.values(text)[0];
	return first ?? '';
}

export interface CardImage {
	url: string;
	url2x: string;
	width?: number;
	height?: number;
	author: string;
	license: string;
	licenseUrl?: string;
	sourceUrl: string;
}

export interface Conjugation {
	present: {
		ik: string;
		jij: string;
		hij: string;
		wij: string;
		jullie: string;
		zij: string;
	};
	pastSingular: string;
	pastPlural: string;
	auxiliary: 'hebben' | 'zijn' | 'hebben/zijn';
	participle: string;
}

export interface Example {
	dutch: string;
	translation: LocalizedText;
}

export interface AudioClip {
	voice: string;
	kind: 'word' | 'example';
	url: string;
}

export interface Card {
	id: string;
	dutch: string;
	ipa: string;
	translation: LocalizedText;
	level: Level;
	example?: Example;
	conjugation?: Conjugation;
	audioClips?: AudioClip[];
	image?: CardImage;
}

export interface Deck {
	id: string;
	slug: string;
	categoryId: string;
	name: LocalizedText;
	cards: Card[];
}

export interface Category {
	id: string;
	slug: string;
	name: LocalizedText;
	symbol: string;
	isPrivate?: boolean;
}

export interface CatalogImportCard {
	dutch: string;
	translation: LocalizedText;
	ipa?: string;
	level?: Level;
	example?: Example;
}

export interface CatalogImportDeck {
	slug: string;
	name: LocalizedText;
	cards: CatalogImportCard[];
}

export interface CatalogImport {
	slug: string;
	name: LocalizedText;
	symbol?: string;
	decks: CatalogImportDeck[];
}

export interface CatalogImportResult {
	categoryId: string;
	decksImported: number;
	cardsImported: number;
}

export interface Catalog {
	categories: Category[];
	decks: Deck[];
}

export function isSentence(card: Pick<Card, 'dutch'>): boolean {
	const d = card.dutch.trim();
	if (d.length < 2) return false;
	const first = d[0];
	const last = d[d.length - 1];
	const startsUpper = first === first.toUpperCase() && first !== first.toLowerCase();
	const endsPunct = last === '.' || last === '?' || last === '!';
	const wordCount = d.split(' ').filter((w) => w.length > 0).length;
	return startsUpper && endsPunct && wordCount >= 2;
}

export function deckLevels(deck: Deck): { min: Level; max: Level } | null {
	if (deck.cards.length === 0) return null;
	let min: Level = parseLevel(deck.cards[0].level);
	let max: Level = min;
	for (const card of deck.cards) {
		const lvl = parseLevel(card.level);
		if (LEVEL_ORDER[lvl] < LEVEL_ORDER[min]) min = lvl;
		if (LEVEL_ORDER[lvl] > LEVEL_ORDER[max]) max = lvl;
	}
	return { min, max };
}

export function formatLevelRange(range: { min: Level; max: Level } | null): string {
	if (!range) return '';
	return range.min === range.max ? range.min : `${range.min}–${range.max}`;
}

export type Rating = 1 | 2 | 3 | 4;

export const RatingValue = {
	Again: 1 as Rating,
	Hard: 2 as Rating,
	Good: 3 as Rating,
	Easy: 4 as Rating
} as const;

export type CardState = 'learning' | 'review' | 'relearning';

export interface Memory {
	state: CardState;
	step: number | null;
	stability: number | null;
	difficulty: number | null;
	/** Unix timestamp in milliseconds */
	due: number;
	/** Unix timestamp in milliseconds, or null if new */
	lastReview: number | null;
}

export function isNewMemory(memory: Memory | undefined): boolean {
	return !memory || memory.lastReview === null;
}

export interface ReviewEvent {
	id: string;
	cardId: string;
	rating: Rating;
	reviewedAt: string; // RFC3339 ISO string
	deviceId: string;
}

export interface MistakeRecord {
	cardId: string;
	missedAt?: string;
	clearedAt?: string;
}

export interface XpDay {
	date: string; // YYYY-MM-DD
	deviceId: string;
	xp: number;
}

export interface FavoriteRecord {
	cardId: string;
	favorited: boolean;
	updatedAt: string;
}

export interface FocusDeckState {
	deckId: string | null;
	updatedAt: string;
}

export interface ProgressPayload {
	mistakes: MistakeRecord[];
	xpDays: XpDay[];
	openingXp: number;
	favorites?: FavoriteRecord[];
	focusDeck?: FocusDeckState;
}

export interface StudyDay {
	date: string;
	seconds: number;
}

export interface DayTally {
	reviews: number;
	newWords: number;
}

export type Grade = 'correct' | 'almost' | 'wrong';

export type ExerciseKind =
	| { type: 'introduce' }
	| { type: 'chooseTranslation'; options: string[]; answer: string }
	| { type: 'chooseDutch'; options: string[]; answer: string }
	| { type: 'listen'; options: string[]; answer: string }
	| { type: 'typeDutch' }
	| { type: 'buildSentence'; tiles: string[]; solution: string[] }
	| { type: 'matchPairs'; pairs: Card[]; dutchColumn: Card[]; translationColumn: Card[] };

export interface Exercise {
	id: string;
	card: Card;
	kind: ExerciseKind;
	isRetry: boolean;
}
