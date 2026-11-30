import { browser } from '$app/environment';
import { replayMemories } from '$lib/domain/fsrs';
import { xpForRating } from '$lib/domain/progress';
import { RatingValue, type Memory, type Rating, type ReviewEvent } from '$lib/domain/types';
import { app } from './app.svelte';

// Verb-form reviews have their own FSRS memories, separate from the words'. The API's
// review log has one memory per card, so these stay in this browser until it can tell
// the two apart.
const KEY_PREFIX = 'indutch_verb_reviews_v1:';

function load(key: string): ReviewEvent[] {
	if (!browser) return [];
	try {
		const raw = localStorage.getItem(key);
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		return Array.isArray(parsed) ? (parsed as ReviewEvent[]) : [];
	} catch {
		return [];
	}
}

class VerbStore {
	events = $state<ReviewEvent[]>([]);
	private key: string | null = null;
	private listening = false;

	memories = $derived<Map<string, Memory>>(replayMemories(this.events));

	/** The last rating per verb; a verb whose last answer was wrong is a mistake. */
	lastRatings = $derived.by(() => {
		const last = new Map<string, { at: string; rating: Rating }>();
		for (const ev of this.events) {
			const prev = last.get(ev.cardId);
			if (!prev || ev.reviewedAt >= prev.at) last.set(ev.cardId, { at: ev.reviewedAt, rating: ev.rating });
		}
		return last;
	});

	mistakeIds = $derived(
		new Set(
			[...this.lastRatings].filter(([, v]) => v.rating === RatingValue.Again).map(([id]) => id)
		)
	);

	/** Loads (or refreshes) the log of the signed-in account. */
	open(username: string) {
		const key = KEY_PREFIX + username;
		this.key = key;
		this.events = load(key);
		if (browser && !this.listening) {
			this.listening = true;
			window.addEventListener('storage', (e) => {
				if (this.key && e.key === this.key) {
					this.events = load(this.key);
				}
			});
		}
	}

	record(cardId: string, rating: Rating): number {
		const event: ReviewEvent = {
			id: crypto.randomUUID(),
			cardId,
			rating,
			reviewedAt: new Date().toISOString(),
			deviceId: app.deviceId
		};
		// Another tab may have saved answers since this one loaded: keep them.
		const stored = browser && this.key ? load(this.key) : [];
		const storedIds = new Set(stored.map((e) => e.id));
		this.events = [...stored, ...this.events.filter((e) => !storedIds.has(e.id)), event];
		if (browser && this.key) {
			try {
				localStorage.setItem(this.key, JSON.stringify(this.events));
			} catch (err) {
				console.warn('Saving verb reviews failed:', err);
			}
		}
		const xp = xpForRating(rating);
		void app.awardXp(xp);
		return xp;
	}
}

export const verbs = new VerbStore();
