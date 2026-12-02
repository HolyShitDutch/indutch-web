import { review } from './fsrs';
import { TYPING_STABILITY } from './lessonBuilder';
import {
	LEVEL_ORDER,
	parseLevel,
	type Card,
	type Conjugation,
	type Deck,
	type Level,
	type Memory,
	type Rating
} from './types';

// Irregular verb practice. Everything here is derived from the catalog's conjugation
// tables: the API doesn't mark irregular verbs or vowel patterns yet.

export interface VerbItem {
	card: Card;
	conjugation: Conjugation;
	pattern: string;
}

function firstOf(form: string): string {
	return form.split(' / ')[0].trim();
}

function words(form: string): string[] {
	return firstOf(form).split(/\s+/).filter((w) => w.length > 0);
}

/** The conjugated verb of a present or past form: it comes first ("sta op", "had honger"). */
export function finiteVerb(form: string): string {
	return words(form)[0] ?? '';
}

/**
 * Index of the participle itself within the participle column ("honger gehad",
 * "zich aangekleed", "gehouden van"): the first word that isn't one of the card's own
 * words or "zich".
 */
export function participleIndex(card: Pick<Card, 'dutch'>, participle: string): number {
	const parts = words(participle);
	const own = new Set(card.dutch.toLowerCase().split(/\s+/));
	const i = parts.findIndex((w) => !own.has(w.toLowerCase()) && w !== 'zich');
	if (i >= 0) return i;
	const j = parts.findIndex((w) => w !== 'zich');
	return j >= 0 ? j : 0;
}

/**
 * True unless the verb is weak throughout: the past is the ik form plus -te or -de
 * ("kook", "kookte"; "douche", "douchte"), and the participle ends in -t or -d.
 */
export function isIrregular(card: Pick<Card, 'dutch'>, c: Conjugation): boolean {
	const ik = finiteVerb(c.present.ik);
	const stems = ik.endsWith('e') ? [ik, ik.slice(0, -1)] : [ik];
	// skiën: ik ski, past skiede.
	const wij = finiteVerb(c.present.wij);
	if (wij.endsWith('ën')) stems.push(`${wij.slice(0, -2)}e`);
	const past = finiteVerb(c.pastSingular);
	const weakPast = stems.some((s) => past === `${s}te` || past === `${s}de`);
	if (!weakPast) return true;
	const parts = words(c.participle);
	const participle = parts[participleIndex(card, c.participle)] ?? '';
	return !/[td]$/.test(participle);
}

const VOWELS = /(ij|[aeiouy]+)/g;

/**
 * The stem vowel of one form, spelt as it sounds in a closed syllable: an open syllable's
 * single vowel is long ("lezen" -> ee, "geschreven" -> ee), so it's doubled.
 */
export function stemVowel(form: string): string {
	let stem = form.toLowerCase();
	let open = false;
	if (/[^aeiouy]en$/.test(stem)) {
		stem = stem.slice(0, -2);
		open = true;
	} else if (/[aeiou]n$/.test(stem) && stem.length > 2) {
		// doen, zien, verdween: the -n follows the vowel itself.
		stem = stem.slice(0, -1);
	} else if (/[^aeiouy][td]e$/.test(stem)) {
		// A weak past (bakte, laadde): the vowel is the stem's, not the ending's.
		stem = stem.slice(0, -2);
	}
	const matches = [...stem.matchAll(VOWELS)];
	const last = matches[matches.length - 1];
	if (!last) return '?';
	const vowel = last[1];
	const tail = stem.slice((last.index ?? 0) + vowel.length);
	if (open && vowel.length === 1 && 'aeou'.includes(vowel) && tail.length === 1) {
		return vowel + vowel;
	}
	return vowel;
}

/** "ij · ee · ee" for schrijven, schreef, geschreven. */
export function vowelPattern(card: Pick<Card, 'dutch'>, c: Conjugation): string {
	const infinitive = finiteVerb(c.present.wij);
	const past = finiteVerb(c.pastSingular);
	const participle = words(c.participle)[participleIndex(card, c.participle)] ?? '';
	return [stemVowel(infinitive), stemVowel(past), stemVowel(participle)].join(' · ');
}

export function verbItems(decks: readonly Deck[]): VerbItem[] {
	const seen = new Set<string>();
	const all: VerbItem[] = [];
	const standalone = new Set<string>();
	for (const deck of decks) {
		for (const card of deck.cards) {
			const c = card.conjugation;
			if (!c || seen.has(card.id)) continue;
			seen.add(card.id);
			if (!isIrregular(card, c)) continue;
			if (!/\s/.test(card.dutch.trim())) {
				standalone.add(card.dutch.trim().toLowerCase());
			}
			all.push({ card, conjugation: c, pattern: vowelPattern(card, c) });
		}
	}
	// Drop multi-word phrases (e.g. "honger hebben", "het eens zijn") when their base
	// verb ("hebben", "zijn") is already in the list as a standalone irregular verb, and
	// separable compounds ("afwassen", "opstaan") whose base verb is: their forms are the
	// base's with the particle ("was af", "waste af", "afgewassen"), nothing new to learn.
	return all.filter((item) => {
		const base = separableBase(item.card, item.conjugation);
		if (base && standalone.has(base)) return false;
		if (!/\s/.test(item.card.dutch.trim())) return true;
		return !standalone.has(finiteVerb(item.conjugation.present.wij).toLowerCase());
	});
}

/**
 * The base verb of a separable compound, from where its present splits off the particle:
 * "afwassen" (ik was af) -> "wassen". Null for anything else, including inseparable
 * verbs ("vergeven": ik vergeef) and phrases ("zich scheren").
 */
export function separableBase(card: Pick<Card, 'dutch'>, c: Conjugation): string | null {
	const dutch = card.dutch.trim().toLowerCase();
	if (/\s/.test(dutch)) return null;
	const particle = words(c.present.ik).slice(1).join('').toLowerCase();
	if (!particle || !dutch.startsWith(particle) || dutch.length === particle.length) return null;
	return dutch.slice(particle.length);
}

/** "heeft gelezen", "is opgestaan"; both for a verb that takes either. */
export function perfectForms(c: Conjugation): string[] {
	const aux = c.auxiliary === 'hebben' ? ['heeft'] : c.auxiliary === 'zijn' ? ['is'] : ['heeft', 'is'];
	return aux.map((a) => `${a} ${c.participle}`);
}

/**
 * Participle for principal-parts drills ("gelachen", "is opgestaan", "heeft / is gezwommen"):
 * omits the default `hebben` auxiliary and only shows `is` / `heeft / is` when `zijn` applies.
 */
export function participleDisplay(c: Conjugation): { aux: string | null; participle: string } {
	if (c.auxiliary === 'zijn') return { aux: 'is', participle: c.participle };
	if (c.auxiliary === 'hebben/zijn') return { aux: 'heeft / is', participle: c.participle };
	return { aux: null, participle: c.participle };
}

// --- Sessions ---

export const MAX_DUE = 20;
export const MAX_NEW = 5;
export const MAX_EXTRA = 10;

export interface VerbSessionPlan {
	due: VerbItem[];
	fresh: VerbItem[];
	extra: VerbItem[];
}

function levelRank(item: VerbItem): number {
	return LEVEL_ORDER[parseLevel(item.card.level)];
}

/**
 * The next new verbs: the first by level, then others with the same vowel change
 * (schrijven, kijken, blijven), so they're learnt side by side.
 */
export function newVerbs(fresh: readonly VerbItem[], count = MAX_NEW): VerbItem[] {
	const byLevel = [...fresh].sort((a, b) => levelRank(a) - levelRank(b));
	const first = byLevel[0];
	if (!first) return [];
	const alike = byLevel.filter((i) => i !== first && i.pattern === first.pattern);
	const rest = byLevel.filter((i) => i !== first && i.pattern !== first.pattern);
	return [first, ...alike, ...rest].slice(0, count);
}

/**
 * What a session shows: verbs that are due, then a few new ones; when there's neither,
 * the verbs most likely forgotten, so practising never runs out.
 */
export function planSession(
	items: readonly VerbItem[],
	memories: ReadonlyMap<string, Memory>,
	retrievability: (m: Memory) => number,
	nowMs: number
): VerbSessionPlan {
	const due: { item: VerbItem; due: number }[] = [];
	const fresh: VerbItem[] = [];
	const known: { item: VerbItem; r: number }[] = [];
	for (const item of items) {
		const m = memories.get(item.card.id);
		if (!m || m.lastReview === null) {
			fresh.push(item);
			continue;
		}
		if (m.due <= nowMs) due.push({ item, due: m.due });
		known.push({ item, r: retrievability(m) });
	}
	due.sort((a, b) => a.due - b.due);
	const plan: VerbSessionPlan = {
		due: due.slice(0, MAX_DUE).map((d) => d.item),
		fresh: newVerbs(fresh),
		extra: []
	};
	if (plan.due.length === 0 && plan.fresh.length === 0) {
		known.sort((a, b) => a.r - b.r);
		plan.extra = known.slice(0, MAX_EXTRA).map((k) => k.item);
	}
	return plan;
}

export const INTRO_BATCH_SIZE = 2;

export interface VerbStep {
	kind: 'intro' | 'review';
	item: VerbItem;
}

/**
 * Builds the session steps: due and extra verbs go straight to review in random order,
 * then new verbs are presented in pairs (two intro cards, then their two review cards).
 */
export function sessionSteps(plan: VerbSessionPlan, rng: () => number = Math.random): VerbStep[] {
	const reviews = [...plan.due, ...plan.extra];
	for (let i = reviews.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[reviews[i], reviews[j]] = [reviews[j], reviews[i]];
	}
	const steps: VerbStep[] = reviews.map((item) => ({ kind: 'review', item }));
	for (let i = 0; i < plan.fresh.length; i += INTRO_BATCH_SIZE) {
		const batch = plan.fresh.slice(i, i + INTRO_BATCH_SIZE);
		for (const item of batch) steps.push({ kind: 'intro', item });
		for (const item of batch) steps.push({ kind: 'review', item });
	}
	return steps;
}

/** After a rating, whether the card comes back in this session (Anki's learning steps). */
export function comesBack(memory: Memory): boolean {
	return memory.state !== 'review';
}

export interface LearningCard {
	item: VerbItem;
	due: number;
}

export type NextCard = { from: 'queue' | 'learning'; index: number } | null;

/**
 * The next card, picked as Anki does: a learning card that's due, then the next step
 * in the queue. When only learning cards are left, the one due soonest comes early.
 */
export function pickNext(
	queue: readonly VerbStep[],
	learning: readonly LearningCard[],
	nowMs: number
): NextCard {
	let soonest = -1;
	for (let i = 0; i < learning.length; i++) {
		if (soonest === -1 || learning[i].due < learning[soonest].due) soonest = i;
	}
	if (soonest !== -1 && learning[soonest].due <= nowMs) return { from: 'learning', index: soonest };
	if (queue.length > 0) return { from: 'queue', index: 0 };
	if (soonest !== -1) return { from: 'learning', index: soonest };
	return null;
}

/** How long until a card rated `rating` now is due again: what the rating buttons show. */
export function nextInterval(memory: Memory, rating: Rating, nowMs: number): number {
	return review(memory, rating, nowMs).due - nowMs;
}

/** "1m", "10m", "3d", "2mo", "1.5y", as Anki shows intervals. */
export function formatInterval(ms: number): string {
	// Each unit is compared after rounding, so 59.6 minutes is "1h", not "60m".
	const minutes = Math.max(1, Math.round(ms / 60_000));
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.round(ms / 3_600_000);
	if (hours < 24) return `${hours}h`;
	const days = Math.round(ms / 86_400_000);
	if (days < 30) return `${days}d`;
	const months = Math.round(days / 30);
	if (months < 12) return `${months}mo`;
	const years = Math.round((days / 365) * 10) / 10;
	return `${years}y`;
}

export interface VerbFilter {
	level: Level | null;
	mistakesOnly: boolean;
}

export function parseVerbFilter(params: URLSearchParams): VerbFilter {
	const level = params.get('level');
	return {
		level: level && level in LEVEL_ORDER ? (level as Level) : null,
		mistakesOnly: params.get('mistakes') === '1'
	};
}

export function verbFilterQuery(filter: VerbFilter): string {
	const params = new URLSearchParams();
	if (filter.level) params.set('level', filter.level);
	if (filter.mistakesOnly) params.set('mistakes', '1');
	const q = params.toString();
	return q ? `?${q}` : '';
}

export function filterVerbs(
	items: readonly VerbItem[],
	filter: VerbFilter,
	mistakeIds: ReadonlySet<string>
): VerbItem[] {
	return items.filter(
		(item) =>
			(!filter.level || parseLevel(item.card.level) === filter.level) &&
			(!filter.mistakesOnly || mistakeIds.has(item.card.id))
	);
}

export type VerbStatus = 'new' | 'learning' | 'known' | 'mistake';

export function verbStatus(memory: Memory | undefined, isMistake: boolean): VerbStatus {
	if (isMistake) return 'mistake';
	if (!memory || memory.lastReview === null) return 'new';
	return memory.state === 'review' && (memory.stability ?? 0) >= TYPING_STABILITY ? 'known' : 'learning';
}

export function levelsOf(items: readonly VerbItem[]): Level[] {
	const set = new Set<Level>(items.map((i) => parseLevel(i.card.level)));
	return [...set].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b]);
}
