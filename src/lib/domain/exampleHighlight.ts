export interface HighlightSegment {
	text: string;
	highlighted: boolean;
}

function foldForMatch(s: string): string {
	return s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
}

function trimPunctuation(s: string): string {
	return s.replace(/^\p{P}+|\p{P}+$/gu, '');
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

/**
 * Candidate stems for Dutch inflection:
 * werken -> werk, koken -> kook, bakken -> bak, leven -> leef, lezen -> lees, doen -> doe, gaan -> ga.
 */
export function stemsOf(word: string): string[] {
	const stems: string[] = [word];
	const lower = word.toLowerCase();
	if (lower.length < 4 || (!lower.endsWith('en') && !lower.endsWith('an'))) {
		return stems;
	}

	stems.push(word.slice(0, -1)); // doen -> doe, zien -> zie
	let stem = word.slice(0, -2); // werken -> werk, gaan -> ga
	if (stem.length < 2) return stems;
	stems.push(stem);

	const chars = Array.from(stem.toLowerCase());
	if (
		chars.length >= 2 &&
		chars[chars.length - 1] === chars[chars.length - 2] &&
		!VOWELS.has(chars[chars.length - 1])
	) {
		stems.push(stem.slice(0, -1)); // bakken -> bak, zitten -> zit
	}

	if (stem.toLowerCase().endsWith('v')) {
		stem = stem.slice(0, -1) + 'f'; // leven -> leef
	}
	if (stem.toLowerCase().endsWith('z')) {
		stem = stem.slice(0, -1) + 's'; // lezen -> lees
	}

	const c = Array.from(stem.toLowerCase());
	if (
		c.length >= 3 &&
		!VOWELS.has(c[c.length - 1]) &&
		VOWELS.has(c[c.length - 2]) &&
		!VOWELS.has(c[c.length - 3])
	) {
		const doubled = [...c];
		doubled.splice(c.length - 1, 0, c[c.length - 2]); // koken -> kook
		stems.push(doubled.join(''));
	}

	stems.push(stem);
	return stems;
}

/**
 * Finds the first case- and diacritic-insensitive occurrence of `needle` in `haystack`,
 * returning UTF-16 start/end indices in `haystack`.
 */
function findFoldedRange(haystack: string, needle: string): { start: number; end: number } | null {
	const foldedNeedle = foldForMatch(needle);
	if (!foldedNeedle) return null;

	// Build a mapping from folded characters back to original haystack indices
	let folded = '';
	const indexMap: number[] = [];
	for (let i = 0; i < haystack.length; i++) {
		const ch = haystack[i];
		const f = foldForMatch(ch);
		for (let k = 0; k < f.length; k++) {
			folded += f[k];
			indexMap.push(i);
		}
	}

	const matchPos = folded.indexOf(foldedNeedle);
	if (matchPos === -1) return null;

	const start = indexMap[matchPos];
	const lastIdx = indexMap[matchPos + foldedNeedle.length - 1];
	// Advance past any trailing combining marks belonging to the last matched character
	let end = lastIdx + 1;
	while (end < haystack.length && /\p{Mn}/u.test(haystack[end])) {
		end++;
	}
	return { start, end };
}

/**
 * Highlights `word` inside `sentence` following the exact rules from ExampleView.swift.
 */
export function highlightExample(word: string, sentence: string): HighlightSegment[] {
	const base = trimPunctuation(word.replace(/^(de|het|een|zich)\s+/i, ''));
	if (!base) return [{ text: sentence, highlighted: false }];

	const direct = findFoldedRange(sentence, base);
	if (direct) {
		const segments: HighlightSegment[] = [];
		if (direct.start > 0) {
			segments.push({ text: sentence.slice(0, direct.start), highlighted: false });
		}
		segments.push({ text: sentence.slice(direct.start, direct.end), highlighted: true });
		if (direct.end < sentence.length) {
			segments.push({ text: sentence.slice(direct.end), highlighted: false });
		}
		return segments;
	}

	// "honger hebben" -> look for "honger"
	const head = base.split(' ')[0] ?? base;
	const stems = stemsOf(head).map(foldForMatch);

	const tokens = sentence.split(' ');
	const segments: HighlightSegment[] = [];
	let matched = false;

	const pushSegment = (text: string, highlighted: boolean) => {
		if (!text) return;
		const last = segments[segments.length - 1];
		if (last && last.highlighted === highlighted) {
			last.text += text;
		} else {
			segments.push({ text, highlighted });
		}
	};

	for (let i = 0; i < tokens.length; i++) {
		if (i > 0) pushSegment(' ', false);
		const token = tokens[i];
		const letters = trimPunctuation(token);
		const foldedLetters = foldForMatch(letters);

		if (!matched && foldedLetters.length > 0 && stems.some((s) => foldedLetters.startsWith(s))) {
			matched = true;
			const coreStart = token.indexOf(letters);
			if (coreStart >= 0) {
				if (coreStart > 0) pushSegment(token.slice(0, coreStart), false);
				pushSegment(letters, true);
				if (coreStart + letters.length < token.length) {
					pushSegment(token.slice(coreStart + letters.length), false);
				}
			} else {
				pushSegment(token, true);
			}
		} else {
			pushSegment(token, false);
		}
	}

	return segments.length > 0 ? segments : [{ text: sentence, highlighted: false }];
}
