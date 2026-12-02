<script lang="ts">
	import { page } from '$app/state';
	import ExampleBlock from '$lib/components/ExampleBlock.svelte';
	import SpeakControls from '$lib/components/SpeakControls.svelte';
	import { speaker } from '$lib/domain/speaker';
	import { RatingValue, resolveText, type Card } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { tick } from 'svelte';
	import { Check, ChevronDown, ChevronLeft, CircleCheck, GalleryVerticalEnd, Star } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $derived(settings.meaningLang);
	let kind = $derived(page.params.kind === 'favorites' ? 'favorites' : 'mistakes');

	let expandedIds = $state<Set<string>>(new Set());

	function toggleExpand(id: string) {
		const next = new Set(expandedIds);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		expandedIds = next;
	}

	let mistakeCards = $derived(
		app.mistakeIds.map((id) => app.cardById(id)).filter((c): c is Card => c !== undefined)
	);

	let fixedCards = $derived(
		app.fixedMistakeIds.map((id) => app.cardById(id)).filter((c): c is Card => c !== undefined)
	);

	let favoriteCards = $derived.by(() => {
		const favs = app.favoriteIds;
		const list: Card[] = [];
		for (const d of app.decks) {
			for (const c of d.cards) {
				if (favs.has(c.id)) list.push(c);
			}
		}
		return list;
	});

	let practiceCount = $derived(
		kind === 'mistakes' ? mistakeCards.length : favoriteCards.length
	);

	/** The row (and its focused button) disappears; keep focus inside the page (WCAG 2.4.3). */
	async function keepFocus() {
		await tick();
		const active = document.activeElement;
		if (!active || active === document.body || !active.isConnected) {
			document.getElementById('main')?.focus();
		}
	}

	async function markGotIt(card: Card) {
		speaker.playChime('correct');
		await app.recordReview(card.id, RatingValue.Good, true);
		await keepFocus();
	}

	async function removeFav(card: Card) {
		await app.toggleFavorite(card.id);
		await keepFocus();
	}
</script>

<svelte:head>
	<title>{kind === 'mistakes' ? t(lang, 'mistakes') : t(lang, 'favorites')} · InDutch</title>
</svelte:head>

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-28 outline-none sm:px-6 sm:py-8">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black tracking-tight">
			{kind === 'mistakes' ? t(lang, 'mistakes') : t(lang, 'favorites')}
		</h1>
		<a
			href="/app"
			class="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] px-3.5 py-1.5 text-sm font-bold text-[var(--text-secondary)]"
		>
			<ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
			{t(lang, 'backHome')}
		</a>
	</div>

	{#if kind === 'mistakes'}
		{#if mistakeCards.length === 0 && fixedCards.length === 0}
			<div class="card-surface flex flex-col items-center rounded-3xl p-10 text-center">
				<div class="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-accent-lime/20 text-accent-lime-text" aria-hidden="true">
					<CircleCheck size={40} strokeWidth={2} aria-hidden="true" />
				</div>
				<h2 class="text-xl font-black">{t(lang, 'nothingHereYet')}</h2>
				<p class="mt-2 text-sm text-[var(--text-secondary)]">{t(lang, 'mistakesEmptyBody')}</p>
			</div>
		{:else}
			{#if mistakeCards.length > 0}
				<section class="space-y-2.5">
					<h2 class="px-1 text-sm font-extrabold text-accent-orange-text">{t(lang, 'stillTricky')}</h2>
					<div class="space-y-2">
						{#each mistakeCards as card (card.id)}
							{@const deck = app.deckOfCard(card.id)}
							{@const open = expandedIds.has(card.id)}
							<div class="card-surface overflow-hidden rounded-2xl">
								<div class="flex items-center gap-3 px-4 py-3.5">
									<button
										type="button"
										onclick={() => toggleExpand(card.id)}
										aria-expanded={open}
										aria-controls={`details-${card.id}`}
										class="min-w-0 flex-1 text-left cursor-pointer"
									>
										<div class="flex flex-wrap items-baseline gap-2">
											<span class="font-bold" lang="nl">{card.dutch}</span>
											{#if card.ipa}
												<span class="font-ipa text-sm text-[var(--text-muted)]">/{card.ipa}/</span>
											{/if}
										</div>
										<p class="text-sm text-[var(--text-secondary)]" lang={meaningLang}>
											{resolveText(card.translation, meaningLang)}
										</p>
										{#if deck}
											<p class="mt-0.5 text-xs text-[var(--text-muted)]">
												{resolveText(deck.name, lang)}
											</p>
										{/if}
									</button>

									<button
										type="button"
										onclick={() => markGotIt(card)}
										class="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent-lime/15 px-3 py-1.5 text-xs font-extrabold text-accent-lime-text ring-1 ring-accent-lime transition hover:bg-accent-lime/20 cursor-pointer"
									>
										<Check size={14} strokeWidth={3} aria-hidden="true" />
										{t(lang, 'gotIt')}
									</button>
								</div>

								{#if open}
									<div id={`details-${card.id}`} class="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-4">
										<SpeakControls {card} />
										<ExampleBlock {card} />
									</div>
								{/if}
							</div>
						{/each}
					</div>
				</section>
			{/if}

			{#if fixedCards.length > 0}
				<section class="space-y-2.5">
					<h2 class="px-1 text-sm font-extrabold text-accent-lime-text">
						{t(lang, 'fixed')}
					</h2>
					<div class="space-y-2">
						{#each fixedCards as card (card.id)}
							{@const open = expandedIds.has(card.id)}
							<div class="card-surface overflow-hidden rounded-2xl">
								<button
									type="button"
									onclick={() => toggleExpand(card.id)}
										aria-expanded={open}
										aria-controls={`details-${card.id}`}
									class="flex w-full items-center justify-between px-4 py-3.5 text-left cursor-pointer"
								>
									<div>
										<span class="font-bold" lang="nl">{card.dutch}</span>
										<p class="text-sm text-[var(--text-secondary)]" lang={meaningLang}>
											{resolveText(card.translation, meaningLang)}
										</p>
									</div>
									<ChevronDown
										size={18}
										strokeWidth={2.5}
										class="shrink-0 text-[var(--text-muted)] transition-transform motion-reduce:transition-none {open ? 'rotate-180' : ''}"
										aria-hidden="true"
									/>
								</button>
								{#if open}
									<div id={`details-${card.id}`} class="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-4">
										<SpeakControls {card} />
										<ExampleBlock {card} />
									</div>
								{/if}
							</div>
						{/each}
					</div>
					<p class="px-2 text-xs text-[var(--text-muted)]">{t(lang, 'fixedFooter')}</p>
				</section>
			{/if}
		{/if}
	{:else if favoriteCards.length === 0}
		<div class="card-surface flex flex-col items-center rounded-3xl p-10 text-center">
			<div class="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-accent-magenta/15 text-accent-magenta-text" aria-hidden="true">
				<Star size={40} strokeWidth={2} aria-hidden="true" />
			</div>
			<h2 class="text-xl font-black">{t(lang, 'nothingHereYet')}</h2>
			<p class="mt-2 text-sm text-[var(--text-secondary)]">{t(lang, 'favoritesEmptyBody')}</p>
		</div>
	{:else}
		<div class="space-y-2">
			{#each favoriteCards as card (card.id)}
				{@const deck = app.deckOfCard(card.id)}
				{@const open = expandedIds.has(card.id)}
				<div class="card-surface overflow-hidden rounded-2xl">
					<div class="flex items-center gap-3 px-4 py-3.5">
						<button
							type="button"
							onclick={() => toggleExpand(card.id)}
										aria-expanded={open}
										aria-controls={`details-${card.id}`}
							class="min-w-0 flex-1 text-left cursor-pointer"
						>
							<div class="flex flex-wrap items-baseline gap-2">
								<span class="font-bold" lang="nl">{card.dutch}</span>
								{#if card.ipa}
									<span class="font-ipa text-sm text-[var(--text-muted)]">/{card.ipa}/</span>
								{/if}
							</div>
							<p class="text-sm text-[var(--text-secondary)]" lang={meaningLang}>
								{resolveText(card.translation, meaningLang)}
							</p>
							{#if deck}
								<p class="mt-0.5 text-xs text-[var(--text-muted)]">
									{resolveText(deck.name, lang)}
								</p>
							{/if}
						</button>
						<button
							type="button"
							onclick={() => removeFav(card)}
							class="shrink-0 rounded-xl bg-accent-magenta/10 px-3 py-1.5 text-xs font-bold text-accent-magenta-text ring-1 ring-accent-magenta hover:bg-accent-magenta/20 cursor-pointer"
						>
							{t(lang, 'removeFavorite')}
						</button>
					</div>
					{#if open}
						<div id={`details-${card.id}`} class="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-4">
							<SpeakControls {card} />
							<ExampleBlock {card} />
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</main>

<!-- Phones: sits on top of the layout's bottom tab bar (3.5rem + its border). -->
{#if practiceCount > 0}
	<div class="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-4 backdrop-blur-md sm:bottom-0 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
		<div class="mx-auto max-w-2xl">
			<a
				href={`/app/flashcards/${kind}`}
				class="glow-orange flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-accent-orange to-accent-magenta py-3.5 text-center text-base font-extrabold text-on-accent transition hover:brightness-110"
			>
				<GalleryVerticalEnd size={20} strokeWidth={2.25} aria-hidden="true" />
				{t(lang, 'practiceFlashcards')} ({practiceCount})
			</a>
		</div>
	</div>
{/if}
