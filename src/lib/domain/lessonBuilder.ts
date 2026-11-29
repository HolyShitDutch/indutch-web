import { scrambledTiles, sentenceWords } from './sentenceTiles';
import {
	isSentence,
	RatingValue,
	resolveText,
	type Card,
	type Deck,
	type Exercise,
	type ExerciseKind,
	type Grade,
	type Language,
	type Rating
} from './types';

export const MAX_REVIEWS = 10;
export const MAX_NEW_CARDS = 5;
export const MAX_NEW_IN_FLIGHT = 2;
export const NEW_WORD_GAPS: readonly number[] = [2, 3];
export const TYPING_STABILITY = 3.0;
export const PAIRS_PER_MATCH = 5;
export const RETRY_GAP = 3;

export function isGradedExercise(exercise: Exercise): boolean {
	return exercise.kind.type !== 'introduce' && exercise.kind.type !== 'matchPairs';
}

export function isFavoritableExercise(exercise: Exercise): boolean {
	return exercise.kind.type !== 'matchPairs';
}

export function spokenCardsOf(exercise: Exercise): Card[] {
	if (exercise.kind.type === 'matchPairs') return exercise.kind.pairs;
	return [exercise.card];
}

export function gradeToRating(grade: Grade): Rating {
	switch (grade) {
		case 'correct':
			return RatingValue.Good;
		case 'almost':
			return RatingValue.Hard;
		case 'wrong':
			return RatingValue.Again;
	}
}

export function retryPosition(index: number, size: number): number {
	return Math.min(index + RETRY_GAP, size);
}

function makeUuid(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
		const r = (Math.random() * 16) | 0;
		const v = c === 'x' ? r : (r & 0x3) | 0x8;
		return v.toString(16);
	});
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
	const arr = [...items];
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

function makeOptions(answer: string, pool: readonly string[], rng: () => number): string[] {
	const uniqueOthers = Array.from(new Set(pool)).filter((x) => x !== answer && x.length > 0);
	const distractors = shuffle(uniqueOthers, rng).slice(0, 3);
	return shuffle([answer, ...distractors], rng);
}

function cardDeckLookup(decks: readonly Deck[]): Map<string, Deck> {
	const map = new Map<string, Deck>();
	for (const deck of decks) {
		for (const card of deck.cards) {
			if (!map.has(card.id)) {
				map.set(card.id, deck);
			}
		}
	}
	return map;
}

function syntheticDeckFor(card: Card): Deck {
	return {
		id: `synthetic-${card.id}`,
		slug: 'synthetic',
		categoryId: 'synthetic',
		name: { en: '' },
		cards: [card]
	};
}

function chooseTranslationKind(
	card: Card,
	deck: Deck,
	lang: Language,
	rng: () => number
): ExerciseKind {
	const answer = resolveText(card.translation, lang);
	const pool = deck.cards.map((c) => resolveText(c.translation, lang));
	return { type: 'chooseTranslation', options: makeOptions(answer, pool, rng), answer };
}

function chooseDutchKind(card: Card, deck: Deck, rng: () => number): ExerciseKind {
	const answer = card.dutch;
	const pool = deck.cards.map((c) => c.dutch);
	return { type: 'chooseDutch', options: makeOptions(answer, pool, rng), answer };
}

function listenKind(card: Card, deck: Deck, lang: Language, rng: () => number): ExerciseKind {
	const answer = resolveText(card.translation, lang);
	const pool = deck.cards.map((c) => resolveText(c.translation, lang));
	return { type: 'listen', options: makeOptions(answer, pool, rng), answer };
}

function buildSentenceKind(card: Card, rng: () => number): ExerciseKind {
	const solution = sentenceWords(card.dutch);
	const tiles = scrambledTiles(solution, rng);
	return { type: 'buildSentence', tiles, solution };
}

function reviewQuizKind(
	card: Card,
	deck: Deck,
	stability: number | null,
	lang: Language,
	rng: () => number
): ExerciseKind {
	if (stability !== null && stability >= TYPING_STABILITY) {
		return isSentence(card) ? buildSentenceKind(card, rng) : { type: 'typeDutch' };
	}
	const pick = Math.floor(rng() * 3);
	if (pick === 0) return chooseTranslationKind(card, deck, lang, rng);
	if (pick === 1) return chooseDutchKind(card, deck, rng);
	return listenKind(card, deck, lang, rng);
}

function newWordQuizKind(
	card: Card,
	deck: Deck,
	quizIndex: number,
	lang: Language,
	rng: () => number
): ExerciseKind {
	if (quizIndex === 0) {
		return chooseTranslationKind(card, deck, lang, rng);
	}
	const candidates: (() => ExerciseKind)[] = [
		() => chooseDutchKind(card, deck, rng),
		() => listenKind(card, deck, lang, rng)
	];
	if (isSentence(card)) {
		candidates.push(() => buildSentenceKind(card, rng));
	}
	const pick = Math.floor(rng() * candidates.length);
	return candidates[pick]();
}

function insertMatch(lesson: Exercise[], rng: () => number): void {
	const position = Math.floor((lesson.length * 2) / 3);
	const seen = new Set<string>();
	const candidates: Card[] = [];

	for (let i = 0; i < position; i++) {
		const card = lesson[i].card;
		if (!seen.has(card.id) && !isSentence(card)) {
			seen.add(card.id);
			candidates.push(card);
		}
	}

	if (candidates.length < 4) return;

	const pairs = shuffle(candidates, rng).slice(0, PAIRS_PER_MATCH);
	const dutchColumn = shuffle(pairs, rng);
	const translationColumn = shuffle(pairs, rng);

	lesson.splice(position, 0, {
		id: makeUuid(),
		card: pairs[0],
		kind: {
			type: 'matchPairs',
			pairs,
			dutchColumn,
			translationColumn
		},
		isRetry: false
	});
}

export interface BuildLessonOptions {
	reviews: readonly Card[];
	newCards: readonly Card[];
	decks: readonly Deck[];
	stabilityOf: (card: Card) => number | null;
	translationLanguage: Language;
	rng?: () => number;
}

export function buildLesson({
	reviews,
	newCards,
	decks,
	stabilityOf,
	translationLanguage,
	rng = Math.random
}: BuildLessonOptions): Exercise[] {
	const deckMap = cardDeckLookup(decks);
	const deckOf = (card: Card) => deckMap.get(card.id) ?? syntheticDeckFor(card);

	const reviewQueue: Exercise[] = shuffle(reviews.slice(0, MAX_REVIEWS), rng).map((card) => ({
		id: makeUuid(),
		card,
		kind: reviewQuizKind(card, deckOf(card), stabilityOf(card), translationLanguage, rng),
		isRetry: false
	}));

	const newQueue: Card[] = shuffle(newCards.slice(0, MAX_NEW_CARDS), rng);

	interface LearningEntry {
		card: Card;
		quiz: number;
		notBefore: number;
	}
	const learning: LearningEntry[] = [];
	const lesson: Exercise[] = [];

	while (reviewQueue.length > 0 || newQueue.length > 0 || learning.length > 0) {
		const position = lesson.length;

		// 1. Due learning entry (smallest notBefore, ties -> lowest index)
		let readyIdx = -1;
		for (let i = 0; i < learning.length; i++) {
			if (learning[i].notBefore <= position) {
				if (readyIdx === -1 || learning[i].notBefore < learning[readyIdx].notBefore) {
					readyIdx = i;
				}
			}
		}

		if (readyIdx !== -1) {
			const [entry] = learning.splice(readyIdx, 1);
			lesson.push({
				id: makeUuid(),
				card: entry.card,
				kind: newWordQuizKind(entry.card, deckOf(entry.card), entry.quiz, translationLanguage, rng),
				isRetry: false
			});
			const nextQuiz = entry.quiz + 1;
			if (nextQuiz < NEW_WORD_GAPS.length) {
				learning.push({
					card: entry.card,
					quiz: nextQuiz,
					notBefore: position + 1 + NEW_WORD_GAPS[nextQuiz]
				});
			}
			continue;
		}

		// 2. Introduce a new word if room in flight and (position > 0 or no reviews)
		if (
			newQueue.length > 0 &&
			learning.length < MAX_NEW_IN_FLIGHT &&
			(position > 0 || reviewQueue.length === 0)
		) {
			const card = newQueue.shift()!;
			lesson.push({
				id: makeUuid(),
				card,
				kind: { type: 'introduce' },
				isRetry: false
			});
			learning.push({
				card,
				quiz: 0,
				notBefore: position + 1 + NEW_WORD_GAPS[0]
			});
			continue;
		}

		// 3. Pop next review
		if (reviewQueue.length > 0) {
			lesson.push(reviewQueue.shift()!);
			continue;
		}

		// 4. Ask early: pull smallest notBefore entry to current position
		if (learning.length > 0) {
			let earliestIdx = 0;
			for (let i = 1; i < learning.length; i++) {
				if (learning[i].notBefore < learning[earliestIdx].notBefore) {
					earliestIdx = i;
				}
			}
			learning[earliestIdx].notBefore = position;
			continue;
		}

		// 5. Defensive fallback
		if (newQueue.length > 0) {
			const card = newQueue.shift()!;
			lesson.push({
				id: makeUuid(),
				card,
				kind: { type: 'introduce' },
				isRetry: false
			});
			learning.push({
				card,
				quiz: 0,
				notBefore: position + 1 + NEW_WORD_GAPS[0]
			});
		}
	}

	insertMatch(lesson, rng);
	return lesson;
}

export function retryExercise(
	card: Card,
	decks: readonly Deck[],
	rng: () => number = Math.random
): Exercise {
	const deck = cardDeckLookup(decks).get(card.id) ?? syntheticDeckFor(card);
	return {
		id: makeUuid(),
		card,
		kind: chooseDutchKind(card, deck, rng),
		isRetry: true
	};
}

/**
 * Removes future quizzes for `card` after `afterIndex` while keeping:
 * - all exercises at index <= afterIndex
 * - all exercises for other cards
 * - every matchPairs exercise
 */
export function droppingFutureQuizzes(
	card: Card,
	exercises: readonly Exercise[],
	afterIndex: number
): Exercise[] {
	return exercises.filter((ex, idx) => {
		if (idx <= afterIndex) return true;
		if (ex.kind.type === 'matchPairs') return true;
		return ex.card.id !== card.id;
	});
}

// --- Auto-Advance helpers ---

export const AUTO_ADVANCE_CHIME_DELAY_MS = 400;
export const AUTO_ADVANCE_AFTER_WORD_MS = 400;

export interface AutoAdvanceCountdown {
	startMs: number;
	durationMs: number;
	startFraction: number;
}

export function autoAdvanceApplies(
	enabled: boolean,
	exercise: Exercise,
	grade: Grade | null,
	interrupted: boolean
): boolean {
	return enabled && isGradedExercise(exercise) && grade === 'correct' && !interrupted;
}

export function createAutoAdvanceCountdown(
	startMs: number,
	clipDurationMs: number
): AutoAdvanceCountdown {
	return {
		startMs,
		durationMs: Math.max(0, clipDurationMs) + AUTO_ADVANCE_AFTER_WORD_MS,
		startFraction: 0
	};
}

export function countdownFraction(countdown: AutoAdvanceCountdown, nowMs: number): number {
	if (countdown.durationMs <= 0) return 1;
	const elapsed = nowMs - countdown.startMs;
	const raw =
		countdown.startFraction + (1 - countdown.startFraction) * (elapsed / countdown.durationMs);
	return Math.min(1, Math.max(countdown.startFraction, raw));
}

export function extendAutoAdvanceCountdown(
	countdown: AutoAdvanceCountdown,
	nowMs: number,
	clipDurationMs: number
): AutoAdvanceCountdown {
	const currentEnd = countdown.startMs + countdown.durationMs;
	const candidateEnd = nowMs + Math.max(0, clipDurationMs) + AUTO_ADVANCE_AFTER_WORD_MS;
	if (candidateEnd <= currentEnd) return countdown;
	return {
		startMs: nowMs,
		durationMs: candidateEnd - nowMs,
		startFraction: countdownFraction(countdown, nowMs)
	};
}
