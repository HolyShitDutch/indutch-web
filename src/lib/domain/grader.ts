import type { Grade } from './types';

/**
 * Normalizes Dutch text for grading:
 * NFD -> strip combining marks (\p{Mn}) -> lowercase -> remove Unicode punctuation (\p{P}) -> collapse whitespace + trim.
 */
export function normalizeDutch(input: string): string {
	return input
		.normalize('NFD')
		.replace(/\p{Mn}/gu, '')
		.toLowerCase()
		.replace(/\p{P}/gu, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Strips one leading Dutch article ("de ", "het ", "een " in that order).
 */
export function stripArticle(normalized: string): string {
	for (const article of ['de ', 'het ', 'een ']) {
		if (normalized.startsWith(article)) {
			return normalized.slice(article.length);
		}
	}
	return normalized;
}

/**
 * Standard Levenshtein edit distance over Unicode code points.
 */
export function levenshtein(a: string, b: string): number {
	const sa = Array.from(a);
	const sb = Array.from(b);
	const m = sa.length;
	const n = sb.length;
	if (m === 0) return n;
	if (n === 0) return m;

	let prev = new Array<number>(n + 1);
	let curr = new Array<number>(n + 1);
	for (let j = 0; j <= n; j++) prev[j] = j;

	for (let i = 1; i <= m; i++) {
		curr[0] = i;
		for (let j = 1; j <= n; j++) {
			const cost = sa[i - 1] === sb[j - 1] ? 0 : 1;
			curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
		}
		[prev, curr] = [curr, prev];
	}
	return prev[n];
}

/**
 * Grades a typed Dutch answer against the expected Dutch string.
 */
export function gradeTyped(typed: string, expected: string): Grade {
	const answer = normalizeDutch(typed);
	const target = normalizeDutch(expected);

	if (answer === target) return 'correct';
	if (answer.length === 0) return 'wrong';
	if (stripArticle(answer) === stripArticle(target)) return 'almost';
	if (Array.from(target).length >= 4 && levenshtein(answer, target) <= 1) return 'almost';
	return 'wrong';
}
