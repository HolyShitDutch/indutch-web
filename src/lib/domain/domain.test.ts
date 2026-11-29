import { describe, expect, it } from 'vitest';
import { createNewMemory, replayMemories, review } from './fsrs';
import { gradeTyped } from './grader';
import { gradeSentenceTiles, scrambledTiles, sentenceWords } from './sentenceTiles';
import { highlightExample } from './exampleHighlight';
import {
	buildLesson,
	droppingFutureQuizzes,
	isGradedExercise,
	retryExercise,
	retryPosition
} from './lessonBuilder';
import {
	homeDeck,
	nextNewWords,
	studyEverything,
	unfinishedDecks,
	unitLesson
} from './selection';
import {
	addStudySecondsInState,
	computeStudyStats,
	createEmptyProgressState,
	currentMistakeCardIds,
	fixedMistakeCardIds,
	recordReviewInState,
	shiftPeriodAnchor
} from './progress';
import { pickVoice } from './speaker';
import { isSentence, RatingValue, type Card, type Deck, type Rating, type ReviewEvent } from './types';

const T0_MS = 1_767_258_000 * 1000; // 2026-01-01 09:00 UTC

describe('FSRS-6 (pinned to py-fsrs 6 reference vectors)', () => {
	type Step = [
		rating: Rating,
		atSec: number,
		state: 'learning' | 'review' | 'relearning',
		step: number | null,
		stability: number,
		difficulty: number,
		dueSec: number
	];

	function assertReplay(steps: Step[]) {
		let memory = createNewMemory();
		for (const [rating, atSec, state, step, stability, difficulty, dueSec] of steps) {
			memory = review(memory, rating, T0_MS + atSec * 1000);
			expect(memory.state).toBe(state);
			expect(memory.step).toBe(step);
			expect(memory.stability).toBeCloseTo(stability, 9);
			expect(memory.difficulty).toBeCloseTo(difficulty, 9);
			expect(memory.due).toBe(T0_MS + dueSec * 1000);
		}
	}

	it('testNewCardGoodThenReviewsAndLapse', () => {
		assertReplay([
			[RatingValue.Good, 0, 'learning', 1, 2.3065, 2.118103970459016, 600],
			[RatingValue.Good, 600, 'review', null, 2.3065, 2.111214235785395, 173400],
			[RatingValue.Good, 173400, 'review', null, 10.971048263078135, 2.1043313908464483, 1123800],
			[RatingValue.Hard, 1123800, 'review', null, 32.2280185035231, 4.743715608383524, 3888600],
			[RatingValue.Again, 3888600, 'relearning', 0, 2.4017897138626054, 8.257523432506366, 3889200],
			[RatingValue.Good, 3889200, 'review', null, 2.4017897138626054, 8.244494278370697, 4062000],
			[RatingValue.Good, 4148400, 'review', null, 5.999034995196674, 8.231478153389164, 4666800]
		]);
	});

	it('testNewCardEasyGraduatesImmediately', () => {
		assertReplay([
			[RatingValue.Easy, 0, 'review', null, 8.2956, 1.0, 691200],
			[RatingValue.Easy, 691200, 'review', null, 65.62422616189994, 1.0, 6393600],
			[RatingValue.Good, 1123200, 'review', null, 84.39468674000264, 1.0, 8380800]
		]);
	});

	it('testLearningStepsAfterAgain', () => {
		assertReplay([
			[RatingValue.Again, 0, 'learning', 0, 0.212, 6.4133, 60],
			[RatingValue.Again, 60, 'learning', 0, 0.08335671711031604, 8.806304468856837, 120],
			[RatingValue.Hard, 120, 'learning', 0, 0.08335671711031604, 9.192797649512254, 450],
			[RatingValue.Good, 450, 'learning', 1, 0.10314065007785231, 9.17883322115958, 1050],
			[RatingValue.Good, 1050, 'review', null, 0.12584423732556518, 9.164882757235258, 87450]
		]);
	});

	it('replays multi-device out-of-order and duplicate events identically', () => {
		const cardId = '01900000-0000-7000-8000-000000000001';
		const events: ReviewEvent[] = [
			{
				id: 'ev-3',
				cardId,
				rating: RatingValue.Good,
				reviewedAt: new Date(T0_MS + 173400 * 1000).toISOString(),
				deviceId: 'dev-web'
			},
			{
				id: 'ev-1',
				cardId,
				rating: RatingValue.Good,
				reviewedAt: new Date(T0_MS).toISOString(),
				deviceId: 'dev-ios'
			},
			// Duplicate of ev-2
			{
				id: 'ev-2',
				cardId,
				rating: RatingValue.Good,
				reviewedAt: new Date(T0_MS + 600 * 1000).toISOString(),
				deviceId: 'dev-android'
			},
			{
				id: 'ev-2',
				cardId,
				rating: RatingValue.Good,
				reviewedAt: new Date(T0_MS + 600 * 1000).toISOString(),
				deviceId: 'dev-android'
			}
		];

		const memories = replayMemories(events);
		const m = memories.get(cardId)!;
		expect(m.state).toBe('review');
		expect(m.stability).toBeCloseTo(10.971048263078135, 9);
		expect(m.difficulty).toBeCloseTo(2.1043313908464483, 9);
		expect(m.due).toBe(T0_MS + 1123800 * 1000);
	});
});

describe('Grader (all 10 pinned GraderTests cases)', () => {
	const cases: [string, string, 'correct' | 'almost' | 'wrong'][] = [
		['Het Brood', 'het brood', 'correct'],
		['een', 'één', 'correct'],
		['  hoeveel   kost dit ', 'Hoeveel kost dit?', 'correct'],
		['brood', 'het brood', 'almost'],
		['de brood', 'het brood', 'almost'],
		['goedemorgn', 'goedemorgen', 'almost'],
		['welteruste', 'welterusten', 'almost'],
		['vus', 'vis', 'wrong'],
		['kaas', 'het brood', 'wrong'],
		['', 'hallo', 'wrong']
	];

	for (const [typed, expected, grade] of cases) {
		it(`grades "${typed}" vs "${expected}" as ${grade}`, () => {
			expect(gradeTyped(typed, expected)).toBe(grade);
		});
	}
});

describe('SentenceTiles & isSentence', () => {
	it('detects Dutch sentences properly', () => {
		expect(isSentence({ dutch: 'Hoe gaat het?' })).toBe(true);
		expect(isSentence({ dutch: 'het brood' })).toBe(false);
		expect(isSentence({ dutch: 'Hallo!' })).toBe(false);
	});

	it('splits and trims edge punctuation while lowercasing only first word', () => {
		expect(sentenceWords('Hoe gaat het, Jan?')).toEqual(['hoe', 'gaat', 'het', 'Jan']);
	});

	it('scrambles tiles so they differ from solution', () => {
		const sol = ['hoe', 'gaat', 'het'];
		const scrambled = scrambledTiles(sol, () => 0.1);
		expect(scrambled).not.toEqual(sol);
		expect(scrambled.sort()).toEqual([...sol].sort());
	});

	it('grades exact, single swap (almost), and wrong', () => {
		expect(gradeSentenceTiles(['hoe', 'gaat', 'het'], ['hoe', 'gaat', 'het'])).toBe('correct');
		expect(gradeSentenceTiles(['hoe', 'het', 'gaat'], ['hoe', 'gaat', 'het'])).toBe('almost');
		expect(gradeSentenceTiles(['het', 'hoe', 'gaat'], ['hoe', 'gaat', 'het'])).toBe('wrong');
	});
});

describe('ExampleHighlight (pinned ExampleHighlightTests)', () => {
	function highlighted(word: string, sentence: string): string {
		return highlightExample(word, sentence)
			.filter((s) => s.highlighted)
			.map((s) => s.text)
			.join('');
	}

	it('matches whole phrase, noun without article, inflected verbs, and Dutch spelling changes', () => {
		expect(highlighted('dank je wel', 'Dank je wel voor het cadeau.')).toBe('Dank je wel');
		expect(highlighted('de fiets', 'Mijn fiets is rood.')).toBe('fiets');
		expect(highlighted('werken', 'Hij werkt in een bakkerij.')).toBe('werkt');
		expect(highlighted('koken', 'Ik kook elke avond.')).toBe('kook');
		expect(highlighted('bakken', 'Mijn moeder bakt brood.')).toBe('bakt');
		expect(highlighted('betalen', 'Ik betaal met de pinpas.')).toBe('betaal');
		expect(highlighted('leven', 'Hij leeft gezond.')).toBe('leeft');
		expect(highlighted('lezen', 'Zij leest een boek.')).toBe('leest');
		expect(highlighted('doen', 'Wat doe je?')).toBe('doe');
		expect(highlighted('gaan', 'Ik ga naar huis.')).toBe('ga');
		expect(highlighted('honger hebben', 'Ik heb honger.')).toBe('honger');
		expect(highlighted('zich aankleden', 'Hij kleedt zich aan.')).toBe('');
		expect(highlighted('hallo', 'Hallo, ik ben Anna.')).toBe('Hallo');
		expect(highlighted('de kat', 'Ik heb een hond.')).toBe('');
	});
});

function makeCard(i: number, level: Card['level'] = 'A1', dutch?: string): Card {
	return {
		id: `01900000-0000-7000-8000-0000000000${String(i).padStart(2, '0')}`,
		dutch: dutch ?? `woord${i}`,
		ipa: `woːrt${i}`,
		translation: { en: `word ${i}`, 'zh-Hant': `單字 ${i}` },
		level
	};
}

describe('LessonBuilder', () => {
	it('interleaves reviews, introduces new words, inserts match round, and supports retry + droppingFutureQuizzes', () => {
		const cards = Array.from({ length: 8 }, (_, i) => makeCard(i + 1));
		const deck: Deck = {
			id: 'deck-1',
			slug: 'basics',
			categoryId: 'cat-1',
			name: { en: 'Basics' },
			cards
		};

		const lesson = buildLesson({
			reviews: cards.slice(0, 4),
			newCards: cards.slice(4, 7),
			decks: [deck],
			stabilityOf: (c) => (c.id === cards[0].id ? 5.0 : 1.0),
			translationLanguage: 'en',
			rng: () => 0.42
		});

		expect(lesson.some((e) => e.kind.type === 'introduce')).toBe(true);
		expect(lesson.some((e) => e.kind.type === 'matchPairs')).toBe(true);
		expect(lesson.some((e) => e.kind.type === 'typeDutch' && e.card.id === cards[0].id)).toBe(true);

		const introIdx = lesson.findIndex((e) => e.kind.type === 'introduce');
		const introCard = lesson[introIdx].card;
		const pruned = droppingFutureQuizzes(introCard, lesson, introIdx);
		const remainingQuizzes = pruned.filter(
			(e, idx) => idx > introIdx && e.card.id === introCard.id && isGradedExercise(e)
		);
		expect(remainingQuizzes.length).toBe(0);

		const retry = retryExercise(cards[0], [deck], () => 0.2);
		expect(retry.isRetry).toBe(true);
		expect(retry.kind.type).toBe('chooseDutch');
		expect(retryPosition(2, 10)).toBe(5);
		expect(retryPosition(9, 10)).toBe(10);
	});
});

describe('Selection, Progress & StudyStats', () => {
	it('selects homeDeck, nextNewWords, unitLesson, studyEverything, and unfinishedDecks', () => {
		const d1: Deck = {
			id: 'd1',
			slug: 'd1',
			categoryId: 'c1',
			name: { en: 'Deck 1' },
			cards: [makeCard(1, 'A1'), makeCard(2, 'A1')]
		};
		const d2: Deck = {
			id: 'd2',
			slug: 'd2',
			categoryId: 'c1',
			name: { en: 'Deck 2' },
			cards: [makeCard(3, 'A2'), makeCard(4, 'A2')]
		};

		let state = createEmptyProgressState();
		expect(nextNewWords([d2, d1], state.memories).deck?.id).toBe('d1');

		const now = new Date('2026-05-10T10:00:00Z');
		const rec = recordReviewInState(state, {
			cardId: d1.cards[0].id,
			rating: RatingValue.Again,
			deviceId: 'dev-1',
			now
		});
		state = rec.state;
		expect(currentMistakeCardIds(state)).toEqual([d1.cards[0].id]);

		const rec2 = recordReviewInState(state, {
			cardId: d1.cards[0].id,
			rating: RatingValue.Good,
			deviceId: 'dev-1',
			now: new Date(now.getTime() + 60_000)
		});
		state = rec2.state;
		expect(currentMistakeCardIds(state)).toEqual([]);
		expect(fixedMistakeCardIds(state)).toEqual([d1.cards[0].id]);

		const home = homeDeck([d1, d2], 'd2', {}, state.memories);
		expect(home?.id).toBe('d2');

		const unfinished = unfinishedDecks([d1, d2], state.memories, home, {}, {});
		expect(unfinished.map((d) => d.id)).toEqual(['d1']);

		const ul = unitLesson(d2, [d1, d2], state.memories, now.getTime() + 1_000_000);
		expect(ul.newCards.length).toBe(2);
		expect(ul.reviews.length).toBe(1);

		const se = studyEverything([d1, d2], state.memories, now.getTime() + 1_000_000);
		expect(se.nextDeck?.id).toBe('d1');

		const { state: s2 } = addStudySecondsInState(state, 120, now);
		const stats = computeStudyStats(s2, now);
		expect(stats.currentStreak).toBe(1);
		expect(stats.todaySeconds).toBe(120);
		expect(stats.todayXp).toBe(11);
		expect(shiftPeriodAnchor('2026-01-31', 1, 'month')).toBe('2026-02-28');
	});
});

describe('Speaker voice pick', () => {
	it('deterministically picks voice from last 8 hex chars', () => {
		const cardA = { id: '01900000-0000-7000-8000-000000000000' };
		const cardB = { id: '01900000-0000-7000-8000-000000000001' };
		expect(pickVoice(cardA, 1)).toBe('nl-NL-FennaNeural');
		expect(pickVoice(cardB, 1)).toBe('nl-NL-ColetteNeural');
		expect(pickVoice(cardA, 2)).toBe('nl-NL-MaartenNeural');
	});
});
