import { describe, expect, it } from 'vitest';
import { addXpInState, createEmptyProgressState, MAX_XP_PER_DEVICE_PER_DAY } from './progress';
import type { Card, Conjugation, Deck, Memory } from './types';
import {
	buildVerbSession,
	filterVerbs,
	parseVerbFilter,
	verbFilterQuery,
	chooseAux,
	choosePast,
	choosePerfect,
	combinedGrade,
	gradeForm,
	gradeParts,
	isIrregular,
	MAX_NEW,
	newVerbs,
	partsFrame,
	planSession,
	regularized,
	sentenceText,
	stemVowel,
	verbItems,
	vowelPattern,
	type VerbItem
} from './verbs';

// Rows as in seeds/conjugations.tsv: present ik jij hij wij jullie zij, past sg/pl, aux, participle.
function conj(row: string): Conjugation {
	const [ik, jij, hij, wij, jullie, zij, pastSingular, pastPlural, auxiliary, participle] =
		row.split('|');
	return {
		present: { ik, jij, hij, wij, jullie, zij },
		pastSingular,
		pastPlural,
		auxiliary: auxiliary as Conjugation['auxiliary'],
		participle
	};
}

const ROWS: Record<string, string> = {
	koken: 'kook|kookt|kookt|koken|koken|koken|kookte|kookten|hebben|gekookt',
	douchen: 'douche|doucht|doucht|douchen|douchen|douchen|douchte|douchten|hebben|gedoucht',
	'zich zorgen maken':
		'maak me zorgen|maakt je zorgen|maakt zich zorgen|maken ons zorgen|maken je zorgen|maken zich zorgen|maakte me zorgen|maakten ons zorgen|hebben|zich zorgen gemaakt',
	lezen: 'lees|leest|leest|lezen|lezen|lezen|las|lazen|hebben|gelezen',
	schrijven: 'schrijf|schrijft|schrijft|schrijven|schrijven|schrijven|schreef|schreven|hebben|geschreven',
	kijken: 'kijk|kijkt|kijkt|kijken|kijken|kijken|keek|keken|hebben|gekeken',
	opstaan: 'sta op|staat op|staat op|staan op|staan op|staan op|stond op|stonden op|zijn|opgestaan',
	bakken: 'bak|bakt|bakt|bakken|bakken|bakken|bakte|bakten|hebben|gebakken',
	kopen: 'koop|koopt|koopt|kopen|kopen|kopen|kocht|kochten|hebben|gekocht',
	verkopen: 'verkoop|verkoopt|verkoopt|verkopen|verkopen|verkopen|verkocht|verkochten|hebben|verkocht',
	'honger hebben':
		'heb honger|hebt honger|heeft honger|hebben honger|hebben honger|hebben honger|had honger|hadden honger|hebben|honger gehad',
	'houden van':
		'houd van|houdt van|houdt van|houden van|houden van|houden van|hield van|hielden van|hebben|gehouden van',
	'zich scheren':
		'scheer me|scheert je|scheert zich|scheren ons|scheren je|scheren zich|schoor me|schoren ons|hebben|zich geschoren',
	beginnen: 'begin|begint|begint|beginnen|beginnen|beginnen|begon|begonnen|zijn|begonnen',
	zwemmen: 'zwem|zwemt|zwemt|zwemmen|zwemmen|zwemmen|zwom|zwommen|hebben/zijn|gezwommen',
	skiën: 'ski|skiet|skiet|skiën|skiën|skiën|skiede|skieden|hebben/zijn|geskied',
	genezen: 'genees|geneest|geneest|genezen|genezen|genezen|genas|genazen|hebben/zijn|genezen',
	geven: 'geef|geeft|geeft|geven|geven|geven|gaf|gaven|hebben|gegeven'
};

function card(dutch: string, level: Card['level'] = 'A1'): Card {
	return {
		id: `id-${dutch}`,
		dutch,
		ipa: '',
		translation: { en: dutch },
		level,
		conjugation: conj(ROWS[dutch])
	};
}

function item(dutch: string): VerbItem {
	return verbItems([deck([dutch])])[0];
}

function deck(names: string[]): Deck {
	return { id: 'd', slug: 'verbs', categoryId: 'c', name: { en: 'Verbs' }, cards: names.map((n) => card(n)) };
}

const fixedRng = () => 0.25;

describe('isIrregular', () => {
	it('passes weak verbs, separable, reflexive and loanword ones included', () => {
		for (const name of ['koken', 'douchen', 'zich zorgen maken']) {
			const c = card(name);
			expect(isIrregular(c, c.conjugation!), name).toBe(false);
		}
	});

	it('catches a strong past, a strong participle or a mixed verb', () => {
		for (const name of ['lezen', 'opstaan', 'bakken', 'kopen', 'honger hebben', 'houden van']) {
			const c = card(name);
			expect(isIrregular(c, c.conjugation!), name).toBe(true);
		}
	});

	it('passes a weak verb on -ën', () => {
		const c = card('skiën');
		expect(isIrregular(c, c.conjugation!)).toBe(false);
	});

	it('leaves regular verbs out of verbItems', () => {
		expect(verbItems([deck(['koken', 'lezen', 'douchen'])]).map((i) => i.card.dutch)).toEqual(['lezen']);
	});
});

describe('vowel patterns', () => {
	it('spells an open syllable as a long vowel', () => {
		expect(stemVowel('lezen')).toBe('ee');
		expect(stemVowel('geschreven')).toBe('ee');
		expect(stemVowel('drinken')).toBe('i');
		expect(stemVowel('gegaan')).toBe('aa');
		expect(stemVowel('las')).toBe('a');
	});

	it('reads -n after a vowel and a weak past', () => {
		expect(stemVowel('doen')).toBe('oe');
		expect(stemVowel('zien')).toBe('ie');
		expect(stemVowel('verdween')).toBe('ee');
		expect(stemVowel('bakte')).toBe('a');
		expect(stemVowel('laadde')).toBe('aa');
	});

	it('finds the textbook groups', () => {
		const p = (name: string) => {
			const c = card(name);
			return vowelPattern(c, c.conjugation!);
		};
		expect(p('schrijven')).toBe('ij · ee · ee');
		expect(p('lezen')).toBe('ee · a · ee');
		expect(p('opstaan')).toBe('aa · o · aa');
		expect(p('beginnen')).toBe('i · o · o');
		expect(p('houden van')).toBe('ou · ie · ou');
	});
});

describe('regularized forms', () => {
	it("follows 't kofschip on the infinitive, so z and v give -de", () => {
		const c = card('lezen');
		expect(regularized(c, c.conjugation!)).toEqual({
			pastSingular: 'leesde',
			pastPlural: 'leesden',
			participle: 'geleesd'
		});
		const k = card('kopen');
		expect(regularized(k, k.conjugation!).participle).toBe('gekoopt');
	});

	it('keeps a particle in front and leaves ge- off where the verb has none', () => {
		const s = card('opstaan');
		expect(regularized(s, s.conjugation!).participle).toBe('opgestad');
		const v = card('verkopen');
		expect(regularized(v, v.conjugation!).participle).toBe('verkoopt');
	});

	it("doesn't take a verb's own ge- for the prefix", () => {
		const g = card('genezen');
		expect(regularized(g, g.conjugation!).participle).toBe('geneesd');
		const v = card('geven');
		expect(regularized(v, v.conjugation!).participle).toBe('gegeefd');
	});
});

describe('sentence frames', () => {
	it('puts a separable particle and a reflexive pronoun after the subject', () => {
		const past = choosePast(item('opstaan'), false, fixedRng);
		expect(past.type === 'choosePast' && sentenceText(past)).toBe('Gisteren ___ ik op.');
		const plural = choosePast(item('zich scheren'), true, fixedRng);
		expect(plural.type === 'choosePast' && sentenceText(plural, plural.answer)).toBe(
			'Gisteren schoren wij ons.'
		);
	});

	it('blanks only the participle in the perfect', () => {
		const k = choosePerfect(item('honger hebben'), fixedRng);
		expect(k.type === 'choosePerfect' && sentenceText(k)).toBe('Hij heeft honger ___.');
		const z = choosePerfect(item('zich scheren'), fixedRng);
		expect(z.type === 'choosePerfect' && sentenceText(z, z.answer)).toBe('Hij heeft zich geschoren.');
	});

	it('leaves a preposition open instead of ending the sentence on it', () => {
		const k = choosePast(item('houden van'), false, fixedRng);
		expect(k.type === 'choosePast' && sentenceText(k, k.answer)).toBe('Gisteren hield ik van …');
	});

	it('offers the regular form and the other number as wrong options', () => {
		const k = choosePast(item('lezen'), false, fixedRng);
		expect(k.type === 'choosePast' && [...k.options].sort()).toEqual(['las', 'lazen', 'leesde']);
		const p = choosePerfect(item('schrijven'), fixedRng);
		expect(p.type === 'choosePerfect' && p.options).toHaveLength(3);
		expect(p.type === 'choosePerfect' && p.options).toContain('geschrijfd');
	});

	it("gives a mixed verb's weak past no made-up options", () => {
		const p = choosePerfect(item('bakken'), fixedRng);
		expect(p.type === 'choosePerfect' && p.options).not.toContain('gebakteen');
		const session = buildVerbSession({ due: [], fresh: [item('bakken')], extra: [] }, () => null, fixedRng);
		expect(session.map((e) => e.kind.type)).not.toContain('choosePast');
	});

	it('skips the auxiliary question for a verb that takes either', () => {
		expect(chooseAux(item('zwemmen'), fixedRng)).toBeNull();
		const k = chooseAux(item('opstaan'), fixedRng);
		expect(k?.type === 'chooseAux' && k.answer).toBe('is');
	});
});

describe('grading', () => {
	it('allows a typo but never the regular form', () => {
		expect(gradeForm('schreef', ['schreef'])).toBe('correct');
		expect(gradeForm('schreeef', ['schreef'])).toBe('almost');
		expect(gradeForm('las', ['las'])).toBe('correct');
		expect(gradeForm('lss', ['las'])).toBe('wrong');
		expect(gradeForm('gekoopt', ['gekocht'], ['gekoopt'])).toBe('wrong');
	});

	it('asks only for the verb, with the rest of the sentence around the gaps', () => {
		expect(partsFrame(item('honger hebben'))).toEqual({
			pastSingular: { answers: ['had'], rest: 'honger' },
			pastPlural: { answers: ['hadden'], rest: 'honger' },
			aux: ['heeft'],
			participle: { before: 'honger', answer: 'gehad', after: '' }
		});
		expect(partsFrame(item('houden van')).participle).toEqual({ before: '', answer: 'gehouden', after: 'van' });
	});

	it('grades every part and fails the verb on any wrong one', () => {
		const lezen = item('lezen');
		const right = gradeParts(lezen, { pastSingular: 'las', pastPlural: 'lazen', aux: 'heeft', participle: 'gelezen' });
		expect(combinedGrade(right)).toBe('correct');
		const wrongAux = gradeParts(lezen, { pastSingular: 'las', pastPlural: 'lazen', aux: 'is', participle: 'gelezen' });
		expect(wrongAux.aux).toBe('wrong');
		expect(combinedGrade(wrongAux)).toBe('wrong');
		const regular = gradeParts(item('opstaan'), { pastSingular: 'stade', pastPlural: 'stonden', aux: 'is', participle: 'opgestaan' });
		expect(regular.pastSingular).toBe('wrong');
	});

	it('accepts either auxiliary when the verb takes both', () => {
		const z = item('zwemmen');
		for (const aux of ['heeft', 'is']) {
			expect(gradeParts(z, { pastSingular: 'zwom', pastPlural: 'zwommen', aux, participle: 'gezwommen' }).aux).toBe('correct');
		}
	});
});

describe('sessions', () => {
	const now = Date.UTC(2026, 10, 30, 12);
	const day = 86_400_000;
	const memory = (due: number, stability: number): Memory => ({
		state: 'review',
		step: null,
		stability,
		difficulty: 5,
		due,
		lastReview: due - day
	});
	const names = ['lezen', 'schrijven', 'opstaan', 'bakken', 'kopen', 'verkopen', 'beginnen'];
	const items = verbItems([deck(names)]);

	it('takes due verbs and a few new ones', () => {
		const memories = new Map([
			['id-lezen', memory(now - day, 5)],
			['id-schrijven', memory(now + day, 5)]
		]);
		const plan = planSession(items, memories, () => 0.5, now);
		expect(plan.due.map((i) => i.card.dutch)).toEqual(['lezen']);
		expect(plan.fresh).toHaveLength(Math.min(MAX_NEW, names.length - 2));
		expect(plan.extra).toEqual([]);
	});

	it('falls back to the weakest verbs when nothing is due or new', () => {
		const memories = new Map(items.map((i, n) => [i.card.id, memory(now + day, 5 + n)]));
		const r = (m: Memory) => m.stability! / 100;
		const plan = planSession(items, memories, r, now);
		expect(plan.due).toEqual([]);
		expect(plan.fresh).toEqual([]);
		expect(plan.extra[0].card.dutch).toBe('lezen');
	});

	it('brings in new verbs that share the first one\'s vowel change', () => {
		const fresh = verbItems([deck(['schrijven', 'lezen', 'beginnen', 'kijken', 'kopen', 'verkopen'])]);
		expect(newVerbs(fresh, 3).map((i) => i.card.dutch)).toEqual(['schrijven', 'kijken', 'lezen']);
		const start = fresh.find((i) => i.card.dutch === 'kopen')!;
		const rest = fresh.filter((i) => i !== start);
		expect(newVerbs([start, ...rest], 2).map((i) => i.card.dutch)).toEqual(['kopen', 'verkopen']);
	});

	it('introduces a new verb before quizzing it, then quizzes it twice', () => {
		const session = buildVerbSession({ due: [], fresh: [items[0]], extra: [] }, () => null, fixedRng);
		expect(session.map((e) => e.kind.type)[0]).toBe('study');
		expect(session.filter((e) => e.kind.type !== 'study')).toHaveLength(2);
	});

	it('types the forms of a verb once it is stable', () => {
		const session = buildVerbSession({ due: [items[0]], fresh: [], extra: [] }, () => 10, fixedRng);
		expect(session.map((e) => e.kind.type)).toEqual(['typeParts']);
	});
});

describe('addXpInState', () => {
	it("adds to today's row for the device and caps it", () => {
		const now = new Date(2026, 10, 30, 9);
		let state = addXpInState(createEmptyProgressState(), 'dev', 10, now);
		state = addXpInState(state, 'dev', 5, now);
		expect(state.xpDays).toEqual([{ date: '2026-11-30', deviceId: 'dev', xp: 15 }]);
		state = addXpInState(state, 'dev', MAX_XP_PER_DEVICE_PER_DAY, now);
		expect(state.xpDays[0].xp).toBe(MAX_XP_PER_DEVICE_PER_DAY);
	});
});

describe('filters', () => {
	const items = verbItems([
		{ ...deck(['lezen', 'opstaan']), cards: [card('lezen', 'A1'), card('opstaan', 'A2')] }
	]);

	it('round-trips through the query string', () => {
		const filter = { level: 'A2' as const, mistakesOnly: true };
		expect(parseVerbFilter(new URLSearchParams(verbFilterQuery(filter)))).toEqual(filter);
		expect(verbFilterQuery({ level: null, mistakesOnly: false })).toBe('');
	});

	it('filters by level and mistakes', () => {
		const none = new Set<string>();
		const byLevel = filterVerbs(items, { level: 'A2', mistakesOnly: false }, none);
		expect(byLevel.map((i) => i.card.dutch)).toEqual(['opstaan']);
		const mistakes = filterVerbs(items, { level: null, mistakesOnly: true }, new Set(['id-lezen']));
		expect(mistakes.map((i) => i.card.dutch)).toEqual(['lezen']);
	});
});
