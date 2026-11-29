import type { CardState, Memory, Rating, ReviewEvent } from './types';

/**
 * Exact FSRS-6 port of py-fsrs 6 `Scheduler(enable_fuzzing=False)`.
 * Uses 21 default weights, half-to-even rounding for intervals, and no fuzzing.
 */
export const FSRS_WEIGHTS: readonly number[] = [
	0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
	0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542
];

export const DESIRED_RETENTION = 0.9;
export const LEARNING_STEPS_SEC: readonly number[] = [60, 600];
export const RELEARNING_STEPS_SEC: readonly number[] = [600];
export const MAXIMUM_INTERVAL_DAYS = 36500;
export const MIN_STABILITY = 0.001;
const SECONDS_PER_DAY = 86400;
const MS_PER_SECOND = 1000;

const DECAY = -FSRS_WEIGHTS[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;

export function createNewMemory(): Memory {
	return {
		state: 'learning',
		step: 0,
		stability: null,
		difficulty: null,
		due: -8640000000000000, // distant past
		lastReview: null
	};
}

/**
 * Half-to-even rounding (banker's rounding), matching Python's `round()` and Java/Kotlin `Math.rint()`.
 */
export function roundHalfToEven(x: number): number {
	const floor = Math.floor(x);
	const diff = x - floor;
	if (Math.abs(diff - 0.5) < 1e-12) {
		return floor % 2 === 0 ? floor : floor + 1;
	}
	return Math.round(x);
}

/**
 * Floors negatives just like Python's `timedelta.days`.
 */
export function wholeDays(fromMs: number, toMs: number): number {
	return Math.floor((toMs - fromMs) / (SECONDS_PER_DAY * MS_PER_SECOND));
}

export function retrievability(memory: Memory, nowMs: number): number {
	if (memory.lastReview === null || memory.stability === null) return 0;
	const days = Math.max(0, wholeDays(memory.lastReview, nowMs));
	return Math.pow(1 + (FACTOR * days) / memory.stability, DECAY);
}

function clampDifficulty(d: number): number {
	return Math.min(10, Math.max(1, d));
}

function initialDifficulty(rating: Rating): number {
	return FSRS_WEIGHTS[4] - Math.exp(FSRS_WEIGHTS[5] * (rating - 1)) + 1;
}

function nextDifficulty(d: number, rating: Rating): number {
	const delta = -FSRS_WEIGHTS[6] * (rating - 3);
	const damped = d + ((10 - d) * delta) / 9;
	// Note: D0(Easy) target is NOT clamped per py-fsrs 6 spec
	const reverted = FSRS_WEIGHTS[7] * initialDifficulty(4) + (1 - FSRS_WEIGHTS[7]) * damped;
	return clampDifficulty(reverted);
}

function shortTermStability(s: number, rating: Rating): number {
	let inc = Math.exp(FSRS_WEIGHTS[17] * (rating - 3 + FSRS_WEIGHTS[18])) * Math.pow(s, -FSRS_WEIGHTS[19]);
	if (rating >= 2) {
		inc = Math.max(inc, 1);
	}
	return Math.max(s * inc, MIN_STABILITY);
}

function recallStability(s: number, d: number, r: number, rating: Rating): number {
	const hardPenalty = rating === 2 ? FSRS_WEIGHTS[15] : 1;
	const easyBonus = rating === 4 ? FSRS_WEIGHTS[16] : 1;
	const next =
		s *
		(1 +
			Math.exp(FSRS_WEIGHTS[8]) *
				(11 - d) *
				Math.pow(s, -FSRS_WEIGHTS[9]) *
				(Math.exp((1 - r) * FSRS_WEIGHTS[10]) - 1) *
				hardPenalty *
				easyBonus);
	return Math.max(next, MIN_STABILITY);
}

function forgetStability(s: number, d: number, r: number): number {
	const longTerm =
		FSRS_WEIGHTS[11] *
		Math.pow(d, -FSRS_WEIGHTS[12]) *
		(Math.pow(s + 1, FSRS_WEIGHTS[13]) - 1) *
		Math.exp((1 - r) * FSRS_WEIGHTS[14]);
	const shortTerm = s / Math.exp(FSRS_WEIGHTS[17] * FSRS_WEIGHTS[18]);
	return Math.max(Math.min(longTerm, shortTerm), MIN_STABILITY);
}

function nextIntervalDays(s: number): number {
	const raw = (s / FACTOR) * (Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1);
	const rounded = roundHalfToEven(raw);
	return Math.min(MAXIMUM_INTERVAL_DAYS, Math.max(1, rounded));
}

function stepInterval(
	steps: readonly number[],
	currentStep: number,
	rating: Rating,
	stability: number,
	currentState: CardState
): { state: CardState; step: number | null; intervalSec: number } {
	const graduate = () => ({
		state: 'review' as CardState,
		step: null,
		intervalSec: nextIntervalDays(stability) * SECONDS_PER_DAY
	});

	if (
		steps.length === 0 ||
		(currentStep >= steps.length && rating !== 1) ||
		rating === 4 ||
		(rating === 3 && currentStep + 1 === steps.length)
	) {
		return graduate();
	}

	if (rating === 1) {
		return {
			state: currentState,
			step: 0,
			intervalSec: steps[0]
		};
	}

	if (rating === 2) {
		let intervalSec: number;
		if (currentStep === 0 && steps.length === 1) {
			intervalSec = steps[0] * 1.5;
		} else if (currentStep === 0) {
			intervalSec = (steps[0] + steps[1]) / 2;
		} else {
			intervalSec = steps[currentStep];
		}
		return {
			state: currentState,
			step: currentStep,
			intervalSec
		};
	}

	// rating === 3 (Good) and not graduating
	return {
		state: currentState,
		step: currentStep + 1,
		intervalSec: steps[currentStep + 1]
	};
}

/**
 * Pure FSRS-6 review transition.
 * @param memory Current card memory (or createNewMemory())
 * @param rating 1=Again, 2=Hard, 3=Good, 4=Easy
 * @param nowMs Current time in Unix milliseconds
 */
export function review(memory: Memory, rating: Rating, nowMs: number): Memory {
	let s: number;
	let d: number;

	if (memory.stability !== null && memory.difficulty !== null) {
		if (memory.lastReview !== null && wholeDays(memory.lastReview, nowMs) < 1) {
			s = shortTermStability(memory.stability, rating);
		} else {
			const r = retrievability(memory, nowMs);
			if (rating === 1) {
				s = forgetStability(memory.stability, memory.difficulty, r);
			} else {
				s = recallStability(memory.stability, memory.difficulty, r, rating);
			}
		}
		d = nextDifficulty(memory.difficulty, rating);
	} else {
		s = Math.max(FSRS_WEIGHTS[rating - 1], MIN_STABILITY);
		d = clampDifficulty(initialDifficulty(rating));
	}

	let nextState: CardState = memory.state;
	let nextStep: number | null = memory.step;
	let intervalSec: number;

	if (memory.state === 'review') {
		if (rating === 1 && RELEARNING_STEPS_SEC.length > 0) {
			nextState = 'relearning';
			nextStep = 0;
			intervalSec = RELEARNING_STEPS_SEC[0];
		} else {
			nextState = 'review';
			nextStep = null;
			intervalSec = nextIntervalDays(s) * SECONDS_PER_DAY;
		}
	} else {
		const steps = memory.state === 'learning' ? LEARNING_STEPS_SEC : RELEARNING_STEPS_SEC;
		const res = stepInterval(steps, memory.step ?? 0, rating, s, memory.state);
		nextState = res.state;
		nextStep = res.step;
		intervalSec = res.intervalSec;
	}

	return {
		state: nextState,
		step: nextStep,
		stability: s,
		difficulty: d,
		due: nowMs + intervalSec * MS_PER_SECOND,
		lastReview: nowMs
	};
}

/**
 * Replays an arbitrary (possibly out-of-order, possibly duplicate) log of ReviewEvents
 * into deterministic FSRS-6 card memories.
 * Deduplicates by event `id` and sorts ascending by `(reviewedAtMs, id)`.
 */
export function replayMemories(events: readonly ReviewEvent[]): Map<string, Memory> {
	const deduped = new Map<string, ReviewEvent>();
	for (const ev of events) {
		if (!deduped.has(ev.id)) {
			deduped.set(ev.id, ev);
		}
	}

	const sorted = Array.from(deduped.values()).sort((a, b) => {
		const ta = Date.parse(a.reviewedAt);
		const tb = Date.parse(b.reviewedAt);
		if (ta !== tb) return ta - tb;
		return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
	});

	const memories = new Map<string, Memory>();
	for (const ev of sorted) {
		const ts = Date.parse(ev.reviewedAt);
		if (Number.isNaN(ts)) continue;
		const current = memories.get(ev.cardId) ?? createNewMemory();
		memories.set(ev.cardId, review(current, ev.rating, ts));
	}
	return memories;
}
