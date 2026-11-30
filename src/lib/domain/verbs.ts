import { levenshtein, normalizeDutch } from './grader';
import { TYPING_STABILITY } from './lessonBuilder';
import {
	LEVEL_ORDER,
	parseLevel,
	type Card,
	type Conjugation,
	type Deck,
	type Grade,
	type Level,
	type Memory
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

/** The rest of a present or past form after the verb: "op", "me aan", "honger". */
export function finiteRest(form: string): string {
	return words(form).slice(1).join(' ');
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
	const items: VerbItem[] = [];
	for (const deck of decks) {
		for (const card of deck.cards) {
			const c = card.conjugation;
			if (!c || seen.has(card.id)) continue;
			seen.add(card.id);
			if (!isIrregular(card, c)) continue;
			items.push({ card, conjugation: c, pattern: vowelPattern(card, c) });
		}
	}
	return items;
}

// --- Forms for the exercises ---

export function perfectAuxiliary(c: Conjugation): string[] {
	if (c.auxiliary === 'hebben') return ['heeft'];
	if (c.auxiliary === 'zijn') return ['is'];
	return ['heeft', 'is'];
}

/** "heeft gelezen", "is opgestaan"; both for a verb that takes either. */
export function perfectForms(c: Conjugation): string[] {
	return perfectAuxiliary(c).map((aux) => `${aux} ${c.participle}`);
}

export interface ParticipleParts {
	words: string[];
	index: number;
	/** The participle itself: "gehad" in "honger gehad". */
	word: string;
	/** What comes before the stem: "ge", "opge", or "" for verkocht. */
	prefix: string;
}

export function participleParts(card: Pick<Card, 'dutch'>, c: Conjugation): ParticipleParts {
	const parts = words(c.participle);
	const index = participleIndex(card, c.participle);
	const word = parts[index] ?? '';
	const particle = finiteRest(c.present.ik)
		.split(' ')
		.find((w) => w.length > 0 && word.startsWith(w)) ?? '';
	// A ge- that belongs to the verb itself (genezen, genoten, zich gedragen) isn't the prefix;
	// gegeven still has one.
	const rest = word.slice(particle.length);
	const infinitive = finiteVerb(c.present.wij);
	const hasGe = rest.startsWith('ge') && (!infinitive.startsWith('ge') || rest.startsWith('gege'));
	const prefix = hasGe ? `${particle}ge` : particle;
	return { words: parts, index, word, prefix };
}

/**
 * What the spelling rules would make of the verb if it were regular: the mistakes
 * learners make ("leesde", "geleesd"). Used as wrong options.
 */
export function regularized(card: Pick<Card, 'dutch'>, c: Conjugation) {
	const stem = finiteVerb(c.present.ik);
	const base = finiteVerb(c.present.wij).replace(/e?n$/, '');
	const voiceless = /(ch|[tkfsp])$/.test(base);
	const past = `${stem}${voiceless ? 'te' : 'de'}`;
	const ending = /[td]$/.test(stem) ? '' : voiceless ? 't' : 'd';
	return {
		pastSingular: past,
		pastPlural: `${past}n`,
		participle: `${participleParts(card, c).prefix}${stem}${ending}`
	};
}

// --- Exercises ---

export type VerbExerciseKind =
	| { type: 'study' }
	| {
			type: 'choosePast';
			plural: boolean;
			before: string;
			after: string;
			end: string;
			options: string[];
			answer: string;
	  }
	| { type: 'choosePerfect'; before: string; after: string; end: string; options: string[]; answer: string }
	| { type: 'chooseAux'; before: string; after: string; end: string; options: string[]; answer: string }
	| { type: 'typeParts' };

export interface VerbExercise {
	id: string;
	item: VerbItem;
	kind: VerbExerciseKind;
	isRetry: boolean;
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
	const arr = [...items];
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

function options(answer: string, wrong: readonly string[], rng: () => number): string[] {
	const others = Array.from(new Set(wrong)).filter((w) => w.length > 0 && w !== answer);
	return shuffle([answer, ...others.slice(0, 2)], rng);
}

const PREPOSITIONS = new Set(['aan', 'met', 'naar', 'om', 'op', 'over', 'van', 'voor']);

/** "houden van" needs an object the frame doesn't have: "Gisteren hield ik van …" */
function sentenceEnd(card: Pick<Card, 'dutch'>): string {
	const parts = card.dutch.trim().split(/\s+/);
	return parts.length > 1 && PREPOSITIONS.has(parts[parts.length - 1]) ? ' …' : '.';
}

/** "Gisteren ___ ik op." with the past of opstaan as the answer. */
export function choosePast(item: VerbItem, plural: boolean, rng: () => number): VerbExerciseKind {
	const c = item.conjugation;
	const form = plural ? c.pastPlural : c.pastSingular;
	const other = plural ? c.pastSingular : c.pastPlural;
	const reg = regularized(item.card, c);
	const answer = finiteVerb(form);
	return {
		type: 'choosePast',
		plural,
		before: 'Gisteren',
		after: [plural ? 'wij' : 'ik', finiteRest(form)].filter(Boolean).join(' '),
		end: sentenceEnd(item.card),
		options: options(answer, [plural ? reg.pastPlural : reg.pastSingular, finiteVerb(other)], rng),
		answer
	};
}

/** "Hij heeft honger ___." with "gehad" as the answer. */
export function choosePerfect(item: VerbItem, rng: () => number): VerbExerciseKind {
	const c = item.conjugation;
	const p = participleParts(item.card, c);
	const reg = regularized(item.card, c);
	// The other usual mix-ups: ge- plus the infinitive ("geschrijven") or the past ("gelasen").
	const infinitive = finiteVerb(c.present.wij);
	const past = finiteVerb(c.pastSingular);
	const wrong = [reg.participle, `${p.prefix}${infinitive}`];
	// Not for a weak past (bakte): "gebakteen" is no one's mistake.
	if (!hasWeakPast(item)) wrong.push(`${p.prefix}${past}en`);
	return {
		type: 'choosePerfect',
		before: ['Hij', perfectAuxiliary(c)[0], ...p.words.slice(0, p.index)].join(' '),
		after: p.words.slice(p.index + 1).join(' '),
		end: sentenceEnd(item.card),
		options: options(p.word, wrong, rng),
		answer: p.word
	};
}

/** "Hij ___ opgestaan." Only for verbs with one auxiliary. */
export function chooseAux(item: VerbItem, rng: () => number): VerbExerciseKind | null {
	const aux = perfectAuxiliary(item.conjugation);
	if (aux.length !== 1) return null;
	return {
		type: 'chooseAux',
		before: 'Hij',
		after: item.conjugation.participle,
		end: sentenceEnd(item.card),
		options: shuffle(['heeft', 'is'], rng),
		answer: aux[0]
	};
}

type SentenceKind = Extract<VerbExerciseKind, { before: string }>;

/** The text either side of the gap, spaces and final punctuation included. */
export function aroundGap(kind: SentenceKind): { before: string; after: string } {
	return {
		before: kind.before ? `${kind.before} ` : '',
		after: (kind.after ? ` ${kind.after}` : '') + kind.end
	};
}

/** The exercise's sentence with `fill` in the gap. */
export function sentenceText(kind: SentenceKind, fill = '___'): string {
	const { before, after } = aroundGap(kind);
	return before + fill + after;
}

/** A mixed verb (bakken, lachen) whose past is the regular one; only its participle isn't. */
function hasWeakPast(item: VerbItem): boolean {
	return finiteVerb(item.conjugation.pastSingular) === regularized(item.card, item.conjugation).pastSingular;
}

function quizKind(item: VerbItem, pick: number, rng: () => number): VerbExerciseKind {
	// A weak past would leave only "bakte or bakten?" to choose from.
	if (pick === 0 && !hasWeakPast(item)) return choosePast(item, rng() < 0.5, rng);
	if (pick === 0) return chooseAux(item, rng) ?? choosePerfect(item, rng);
	if (pick === 1) return choosePerfect(item, rng);
	return chooseAux(item, rng) ?? choosePerfect(item, rng);
}

function makeId(): string {
	return crypto.randomUUID();
}

export const MAX_DUE = 12;
export const MAX_NEW = 4;
export const MAX_EXTRA = 8;
const NEW_GAPS = [2, 3];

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
 * (schrijven, kijken, blijven), so a session drills one pattern.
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
 * What a session asks: verbs that are due, then a few new ones; when there's neither,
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
	const plan = {
		due: due.slice(0, MAX_DUE).map((d) => d.item),
		fresh: newVerbs(fresh),
		extra: [] as VerbItem[]
	};
	if (plan.due.length === 0 && plan.fresh.length === 0) {
		known.sort((a, b) => a.r - b.r);
		plan.extra = known.slice(0, MAX_EXTRA).map((k) => k.item);
	}
	return plan;
}

export function buildVerbSession(
	plan: VerbSessionPlan,
	stabilityOf: (item: VerbItem) => number | null,
	rng: () => number = Math.random
): VerbExercise[] {
	const reviewQueue: VerbExercise[] = shuffle([...plan.due, ...plan.extra], rng).map((item) => {
		const s = stabilityOf(item);
		const kind: VerbExerciseKind =
			s !== null && s >= TYPING_STABILITY
				? { type: 'typeParts' }
				: quizKind(item, Math.floor(rng() * 3), rng);
		return { id: makeId(), item, kind, isRetry: false };
	});

	const newQueue = [...plan.fresh];
	const pending: { item: VerbItem; quiz: number; notBefore: number }[] = [];
	const out: VerbExercise[] = [];

	while (reviewQueue.length > 0 || newQueue.length > 0 || pending.length > 0) {
		const position = out.length;
		pending.sort((a, b) => a.notBefore - b.notBefore);
		if (pending.length > 0 && pending[0].notBefore <= position) {
			const entry = pending.shift()!;
			out.push({ id: makeId(), item: entry.item, kind: quizKind(entry.item, entry.quiz, rng), isRetry: false });
			if (entry.quiz + 1 < NEW_GAPS.length) {
				pending.push({ item: entry.item, quiz: entry.quiz + 1, notBefore: position + 1 + NEW_GAPS[entry.quiz + 1] });
			}
			continue;
		}
		if (newQueue.length > 0 && pending.length < 2 && (position > 0 || reviewQueue.length === 0)) {
			const item = newQueue.shift()!;
			out.push({ id: makeId(), item, kind: { type: 'study' }, isRetry: false });
			pending.push({ item, quiz: 0, notBefore: position + 1 + NEW_GAPS[0] });
			continue;
		}
		if (reviewQueue.length > 0) {
			out.push(reviewQueue.shift()!);
			continue;
		}
		// Nothing else left: ask the next pending quiz now.
		pending[0].notBefore = position;
	}
	return out;
}

export function retryExercise(item: VerbItem, rng: () => number = Math.random): VerbExercise {
	return { id: makeId(), item, kind: quizKind(item, Math.floor(rng() * 2), rng), isRetry: true };
}

// --- Grading ---

/**
 * A typed verb form. One wrong letter in a longer word is "almost" (a typo), except
 * when it's the regular form the verb doesn't have: that's the mistake being practised.
 */
export function gradeForm(typed: string, expected: readonly string[], regular: readonly string[] = []): Grade {
	const answer = normalizeDutch(typed);
	if (answer.length === 0) return 'wrong';
	const targets = expected.map(normalizeDutch);
	if (targets.includes(answer)) return 'correct';
	if (regular.map(normalizeDutch).includes(answer)) return 'wrong';
	if (targets.some((t) => Array.from(t).length >= 5 && levenshtein(answer, t) <= 1)) return 'almost';
	return 'wrong';
}

/** The typed exercise: the gaps of "ik ___ op", "wij ___ op" and "hij heeft/is ___". */
export interface PartsFrame {
	pastSingular: { answers: string[]; rest: string };
	pastPlural: { answers: string[]; rest: string };
	aux: string[];
	participle: { before: string; answer: string; after: string };
}

export function partsFrame(item: VerbItem): PartsFrame {
	const c = item.conjugation;
	const past = (form: string) => ({
		answers: form.split(' / ').map(finiteVerb),
		rest: finiteRest(form)
	});
	const p = participleParts(item.card, c);
	return {
		pastSingular: past(c.pastSingular),
		pastPlural: past(c.pastPlural),
		aux: perfectAuxiliary(c),
		participle: {
			before: p.words.slice(0, p.index).join(' '),
			answer: p.word,
			after: p.words.slice(p.index + 1).join(' ')
		}
	};
}

export interface PartsAnswer {
	pastSingular: string;
	pastPlural: string;
	aux: string | null;
	participle: string;
}

export interface PartsGrade {
	pastSingular: Grade;
	pastPlural: Grade;
	aux: Grade;
	participle: Grade;
}

export function gradeParts(item: VerbItem, answer: PartsAnswer): PartsGrade {
	const frame = partsFrame(item);
	const reg = regularized(item.card, item.conjugation);
	return {
		pastSingular: gradeForm(answer.pastSingular, frame.pastSingular.answers, [finiteVerb(reg.pastSingular)]),
		pastPlural: gradeForm(answer.pastPlural, frame.pastPlural.answers, [finiteVerb(reg.pastPlural)]),
		aux: answer.aux !== null && frame.aux.includes(answer.aux) ? 'correct' : 'wrong',
		participle: gradeForm(answer.participle, [frame.participle.answer], [reg.participle])
	};
}

/** The worst of the parts: any wrong part fails the verb. */
export function combinedGrade(grade: PartsGrade): Grade {
	const all = [grade.pastSingular, grade.pastPlural, grade.aux, grade.participle];
	if (all.includes('wrong')) return 'wrong';
	if (all.includes('almost')) return 'almost';
	return 'correct';
}

export function levelsOf(items: readonly VerbItem[]): Level[] {
	const set = new Set<Level>(items.map((i) => parseLevel(i.card.level)));
	return [...set].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b]);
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
