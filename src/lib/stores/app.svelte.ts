import { api, ApiError } from '$lib/api/client';
import { replayMemories } from '$lib/domain/fsrs';
import {
	addStudySecondsInState,
	addXpInState,
	buildDailyTallyFromEvents,
	computeStudyStats,
	createEmptyProgressState,
	currentMistakeCardIds,
	favoriteCardIds,
	fixedMistakeCardIds,
	mergeProgressPayload,
	mergeStudyDays,
	recordReviewInState,
	setFocusDeckInState,
	toggleFavoriteInState,
	toProgressPayload,
	totalXp,
	type ProgressState
} from '$lib/domain/progress';
import type {
	Card,
	Catalog,
	CatalogImport,
	CatalogImportResult,
	Deck,
	Rating
} from '$lib/domain/types';
import { getOrCreateDeviceId } from './settings.svelte';

class AppStore {
	username = $state<string | null>(null);
	catalog = $state<Catalog | null>(null);
	progress = $state<ProgressState>(createEmptyProgressState());
	loading = $state<boolean>(false);
	initialized = $state<boolean>(false);
	error = $state<string | null>(null);

	readonly deviceId = getOrCreateDeviceId();

	get decks(): Deck[] {
		return this.catalog?.decks ?? [];
	}

	get categories() {
		return this.catalog?.categories ?? [];
	}

	cardById(id: string): Card | undefined {
		for (const d of this.decks) {
			const c = d.cards.find((x) => x.id === id);
			if (c) return c;
		}
		return undefined;
	}

	deckOfCard(cardId: string): Deck | undefined {
		return this.decks.find((d) => d.cards.some((c) => c.id === cardId));
	}

	get stats() {
		return computeStudyStats(this.progress);
	}

	get totalXp() {
		return totalXp(this.progress);
	}

	get mistakeIds() {
		return currentMistakeCardIds(this.progress);
	}

	get fixedMistakeIds() {
		return fixedMistakeCardIds(this.progress);
	}

	get favoriteIds() {
		return favoriteCardIds(this.progress);
	}

	isFavorite(cardId: string): boolean {
		return this.favoriteIds.has(cardId);
	}

	/**
	 * Checks session via GET /api/me and bootstraps catalog, progress, study time, and reviews.
	 * Returns true if signed in, false if 401.
	 */
	async bootstrap(force = false): Promise<boolean> {
		if (this.initialized && !force && this.username && this.catalog) {
			return true;
		}
		this.loading = true;
		this.error = null;
		try {
			const me = await api.getMe();
			this.username = me.username;

			const [catalog, progressPayload, timeResp, reviews] = await Promise.all([
				api.getCatalog(),
				api.getProgress(),
				api.getStudyTime(),
				api.getAllReviews()
			]);

			this.catalog = catalog;
			let state = createEmptyProgressState();
			state.memories = replayMemories(reviews);
			state.dailyTally = buildDailyTallyFromEvents(reviews);
			state = mergeProgressPayload(state, progressPayload);
			state = mergeStudyDays(state, timeResp.days);

			this.progress = state;
			this.initialized = true;
			return true;
		} catch (err) {
			if (err instanceof ApiError && err.status === 401) {
				this.reset();
				return false;
			}
			this.error = err instanceof Error ? err.message : 'Failed to load data';
			return true;
		} finally {
			this.loading = false;
		}
	}

	reset() {
		this.username = null;
		this.catalog = null;
		this.progress = createEmptyProgressState();
		this.initialized = false;
		this.error = null;
	}

	async signOut(): Promise<void> {
		try {
			await api.signOut();
		} finally {
			this.reset();
		}
	}

	async recordReview(
		cardId: string,
		rating: Rating,
		updatesMistakes = true
	): Promise<{ xpEarned: number }> {
		const { state, event, xpEarned } = recordReviewInState(this.progress, {
			cardId,
			rating,
			deviceId: this.deviceId,
			updatesMistakes
		});
		this.progress = state;

		// Fire live API pushes in parallel
		void Promise.all([
			api.postReviews([event]),
			api.putProgress(toProgressPayload(this.progress)).then((merged) => {
				this.progress = mergeProgressPayload(this.progress, merged);
			})
		]).catch((err) => {
			console.warn('Sync review/progress failed:', err);
		});

		return { xpEarned };
	}

	/** XP earned outside the review log (verb practice). */
	async awardXp(xp: number): Promise<void> {
		if (xp <= 0) return;
		this.progress = addXpInState(this.progress, this.deviceId, xp);
		try {
			const merged = await api.putProgress(toProgressPayload(this.progress));
			this.progress = mergeProgressPayload(this.progress, merged);
		} catch (err) {
			console.warn('Sync XP failed:', err);
		}
	}

	async addStudyTime(seconds: number): Promise<void> {
		if (seconds <= 0) return;
		const { state, date, totalSeconds } = addStudySecondsInState(this.progress, seconds);
		this.progress = state;
		try {
			await api.putStudyTime(date, totalSeconds);
		} catch (err) {
			console.warn('Sync study time failed:', err);
		}
	}

	async toggleFavorite(cardId: string): Promise<void> {
		this.progress = toggleFavoriteInState(this.progress, cardId);
		try {
			const merged = await api.putProgress(toProgressPayload(this.progress));
			this.progress = mergeProgressPayload(this.progress, merged);
		} catch (err) {
			console.warn('Sync favorite failed:', err);
		}
	}

	async setFocusDeck(deckId: string | null): Promise<void> {
		this.progress = setFocusDeckInState(this.progress, deckId);
		try {
			const merged = await api.putProgress(toProgressPayload(this.progress));
			this.progress = mergeProgressPayload(this.progress, merged);
		} catch (err) {
			console.warn('Sync focus deck failed:', err);
		}
	}

	async importCatalog(payload: CatalogImport): Promise<CatalogImportResult> {
		const res = await api.importCatalog(payload);
		this.catalog = await api.getCatalog();
		return res;
	}

	async deleteUserCategory(categoryId: string): Promise<void> {
		await api.deleteUserCategory(categoryId);
		this.catalog = await api.getCatalog();
	}
}

export const app = new AppStore();
