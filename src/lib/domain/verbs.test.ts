import { describe, expect, it } from 'vitest';
import { createNewMemory } from './fsrs';
import { addXpInState, createEmptyProgressState, MAX_XP_PER_DEVICE_PER_DAY } from './progress';
import type { Card, Conjugation, Deck, Memory } from './types';
import {
	comesBack,
	filterVerbs,
	formatInterval,
	isIrregular,
	MAX_NEW,
	newVerbs,
	nextInterval,
	parseVerbFilter,
	pickNext,
	participleDisplay,
	perfectForms,
	planSession,
	sessionSteps,
	stemVowel,
	verbFilterQuery,
	separableBase,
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
	wassen: 'was|wast|wast|wassen|wassen|wassen|waste|wasten|hebben|gewassen',
	afwassen: 'was af|wast af|wast af|wassen af|wassen af|wassen af|waste af|wasten af|hebben|afgewassen',
	staan: 'sta|staat|staat|staan|staan|staan|stond|stonden|hebben|gestaan',
	oversteken:
		'steek over|steekt over|steekt over|steken over|steken over|steken over|stak over|staken over|hebben/zijn|overgestoken',
	opstaan: 'sta op|staat op|staat op|staan op|staan op|staan op|stond op|stonden op|zijn|opgestaan',
	bakken: 'bak|bakt|bakt|bakken|bakken|bakken|bakte|bakten|hebben|gebakken',
	kopen: 'koop|koopt|koopt|kopen|kopen|kopen|kocht|kochten|hebben|gekocht',
	verkopen: 'verkoop|verkoopt|verkoopt|verkopen|verkopen|verkopen|verkocht|verkochten|hebben|verkocht',
	hebben: 'heb|hebt|heeft|hebben|hebben|hebben|had|hadden|hebben|gehad',
	'honger hebben':
		'heb honger|hebt honger|heeft honger|hebben honger|hebben honger|hebben honger|had honger|hadden honger|hebben|honger gehad',
	'houden van':
		'houd van|houdt van|houdt van|houden van|houden van|houden van|hield van|hielden van|hebben|gehouden van',
	beginnen: 'begin|begint|begint|beginnen|beginnen|beginnen|begon|begonnen|zijn|begonnen',
	zwemmen: 'zwem|zwemt|zwemt|zwemmen|zwemmen|zwemmen|zwom|zwommen|hebben/zijn|gezwommen',
	skiën: 'ski|skiet|skiet|skiën|skiën|skiën|skiede|skieden|hebben/zijn|geskied'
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

	it('drops multi-word phrases when their base verb is already in the list, keeping ones without a standalone base', () => {
		expect(
			verbItems([deck(['hebben', 'honger hebben', 'houden van'])]).map((i) => i.card.dutch)
		).toEqual(['hebben', 'houden van']);
	});

	it('drops separable compounds whose base verb is in the list, after it or before', () => {
		expect(
			verbItems([deck(['afwassen', 'wassen', 'opstaan', 'staan', 'verkopen', 'kopen'])]).map((i) => i.card.dutch)
		).toEqual(['wassen', 'staan', 'verkopen', 'kopen']);
	});

	it('keeps a separable compound without its base verb in the list', () => {
		expect(verbItems([deck(['oversteken', 'afwassen'])]).map((i) => i.card.dutch)).toEqual([
			'oversteken',
			'afwassen'
		]);
	});

	it('finds the base of separable compounds only', () => {
		const base = (name: string) => separableBase(card(name), card(name).conjugation!);
		expect(base('afwassen')).toBe('wassen');
		expect(base('oversteken')).toBe('steken');
		expect(base('verkopen')).toBeNull();
		expect(base('houden van')).toBeNull();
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

	it('puts reviews first, then introduces new verbs in pairs before reviewing them', () => {
		const steps = sessionSteps(
			{ due: items.slice(0, 2), fresh: items.slice(2, 5), extra: [] },
			fixedRng
		);
		// 2 due reviews + (2 intro + 2 review) + (1 intro + 1 review) = 8 steps
		expect(steps).toHaveLength(8);
		expect(steps.slice(0, 2).map((s) => s.kind)).toEqual(['review', 'review']);
		expect(new Set(steps.slice(0, 2).map((s) => s.item))).toEqual(new Set(items.slice(0, 2)));
		expect(steps.slice(2).map((s) => `${s.kind}:${s.item.card.dutch}`)).toEqual([
			`intro:${items[2].card.dutch}`,
			`intro:${items[3].card.dutch}`,
			`review:${items[2].card.dutch}`,
			`review:${items[3].card.dutch}`,
			`intro:${items[4].card.dutch}`,
			`review:${items[4].card.dutch}`
		]);
	});

	it('picks a due learning card first, then the queue, then learning cards early', () => {
		const [a, b, c] = items;
		const stepA = { kind: 'review' as const, item: a };
		expect(pickNext([stepA], [{ item: b, due: now - 1 }], now)).toEqual({ from: 'learning', index: 0 });
		expect(pickNext([stepA], [{ item: b, due: now + 60_000 }], now)).toEqual({ from: 'queue', index: 0 });
		const learning = [
			{ item: b, due: now + 600_000 },
			{ item: c, due: now + 60_000 }
		];
		expect(pickNext([], learning, now)).toEqual({ from: 'learning', index: 1 });
		expect(pickNext([], [], now)).toBeNull();
	});

	it('brings a card back in the session until it leaves the learning steps', () => {
		expect(comesBack(createNewMemory())).toBe(true);
		expect(comesBack(memory(now + day, 5))).toBe(false);
	});
});

describe('rating buttons', () => {
	const now = Date.UTC(2026, 10, 30, 12);

	it('shows the learning steps for a new card, as Anki does', () => {
		const fresh = createNewMemory();
		expect(formatInterval(nextInterval(fresh, 1, now))).toBe('1m');
		expect(formatInterval(nextInterval(fresh, 3, now))).toBe('10m');
		expect(nextInterval(fresh, 4, now)).toBeGreaterThan(86_400_000);
	});

	it('rounds intervals to one unit', () => {
		expect(formatInterval(30_000)).toBe('1m');
		expect(formatInterval(3 * 3_600_000)).toBe('3h');
		expect(formatInterval(4 * 86_400_000)).toBe('4d');
		expect(formatInterval(65 * 86_400_000)).toBe('2mo');
		expect(formatInterval(548 * 86_400_000)).toBe('1.5y');
	});

	it('moves up a unit when rounding reaches the next one', () => {
		expect(formatInterval(59.6 * 60_000)).toBe('1h');
		expect(formatInterval(23.6 * 3_600_000)).toBe('1d');
		expect(formatInterval(29.6 * 86_400_000)).toBe('1mo');
		expect(formatInterval(359 * 86_400_000)).toBe('1y');
	});
});

describe('card back', () => {
	it('lists the perfect with every auxiliary the verb takes', () => {
		expect(perfectForms(item('lezen').conjugation)).toEqual(['heeft gelezen']);
		expect(perfectForms(item('zwemmen').conjugation)).toEqual(['heeft gezwommen', 'is gezwommen']);
	});

	it('omits default hebben in principal-parts display and shows zijn when applicable', () => {
		expect(participleDisplay(item('lezen').conjugation)).toEqual({ aux: null, participle: 'gelezen' });
		expect(participleDisplay(item('opstaan').conjugation)).toEqual({ aux: 'is', participle: 'opgestaan' });
		expect(participleDisplay(item('zwemmen').conjugation)).toEqual({
			aux: 'heeft / is',
			participle: 'gezwommen'
		});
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
