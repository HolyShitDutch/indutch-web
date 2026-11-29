import {
	isNewMemory,
	LEVEL_ORDER,
	parseLevel,
	type Card,
	type Deck,
	type Level,
	type Memory
} from './types';

export function reviewCardsInDeck(
	deck: Deck,
	memories: ReadonlyMap<string, Memory>,
	nowMs: number
): Card[] {
	return deck.cards.filter((card) => {
		const m = memories.get(card.id);
		return !isNewMemory(m) && m !== undefined && m.due <= nowMs;
	});
}

export function reviewCardsInDecks(
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>,
	nowMs: number
): Card[] {
	const seen = new Set<string>();
	const due: { card: Card; due: number }[] = [];

	for (const deck of decks) {
		for (const card of deck.cards) {
			if (seen.has(card.id)) continue;
			const m = memories.get(card.id);
			if (!isNewMemory(m) && m !== undefined && m.due <= nowMs) {
				seen.add(card.id);
				due.push({ card, due: m.due });
			}
		}
	}

	due.sort((a, b) => a.due - b.due);
	return due.map((x) => x.card);
}

export function newCardsInDeck(deck: Deck, memories: ReadonlyMap<string, Memory>): Card[] {
	return deck.cards.filter((card) => isNewMemory(memories.get(card.id)));
}

export function learnedCardsInDeck(deck: Deck, memories: ReadonlyMap<string, Memory>): Card[] {
	return deck.cards.filter((card) => !isNewMemory(memories.get(card.id)));
}

export function allLearnedCards(
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>
): Card[] {
	const seen = new Set<string>();
	const result: Card[] = [];
	for (const deck of decks) {
		for (const card of deck.cards) {
			if (!seen.has(card.id) && !isNewMemory(memories.get(card.id))) {
				seen.add(card.id);
				result.push(card);
			}
		}
	}
	return result;
}

export function nextNewWords(
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>
): { deck: Deck | null; cards: Card[] } {
	let bestDeck: Deck | null = null;
	let bestLevel: Level | null = null;

	for (const deck of decks) {
		const newInDeck = newCardsInDeck(deck, memories);
		if (newInDeck.length === 0) continue;

		let minLevel: Level = parseLevel(newInDeck[0].level);
		for (const c of newInDeck) {
			const lvl = parseLevel(c.level);
			if (LEVEL_ORDER[lvl] < LEVEL_ORDER[minLevel]) {
				minLevel = lvl;
			}
		}

		if (bestLevel === null || LEVEL_ORDER[minLevel] < LEVEL_ORDER[bestLevel]) {
			bestLevel = minLevel;
			bestDeck = deck;
		}
	}

	if (!bestDeck || !bestLevel) {
		return { deck: null, cards: [] };
	}

	const cards = newCardsInDeck(bestDeck, memories).filter(
		(c) => parseLevel(c.level) === bestLevel
	);
	return { deck: bestDeck, cards };
}

export function lastStudiedOfDeck(
	deck: Deck,
	memories: ReadonlyMap<string, Memory>
): number | null {
	let maxTs: number | null = null;
	for (const card of deck.cards) {
		const m = memories.get(card.id);
		if (m && m.lastReview !== null) {
			if (maxTs === null || m.lastReview > maxTs) {
				maxTs = m.lastReview;
			}
		}
	}
	return maxTs;
}

export function activeFocusDeck(
	decks: readonly Deck[],
	focusDeckId: string | null,
	memories: ReadonlyMap<string, Memory>
): Deck | null {
	if (!focusDeckId) return null;
	const found = decks.find((d) => d.id === focusDeckId);
	if (!found) return null;
	return newCardsInDeck(found, memories).length > 0 ? found : null;
}

export function homeDeck(
	decks: readonly Deck[],
	focusDeckId: string | null,
	deckStarts: Readonly<Record<string, number>>,
	memories: ReadonlyMap<string, Memory>
): Deck | null {
	const active = activeFocusDeck(decks, focusDeckId, memories);
	if (active) return active;

	let latestStartedDeck: Deck | null = null;
	let latestStartedAt = -Infinity;
	for (const deck of decks) {
		const startedAt = deckStarts[deck.id];
		if (startedAt !== undefined && newCardsInDeck(deck, memories).length > 0) {
			if (startedAt > latestStartedAt) {
				latestStartedAt = startedAt;
				latestStartedDeck = deck;
			}
		}
	}
	if (latestStartedDeck) return latestStartedDeck;

	return nextNewWords(decks, memories).deck;
}

export function unitLesson(
	deck: Deck,
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>,
	nowMs: number
): { reviews: Card[]; newCards: Card[] } {
	const newCards = newCardsInDeck(deck, memories);
	if (newCards.length > 0) {
		return {
			reviews: reviewCardsInDecks(decks, memories, nowMs),
			newCards
		};
	}

	// No new words left in this unit: its own due reviews first, then others
	const ownDue = reviewCardsInDeck(deck, memories, nowMs);
	const ownIds = new Set(ownDue.map((c) => c.id));
	const otherDue = reviewCardsInDecks(decks, memories, nowMs).filter((c) => !ownIds.has(c.id));
	return {
		reviews: [...ownDue, ...otherDue],
		newCards: []
	};
}

export function studyEverything(
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>,
	nowMs: number
): { reviews: Card[]; newCards: Card[]; nextDeck: Deck | null } {
	const reviews = reviewCardsInDecks(decks, memories, nowMs);
	const { deck: nextDeck, cards: newCards } = nextNewWords(decks, memories);
	return { reviews, newCards, nextDeck };
}

export function unfinishedDecks(
	decks: readonly Deck[],
	memories: ReadonlyMap<string, Memory>,
	home: Deck | null,
	deckStarts: Readonly<Record<string, number>>,
	hiddenFromHome: Readonly<Record<string, number>>,
	limit = 3
): Deck[] {
	const candidates: { deck: Deck; started: number; studied: number }[] = [];

	for (const deck of decks) {
		if (home && deck.id === home.id) continue;
		const studied = lastStudiedOfDeck(deck, memories);
		if (studied === null) continue;
		const learned = learnedCardsInDeck(deck, memories).length;
		if (learned >= deck.cards.length) continue;

		const started = deckStarts[deck.id];
		const hiddenAt = hiddenFromHome[deck.id];
		if (hiddenAt !== undefined && (started === undefined || started <= hiddenAt)) {
			continue;
		}

		candidates.push({
			deck,
			started: started ?? -Infinity,
			studied
		});
	}

	candidates.sort((a, b) => {
		if (b.started !== a.started) return b.started - a.started;
		return b.studied - a.studied;
	});

	return candidates.slice(0, limit).map((c) => c.deck);
}

export function upcomingCards(
	decks: readonly Deck[],
	focusDeckId: string | null,
	deckStarts: Readonly<Record<string, number>>,
	memories: ReadonlyMap<string, Memory>,
	nowMs: number,
	limit = 15
): Card[] {
	const home = homeDeck(decks, focusDeckId, deckStarts, memories);
	const next = home
		? unitLesson(home, decks, memories, nowMs)
		: studyEverything(decks, memories, nowMs);

	const newSlice = next.newCards.slice(0, Math.min(5, limit));
	const reviewSlice = next.reviews.slice(0, Math.max(0, limit - newSlice.length));
	return [...newSlice, ...reviewSlice];
}
