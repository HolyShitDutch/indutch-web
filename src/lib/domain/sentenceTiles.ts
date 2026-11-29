import { normalizeDutch } from './grader';
import type { Grade } from './types';

const EDGE_PUNCTUATION = /^[.,!?;:…"\u201C\u201D\u201E()]+|[.,!?;:…"\u201C\u201D\u201E()]+$/g;

/**
 * Splits a Dutch sentence into word tiles:
 * - split on whitespace
 * - trim edge chars: . , ! ? ; : … " “ ” „ ( ) (not apostrophes, single curly quotes, hyphens)
 * - drop empties
 * - lowercase the WHOLE first word only
 */
export function sentenceWords(sentence: string): string[] {
	const words = sentence
		.split(/\s+/)
		.map((token) => token.replace(EDGE_PUNCTUATION, ''))
		.filter((token) => token.length > 0);

	if (words.length > 0) {
		words[0] = words[0].toLowerCase();
	}
	return words;
}

function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

/**
 * Scrambles sentence tiles so they never match the normalized solution order
 * (unless all tiles normalize to the same string).
 */
export function scrambledTiles(words: readonly string[], rng: () => number = Math.random): string[] {
	const solution = words.map(normalizeDutch);
	if (new Set(solution).size <= 1) {
		return [...words];
	}
	let tiles = shuffleArray(words, rng);
	let attempts = 0;
	while (
		attempts < 50 &&
		tiles.every((t, idx) => normalizeDutch(t) === solution[idx])
	) {
		tiles = shuffleArray(words, rng);
		attempts++;
	}
	if (tiles.every((t, idx) => normalizeDutch(t) === solution[idx]) && tiles.length >= 2) {
		// Deterministic fallback swap if RNG got extraordinarily unlucky
		const swapIdx = tiles.findIndex((t) => normalizeDutch(t) !== solution[0]);
		if (swapIdx > 0) {
			[tiles[0], tiles[swapIdx]] = [tiles[swapIdx], tiles[0]];
		}
	}
	return tiles;
}

/**
 * Grades placed sentence tiles against the solution words.
 * - normalized equal -> correct (duplicates interchangeable)
 * - different lengths -> wrong
 * - exactly two differing positions i, j with a[i] == t[j] and a[j] == t[i] -> almost
 * - else wrong
 */
export function gradeSentenceTiles(placed: readonly string[], solution: readonly string[]): Grade {
	const a = placed.map(normalizeDutch);
	const t = solution.map(normalizeDutch);

	if (a.length !== t.length) return 'wrong';

	const diffs: number[] = [];
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== t[i]) diffs.push(i);
	}

	if (diffs.length === 0) return 'correct';
	if (diffs.length === 2) {
		const [i, j] = diffs;
		if (a[i] === t[j] && a[j] === t[i]) return 'almost';
	}
	return 'wrong';
}
