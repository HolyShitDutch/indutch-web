<script lang="ts">
	import {
		homeDeck,
		learnedCardsInDeck,
		newCardsInDeck,
		reviewCardsInDeck
	} from '$lib/domain/selection';
	import { deckLevels, formatLevelRange, resolveText } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { categoryIcon } from '$lib/icons/categoryIcon';
	import { ChevronRight, Rocket, Star } from 'lucide-svelte';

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

	let inProgressDeckId = $derived(
		currentHomeDeck && learnedCardsInDeck(currentHomeDeck, app.progress.memories).length > 0
			? currentHomeDeck.id
			: null
	);

	let decksByCategory = $derived(
		app.categories.map((cat) => ({
			category: cat,
			icon: categoryIcon(cat.symbol),
			decks: app.decks.filter((d) => d.categoryId === cat.id)
		}))
	);
</script>

<svelte:head>
	<title>{t(lang, 'allUnits')} · InDutch</title>
</svelte:head>

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 outline-none sm:px-6 sm:py-8">
	<h1 class="text-3xl font-black tracking-tight">{t(lang, 'allUnits')}</h1>

	<!-- Study everything -->
	<div class="space-y-1.5">
		<a
			href="/app/lesson?source=everything"
			class="card-surface flex items-center justify-between rounded-2xl px-5 py-4 transition hover:border-accent-cyan active:scale-[0.99]"
		>
			<div class="flex items-center gap-3">
				<span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-cyan/15 text-accent-cyan-text" aria-hidden="true">
					<Rocket size={20} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<span class="font-bold">{t(lang, 'studyEverything')}</span>
			</div>
			<ChevronRight size={20} class="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
		</a>
		<p class="px-2 text-xs text-[var(--text-muted)]">{t(lang, 'studyEverythingFooter')}</p>
	</div>

	<!-- Favorites -->
	{#if app.favoriteIds.size > 0}
		<a
			href="/app/lesson?source=favorites"
			class="card-surface flex items-center justify-between rounded-2xl px-5 py-4 transition hover:border-accent-magenta active:scale-[0.99]"
		>
			<div class="flex items-center gap-3">
				<span class="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-magenta/15 text-accent-magenta-text" aria-hidden="true">
					<Star size={20} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<span class="font-bold">{t(lang, 'favorites')}</span>
			</div>
			<div class="flex items-center gap-2">
				<span class="tabular-nums text-sm font-bold text-[var(--text-secondary)]">
					<span class="sr-only">·</span>
					{app.favoriteIds.size}
				</span>
				<ChevronRight size={20} class="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
			</div>
		</a>
	{/if}

	<!-- Category Sections -->
	{#each decksByCategory as group}
		{#if group.decks.length > 0}
			{@const CategoryIcon = group.icon}
			<section class="space-y-2.5">
				<h2 class="flex items-center gap-2 px-1 text-sm font-extrabold tracking-wide text-accent-orange-text uppercase">
					<CategoryIcon size={16} strokeWidth={2.5} aria-hidden="true" />
					{resolveText(group.category.name, lang)}
				</h2>
				<div class="space-y-2">
					{#each group.decks as deck}
						{@const due = reviewCardsInDeck(deck, app.progress.memories, nowMs).length}
						{@const newCnt = newCardsInDeck(deck, app.progress.memories).length}
						{@const isCurrent = deck.id === inProgressDeckId}
						{@const levelStr = formatLevelRange(deckLevels(deck))}
						<a
							href={`/app/lesson?deck=${encodeURIComponent(deck.id)}`}
							class="card-surface flex items-center justify-between gap-3 rounded-2xl px-5 py-4 transition active:scale-[0.99] {isCurrent
								? 'border-accent-orange bg-accent-orange/10'
								: 'hover:border-accent-orange'}"
						>
							<div class="min-w-0 space-y-1">
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-bold">{resolveText(deck.name, lang)}</span>
									{#if levelStr}
										<span
											class="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]"
										>
											{levelStr}
										</span>
									{/if}
								</div>
								{#if isCurrent}
									<span
										class="inline-block rounded-full bg-accent-orange px-2.5 py-0.5 text-[11px] font-bold text-on-accent"
									>
										{t(lang, 'inProgress')}
									</span>
								{/if}
							</div>

							<div class="flex shrink-0 items-center gap-2.5">
								{#if due > 0}
									<span
										class="tabular-nums rounded-full bg-accent-cyan/15 px-3 py-1 text-xs font-extrabold text-accent-cyan-text"
									>
										{t(lang, 'dueCount', { n: due })}
									</span>
								{:else if newCnt > 0}
									<span class="tabular-nums text-xs font-semibold text-[var(--text-secondary)]">
										{t(lang, 'newCount', { n: newCnt })}
									</span>
								{/if}
								<ChevronRight size={20} class="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
							</div>
						</a>
					{/each}
				</div>
			</section>
		{/if}
	{/each}
</main>
