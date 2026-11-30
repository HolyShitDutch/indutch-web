import { createNewMemory, review as fsrsReview } from './fsrs';
import {
	isNewMemory,
	RatingValue,
	type DayTally,
	type FavoriteRecord,
	type FocusDeckState,
	type Memory,
	type MistakeRecord,
	type ProgressPayload,
	type Rating,
	type ReviewEvent,
	type StudyDay,
	type XpDay
} from './types';

export const MAX_XP_PER_DEVICE_PER_DAY = 10000;

/**
 * Formats a Date as local Gregorian "YYYY-MM-DD".
 */
export function dayKey(date: Date = new Date()): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function parseDayKey(key: string): Date {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d);
}

export function addDaysToKey(key: string, delta: number): string {
	const dt = parseDayKey(key);
	dt.setDate(dt.getDate() + delta);
	return dayKey(dt);
}

export function xpForRating(rating: Rating): number {
	switch (rating) {
		case RatingValue.Again:
			return 1;
		case RatingValue.Hard:
			return 5;
		case RatingValue.Good:
		case RatingValue.Easy:
		default:
			return 10;
	}
}

export interface ProgressState {
	memories: Map<string, Memory>;
	mistakes: Map<string, MistakeRecord>;
	xpDays: XpDay[];
	openingXp: number;
	favorites: Map<string, FavoriteRecord>;
	focusDeck: FocusDeckState | null;
	studySeconds: Record<string, number>;
	dailyTally: Record<string, DayTally>;
}

export function createEmptyProgressState(): ProgressState {
	return {
		memories: new Map(),
		mistakes: new Map(),
		xpDays: [],
		openingXp: 0,
		favorites: new Map(),
		focusDeck: null,
		studySeconds: {},
		dailyTally: {}
	};
}

function afterIso(existingIso: string | undefined, nowMs: number): string {
	if (!existingIso) return new Date(nowMs).toISOString();
	const existingMs = Date.parse(existingIso);
	if (Number.isNaN(existingMs) || existingMs < nowMs) {
		return new Date(nowMs).toISOString();
	}
	return new Date(existingMs + 1).toISOString();
}

function laterIso(a?: string, b?: string): string | undefined {
	if (!a) return b;
	if (!b) return a;
	return Date.parse(a) >= Date.parse(b) ? a : b;
}

export function isCurrentMistake(rec: MistakeRecord): boolean {
	if (!rec.missedAt) return false;
	if (!rec.clearedAt) return true;
	return Date.parse(rec.missedAt) > Date.parse(rec.clearedAt);
}

export function isFixedMistake(rec: MistakeRecord): boolean {
	if (!rec.clearedAt) return false;
	if (!rec.missedAt) return true;
	return Date.parse(rec.clearedAt) >= Date.parse(rec.missedAt);
}

export function currentMistakeCardIds(state: ProgressState): string[] {
	const list: { cardId: string; ts: number }[] = [];
	for (const rec of state.mistakes.values()) {
		if (isCurrentMistake(rec) && rec.missedAt) {
			list.push({ cardId: rec.cardId, ts: Date.parse(rec.missedAt) });
		}
	}
	list.sort((a, b) => b.ts - a.ts);
	return list.map((x) => x.cardId);
}

export function fixedMistakeCardIds(state: ProgressState): string[] {
	const list: { cardId: string; ts: number }[] = [];
	for (const rec of state.mistakes.values()) {
		if (isFixedMistake(rec) && rec.clearedAt) {
			list.push({ cardId: rec.cardId, ts: Date.parse(rec.clearedAt) });
		}
	}
	list.sort((a, b) => b.ts - a.ts);
	return list.map((x) => x.cardId);
}

export function favoriteCardIds(state: ProgressState): Set<string> {
	const set = new Set<string>();
	for (const rec of state.favorites.values()) {
		if (rec.favorited) set.add(rec.cardId);
	}
	return set;
}

export function totalXp(state: ProgressState): number {
	return state.openingXp + state.xpDays.reduce((acc, row) => acc + row.xp, 0);
}

export function xpByDay(state: ProgressState): Record<string, number> {
	const out: Record<string, number> = {};
	for (const row of state.xpDays) {
		out[row.date] = (out[row.date] ?? 0) + row.xp;
	}
	return out;
}

/** Adds XP to today's row for this device, capped at MAX_XP_PER_DEVICE_PER_DAY. */
export function addXpInState(
	state: ProgressState,
	deviceId: string,
	xp: number,
	now: Date = new Date()
): ProgressState {
	const today = dayKey(now);
	const xpDays = state.xpDays.map((row) => ({ ...row }));
	const row = xpDays.find((r) => r.date === today && r.deviceId === deviceId);
	if (row) {
		row.xp = Math.min(MAX_XP_PER_DEVICE_PER_DAY, row.xp + xp);
	} else {
		xpDays.push({ date: today, deviceId, xp: Math.min(MAX_XP_PER_DEVICE_PER_DAY, xp) });
	}
	return { ...state, xpDays };
}

/**
 * Records a review answer locally, returning the generated ReviewEvent and updated state.
 */
export function recordReviewInState(
	state: ProgressState,
	params: {
		cardId: string;
		rating: Rating;
		deviceId: string;
		updatesMistakes?: boolean;
		now?: Date;
		eventId?: string;
	}
): { state: ProgressState; event: ReviewEvent; xpEarned: number } {
	const now = params.now ?? new Date();
	const nowMs = now.getTime();
	const today = dayKey(now);
	const updatesMistakes = params.updatesMistakes ?? true;

	const prevMemory = state.memories.get(params.cardId);
	const wasNew = isNewMemory(prevMemory);
	const nextMemory = fsrsReview(prevMemory ?? createNewMemory(), params.rating, nowMs);

	const memories = new Map(state.memories);
	memories.set(params.cardId, nextMemory);

	const xpEarned = xpForRating(params.rating);
	const { xpDays } = addXpInState(state, params.deviceId, xpEarned, now);

	// Mistakes
	const mistakes = new Map(state.mistakes);
	if (updatesMistakes) {
		const prev = mistakes.get(params.cardId);
		if (params.rating === RatingValue.Again) {
			const missedAt = laterIso(afterIso(prev?.clearedAt, nowMs), prev?.missedAt);
			mistakes.set(params.cardId, {
				cardId: params.cardId,
				missedAt,
				clearedAt: prev?.clearedAt
			});
		} else if (
			(params.rating === RatingValue.Good || params.rating === RatingValue.Easy) &&
			prev &&
			isCurrentMistake(prev)
		) {
			const clearedAt = afterIso(prev.missedAt, nowMs);
			mistakes.set(params.cardId, {
				cardId: params.cardId,
				missedAt: prev.missedAt,
				clearedAt
			});
		}
	}

	// Daily tally
	const dailyTally = { ...state.dailyTally };
	const curTally = dailyTally[today] ?? { reviews: 0, newWords: 0 };
	dailyTally[today] = {
		reviews: curTally.reviews + (wasNew ? 0 : 1),
		newWords: curTally.newWords + (wasNew ? 1 : 0)
	};

	const event: ReviewEvent = {
		id: params.eventId ?? crypto.randomUUID(),
		cardId: params.cardId,
		rating: params.rating,
		reviewedAt: new Date(nowMs).toISOString(),
		deviceId: params.deviceId
	};

	return {
		state: {
			...state,
			memories,
			mistakes,
			xpDays,
			dailyTally
		},
		event,
		xpEarned
	};
}

export function toggleFavoriteInState(
	state: ProgressState,
	cardId: string,
	now: Date = new Date()
): ProgressState {
	const favorites = new Map(state.favorites);
	const prev = favorites.get(cardId);
	const nextFavorited = !(prev?.favorited ?? false);
	favorites.set(cardId, {
		cardId,
		favorited: nextFavorited,
		updatedAt: now.toISOString()
	});
	return { ...state, favorites };
}

export function setFocusDeckInState(
	state: ProgressState,
	deckId: string | null,
	now: Date = new Date()
): ProgressState {
	return {
		...state,
		focusDeck: {
			deckId,
			updatedAt: now.toISOString()
		}
	};
}

export function addStudySecondsInState(
	state: ProgressState,
	seconds: number,
	now: Date = new Date()
): { state: ProgressState; date: string; totalSeconds: number } {
	const today = dayKey(now);
	const rounded = Math.round(seconds);
	if (rounded <= 0) {
		return { state, date: today, totalSeconds: state.studySeconds[today] ?? 0 };
	}
	const totalSeconds = (state.studySeconds[today] ?? 0) + rounded;
	return {
		state: {
			...state,
			studySeconds: {
				...state.studySeconds,
				[today]: totalSeconds
			}
		},
		date: today,
		totalSeconds
	};
}

export function toProgressPayload(state: ProgressState): ProgressPayload {
	return {
		mistakes: Array.from(state.mistakes.values()),
		xpDays: state.xpDays,
		openingXp: state.openingXp,
		favorites: Array.from(state.favorites.values()),
		focusDeck: state.focusDeck ?? undefined
	};
}

export function mergeProgressPayload(
	state: ProgressState,
	incoming: ProgressPayload
): ProgressState {
	// Mistakes: later timestamp wins per field
	const mistakes = new Map(state.mistakes);
	for (const rec of incoming.mistakes ?? []) {
		const prev = mistakes.get(rec.cardId);
		mistakes.set(rec.cardId, {
			cardId: rec.cardId,
			missedAt: laterIso(prev?.missedAt, rec.missedAt),
			clearedAt: laterIso(prev?.clearedAt, rec.clearedAt)
		});
	}

	// XP days: max per (deviceId, date)
	const xpMap = new Map<string, XpDay>();
	for (const row of [...state.xpDays, ...(incoming.xpDays ?? [])]) {
		const key = `${row.deviceId}:${row.date}`;
		const prev = xpMap.get(key);
		if (!prev || row.xp > prev.xp) {
			xpMap.set(key, { ...row });
		}
	}

	// Favorites: latest updatedAt wins
	const favorites = new Map(state.favorites);
	for (const rec of incoming.favorites ?? []) {
		const prev = favorites.get(rec.cardId);
		if (!prev || Date.parse(rec.updatedAt) >= Date.parse(prev.updatedAt)) {
			favorites.set(rec.cardId, { ...rec });
		}
	}

	// Focus deck: latest updatedAt wins
	let focusDeck = state.focusDeck;
	if (incoming.focusDeck) {
		if (!focusDeck || Date.parse(incoming.focusDeck.updatedAt) >= Date.parse(focusDeck.updatedAt)) {
			focusDeck = { ...incoming.focusDeck };
		}
	}

	return {
		...state,
		mistakes,
		xpDays: Array.from(xpMap.values()),
		openingXp: Math.max(state.openingXp, incoming.openingXp ?? 0),
		favorites,
		focusDeck
	};
}

export function mergeStudyDays(state: ProgressState, days: readonly StudyDay[]): ProgressState {
	const studySeconds = { ...state.studySeconds };
	for (const day of days) {
		studySeconds[day.date] = Math.max(studySeconds[day.date] ?? 0, day.seconds);
	}
	return { ...state, studySeconds };
}

/**
 * Reconstructs dailyTally from a full ReviewEvent log when starting a fresh web session.
 */
export function buildDailyTallyFromEvents(events: readonly ReviewEvent[]): Record<string, DayTally> {
	const sorted = [...events].sort((a, b) => Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt));
	const seenCards = new Set<string>();
	const tally: Record<string, DayTally> = {};

	for (const ev of sorted) {
		const dt = new Date(ev.reviewedAt);
		if (Number.isNaN(dt.getTime())) continue;
		const key = dayKey(dt);
		const cur = tally[key] ?? { reviews: 0, newWords: 0 };
		if (!seenCards.has(ev.cardId)) {
			seenCards.add(ev.cardId);
			cur.newWords += 1;
		} else {
			cur.reviews += 1;
		}
		tally[key] = cur;
	}
	return tally;
}

// --- StudyStats ---

export interface StudyStatsSummary {
	studyDays: Set<string>;
	currentStreak: number;
	longestStreak: number;
	todayKey: string;
	todaySeconds: number;
	todayXp: number;
	todayWords: number;
	xpPerDay: Record<string, number>;
	secondsPerDay: Record<string, number>;
	tallyPerDay: Record<string, DayTally>;
}

export function collectStudyDays(state: ProgressState): Set<string> {
	const days = new Set<string>();
	for (const row of state.xpDays) {
		days.add(row.date);
	}
	for (const [date, sec] of Object.entries(state.studySeconds)) {
		if (sec > 0) days.add(date);
	}
	for (const [date, t] of Object.entries(state.dailyTally)) {
		if (t.reviews + t.newWords > 0) days.add(date);
	}
	return days;
}

export function computeCurrentStreak(studyDays: ReadonlySet<string>, today: string): number {
	let hasFuture = false;
	for (const d of studyDays) {
		if (d > today) {
			hasFuture = true;
			break;
		}
	}

	const studiedToday = studyDays.has(today) || hasFuture;
	let cursor = studiedToday ? today : addDaysToKey(today, -1);
	let streak = 0;

	while (studyDays.has(cursor) || (cursor === today && hasFuture)) {
		streak += 1;
		cursor = addDaysToKey(cursor, -1);
	}
	return streak;
}

export function computeLongestStreak(studyDays: ReadonlySet<string>, today: string): number {
	const current = computeCurrentStreak(studyDays, today);
	const sorted = Array.from(studyDays).sort();
	let longest = current;
	let run = 0;
	let prev: string | null = null;

	for (const d of sorted) {
		if (prev !== null && addDaysToKey(prev, 1) === d) {
			run += 1;
		} else {
			run = 1;
		}
		if (run > longest) longest = run;
		prev = d;
	}
	return longest;
}

export function computeStudyStats(state: ProgressState, now: Date = new Date()): StudyStatsSummary {
	const todayKey = dayKey(now);
	const studyDays = collectStudyDays(state);
	const xpPerDay = xpByDay(state);
	const todayTally = state.dailyTally[todayKey] ?? { reviews: 0, newWords: 0 };

	return {
		studyDays,
		currentStreak: computeCurrentStreak(studyDays, todayKey),
		longestStreak: computeLongestStreak(studyDays, todayKey),
		todayKey,
		todaySeconds: state.studySeconds[todayKey] ?? 0,
		todayXp: xpPerDay[todayKey] ?? 0,
		todayWords: todayTally.reviews + todayTally.newWords,
		xpPerDay,
		secondsPerDay: state.studySeconds,
		tallyPerDay: state.dailyTally
	};
}

export type StatsPeriod = 'week' | 'month';

/**
 * Returns the 7 day keys of the week containing `anchorKey` (Monday-start ISO week).
 */
export function weekDaysFor(anchorKey: string): string[] {
	const dt = parseDayKey(anchorKey);
	const dayOfWeek = (dt.getDay() + 6) % 7; // Mon=0 .. Sun=6
	const monday = new Date(dt);
	monday.setDate(dt.getDate() - dayOfWeek);
	const result: string[] = [];
	for (let i = 0; i < 7; i++) {
		const d = new Date(monday);
		d.setDate(monday.getDate() + i);
		result.push(dayKey(d));
	}
	return result;
}

export function monthDaysFor(anchorKey: string): string[] {
	const dt = parseDayKey(anchorKey);
	const year = dt.getFullYear();
	const month = dt.getMonth();
	const total = new Date(year, month + 1, 0).getDate();
	const result: string[] = [];
	for (let day = 1; day <= total; day++) {
		result.push(dayKey(new Date(year, month, day)));
	}
	return result;
}

export function shiftPeriodAnchor(anchorKey: string, delta: number, period: StatsPeriod): string {
	if (period === 'week') {
		return addDaysToKey(anchorKey, delta * 7);
	}
	const dt = parseDayKey(anchorKey);
	const targetYear = dt.getFullYear();
	const targetMonth = dt.getMonth() + delta;
	const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
	const clampedDay = Math.min(dt.getDate(), maxDay);
	return dayKey(new Date(targetYear, targetMonth, clampedDay));
}

/**
 * Returns rows of 7 cells (dayKey or null) for a Monday-first calendar month grid.
 */
export function monthCalendarGrid(anchorKey: string): (string | null)[][] {
	const days = monthDaysFor(anchorKey);
	const firstDt = parseDayKey(days[0]);
	const leadingNulls = (firstDt.getDay() + 6) % 7;
	const cells: (string | null)[] = Array(leadingNulls).fill(null);
	for (const d of days) cells.push(d);
	while (cells.length % 7 !== 0) cells.push(null);

	const rows: (string | null)[][] = [];
	for (let i = 0; i < cells.length; i += 7) {
		rows.push(cells.slice(i, i + 7));
	}
	return rows;
}
