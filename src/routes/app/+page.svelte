<script lang="ts">
	import {
		homeDeck,
		learnedCardsInDeck,
		studyEverything,
		unfinishedDecks,
		unitLesson
	} from '$lib/domain/selection';
	import { MAX_NEW_CARDS, MAX_REVIEWS } from '$lib/domain/lessonBuilder';
	import { resolveText } from '$lib/domain/types';
	import { verbItems } from '$lib/domain/verbs';
	import { verbs } from '$lib/stores/verbs.svelte';
	import { formatDurationHMM, formatMinutesLabel, t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { tick } from 'svelte';
	import { categoryIcon } from '$lib/icons/categoryIcon';
	import {
		ChevronRight,
		ClipboardList,
		Flame,
		LayoutGrid,
		Play,
		Star,
		Timer,
		X,
		Zap
	} from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let nowMs = $derived(Date.now());

	let currentHomeDeck = $derived(
		homeDeck(
			app.decks,
			app.progress.focusDeck?.deckId ?? null,
			settings.deckStarts,
			app.progress.memories
		)
	);

	let homeCategory = $derived(
		currentHomeDeck
			? app.categories.find((c) => c.id === currentHomeDeck.categoryId)
			: undefined
	);

	let HomeCategoryIcon = $derived(categoryIcon(homeCategory?.symbol));

	let homeLearnedCount = $derived(
		currentHomeDeck ? learnedCardsInDeck(currentHomeDeck, app.progress.memories).length : 0
	);

	let homeLessonCounts = $derived.by(() => {
		if (currentHomeDeck) {
			const ul = unitLesson(currentHomeDeck, app.decks, app.progress.memories, nowMs);
			return {
				reviews: Math.min(ul.reviews.length, MAX_REVIEWS),
				newWords: Math.min(ul.newCards.length, MAX_NEW_CARDS)
			};
		}
		const se = studyEverything(app.decks, app.progress.memories, nowMs);
		return {
			reviews: Math.min(se.reviews.length, MAX_REVIEWS),
			newWords: Math.min(se.newCards.length, MAX_NEW_CARDS)
		};
	});

	let unfinished = $derived(
		unfinishedDecks(
			app.decks,
			app.progress.memories,
			currentHomeDeck,
			settings.deckStarts,
			settings.hiddenFromHome,
			3
		)
	);

	$effect.pre(() => {
		if (app.username) verbs.open(app.username);
	});

	let verbCounts = $derived.by(() => {
		let due = 0;
		let fresh = 0;
		for (const item of verbItems(app.decks)) {
			const m = verbs.memories.get(item.card.id);
			if (!m || m.lastReview === null) fresh++;
			else if (m.due <= nowMs) due++;
		}
		return { due, fresh };
	});

	let stats = $derived(app.stats);
	let goalSec = $derived(settings.dailyGoalMinutes * 60);
	let goalPct = $derived(goalSec > 0 ? Math.min(100, (stats.todaySeconds / goalSec) * 100) : 0);

	async function hideDeck(deckId: string) {
		settings.hideDeckFromHome(deckId);
		// The row and its focused button disappear; keep focus on the page (WCAG 2.4.3).
		await tick();
		const active = document.activeElement;
		if (!active || active === document.body || !active.isConnected) {
			document.getElementById('main')?.focus();
		}
	}
</script>

<svelte:head>
	<title>{t(lang, 'navHome')} · InDutch</title>
</svelte:head>

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 outline-none sm:px-6 sm:py-8">
	<h1 class="sr-only">{t(lang, 'navHome')}</h1>

	<!-- Choose a category -->
	<a
		href="/app/decks"
		class="card-surface flex items-center justify-between rounded-2xl px-5 py-4 transition hover:border-accent-orange active:scale-[0.99]"
	>
		<div class="flex items-center gap-3">
			<span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-orange/15 text-accent-orange-text" aria-hidden="true">
				<LayoutGrid size={20} strokeWidth={2.25} aria-hidden="true" />
			</span>
			<span class="font-bold">{t(lang, 'chooseCategory')}</span>
		</div>
		<ChevronRight size={20} class="text-[var(--text-muted)]" aria-hidden="true" />
	</a>

	<a
		href="/app/verbs"
		class="card-surface flex items-center justify-between rounded-2xl px-5 py-4 transition hover:border-accent-cyan active:scale-[0.99]"
	>
		<div class="flex items-center gap-3">
			<span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-cyan/15 text-accent-cyan-text" aria-hidden="true">
				<ClipboardList size={20} strokeWidth={2.25} aria-hidden="true" />
			</span>
			<span>
				<span class="block font-bold">{t(lang, 'verbsTitle')}</span>
				<span class="block text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
					{t(lang, 'verbsHomeLabel', { d: verbCounts.due, n: verbCounts.fresh })}
				</span>
			</span>
		</div>
		<ChevronRight size={20} class="text-[var(--text-muted)]" aria-hidden="true" />
	</a>

	<!-- Main Unit Card (In progress / Up next / Every word met) -->
	<section class="space-y-2.5">
		{#if currentHomeDeck}
			<h2 class="px-1 text-lg font-extrabold">
				{homeLearnedCount > 0 ? t(lang, 'inProgress') : t(lang, 'upNext')}
			</h2>
			<a
				href={`/app/lesson?deck=${encodeURIComponent(currentHomeDeck.id)}`}
				class="card-surface group block rounded-3xl p-6 transition hover:border-accent-orange active:scale-[0.99]"
			>
				<div class="flex items-start justify-between gap-4">
					<div class="space-y-1">
						{#if homeCategory}
							<p class="flex items-center gap-1.5 text-xs font-bold tracking-wider text-accent-orange-text uppercase">
								<HomeCategoryIcon size={14} strokeWidth={2.5} aria-hidden="true" />
								{resolveText(homeCategory.name, lang)}
							</p>
						{/if}
						<h3 class="text-2xl font-black tracking-tight group-hover:text-accent-orange-text transition">
							{resolveText(currentHomeDeck.name, lang)}
						</h3>
					</div>
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-orange to-accent-magenta text-on-accent shadow-lg"
						aria-hidden="true"
					>
						<Play size={20} fill="currentColor" strokeWidth={2} class="translate-x-px" aria-hidden="true" />
					</span>
				</div>

				<!-- Progress bar -->
				<div class="mt-5">
					<div class="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
						<div
							class="h-full rounded-full bg-gradient-to-r from-accent-lime to-accent-cyan transition-all"
							style="width: {Math.round((homeLearnedCount / Math.max(1, currentHomeDeck.cards.length)) * 100)}%"
						></div>
					</div>
					<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
						<span class="tabular-nums font-medium">
							{t(lang, 'wordsLearned', { n: homeLearnedCount, m: currentHomeDeck.cards.length })}
						</span>
						<span class="tabular-nums font-bold text-accent-cyan-text">
							{t(lang, 'lessonSummary', {
								r: homeLessonCounts.reviews,
								n: homeLessonCounts.newWords
							})}
						</span>
					</div>
				</div>
			</a>
		{:else if app.decks.length > 0}
			<h2 class="px-1 text-lg font-extrabold">{t(lang, 'studyEverything')}</h2>
			<a
				href="/app/lesson?source=everything"
				class="card-surface block rounded-3xl p-6 transition hover:border-accent-cyan"
			>
				<p class="text-xl font-black">{t(lang, 'everyWordMet')}</p>
				<p class="mt-2 text-sm font-bold text-accent-cyan-text">
					{t(lang, 'lessonSummary', {
						r: homeLessonCounts.reviews,
						n: 0
					})}
				</p>
			</a>
		{:else}
			<div class="card-surface rounded-3xl p-6 text-center text-[var(--text-secondary)]">
				{t(lang, 'noUnits')}
			</div>
		{/if}
	</section>

	<!-- Unfinished Units -->
	{#if unfinished.length > 0}
		<section class="space-y-2.5">
			<h2 class="px-1 text-lg font-extrabold">{t(lang, 'unfinished')}</h2>
			<div class="space-y-2">
				{#each unfinished as deck}
					{@const learned = learnedCardsInDeck(deck, app.progress.memories).length}
					{@const total = deck.cards.length}
					<div class="card-surface flex items-center gap-3 rounded-2xl p-4">
						<a
							href={`/app/lesson?deck=${encodeURIComponent(deck.id)}`}
							class="min-w-0 flex-1 space-y-2"
						>
							<div class="flex items-center justify-between gap-2">
								<span class="truncate font-bold">{resolveText(deck.name, lang)}</span>
								<span class="tabular-nums text-xs font-semibold text-[var(--text-secondary)]">
									{learned}/{total}
								</span>
							</div>
							<div class="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
								<div
									class="h-full rounded-full bg-gradient-to-r from-accent-lime to-accent-cyan"
									style="width: {Math.round((learned / Math.max(1, total)) * 100)}%"
								></div>
							</div>
						</a>
						<button
							type="button"
							onclick={() => hideDeck(deck.id)}
							class="inline-flex min-h-8 min-w-8 items-center justify-center rounded-xl p-2 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
							title={t(lang, 'hideFromHome')}
							aria-label={`${t(lang, 'hideFromHome')}: ${resolveText(deck.name, lang)}`}
						>
							<X size={16} strokeWidth={2.5} aria-hidden="true" />
						</button>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Stats Summary Card -->
	<a
		href="/app/stats"
		class="card-surface block rounded-3xl p-5 transition hover:border-accent-cyan active:scale-[0.99]"
	>
		<div class="grid grid-cols-3 gap-3 text-center">
			<div class="space-y-1">
				<div
					class="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-magenta/15 text-accent-magenta-text" aria-hidden="true"
				>
					<Flame size={20} strokeWidth={2.25} aria-hidden="true" />
				</div>
				<div class="tabular-nums text-2xl font-black">{stats.currentStreak}</div>
				<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'dayStreak')}</div>
			</div>

			<div class="space-y-1">
				<div
					class="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-cyan/15 text-accent-cyan-text" aria-hidden="true"
				>
					<Timer size={20} strokeWidth={2.25} aria-hidden="true" />
				</div>
				<div class="tabular-nums text-2xl font-black">{formatDurationHMM(stats.todaySeconds)}</div>
				<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'today')}</div>
			</div>

			<div class="space-y-1">
				<div
					class="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-orange/15 text-accent-orange-text" aria-hidden="true"
				>
					<Star size={20} strokeWidth={2.25} aria-hidden="true" />
				</div>
				<div class="tabular-nums text-2xl font-black">{app.totalXp}</div>
				<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'xp')}</div>
			</div>
		</div>

		{#if settings.dailyGoalMinutes > 0}
			<div class="mt-4 space-y-1.5">
				<div class="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" aria-hidden="true">
					<div
						class="h-full rounded-full bg-gradient-to-r from-accent-orange to-accent-magenta transition-all"
						style="width: {goalPct}%"
					></div>
				</div>
				<p class="text-center text-xs text-[var(--text-secondary)]">
					{t(lang, 'goalPerDay', { g: formatMinutesLabel(settings.dailyGoalMinutes, lang) })}
				</p>
			</div>
		{/if}
	</a>

	<!-- Mistakes & Favorites Tiles -->
	<div class="grid grid-cols-2 gap-3.5">
		<a
			href="/app/words/mistakes"
			class="card-surface flex flex-col justify-between rounded-3xl p-5 transition hover:border-accent-orange active:scale-[0.98]"
		>
			<div class="flex items-center justify-between">
				<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-orange/15 text-accent-orange-text" aria-hidden="true">
					<Zap size={20} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<span class="tabular-nums text-2xl font-black">{app.mistakeIds.length}</span>
			</div>
			<p class="mt-4 font-bold">{t(lang, 'mistakes')}</p>
		</a>

		<a
			href="/app/words/favorites"
			class="card-surface flex flex-col justify-between rounded-3xl p-5 transition hover:border-accent-magenta active:scale-[0.98]"
		>
			<div class="flex items-center justify-between">
				<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-magenta/15 text-accent-magenta-text" aria-hidden="true">
					<Star size={20} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<span class="tabular-nums text-2xl font-black">{app.favoriteIds.size}</span>
			</div>
			<p class="mt-4 font-bold">{t(lang, 'favorites')}</p>
		</a>
	</div>
</main>
