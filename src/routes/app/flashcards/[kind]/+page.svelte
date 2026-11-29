<script lang="ts">
	import { page } from '$app/state';
	import { hasModifier, isInteractiveTarget, isTextEntryTarget } from '$lib/a11y/keys';
	import ConjugationModal from '$lib/components/ConjugationModal.svelte';
	import ExampleBlock from '$lib/components/ExampleBlock.svelte';
	import SpeakControls from '$lib/components/SpeakControls.svelte';
	import { speaker } from '$lib/domain/speaker';
	import { RatingValue, resolveText, type Card } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import {
		ArrowLeftRight,
		Check,
		ChevronLeft,
		ChevronRight,
		ClipboardList,
		RotateCcw,
		Shuffle,
		Trophy
	} from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $derived(settings.meaningLang);
	let kind = $derived(page.params.kind === 'favorites' ? 'favorites' : 'mistakes');

	let cards = $state<Card[]>([]);
	let index = $state(0);
	let flipped = $state(false);
	let graded = $state<Map<string, boolean>>(new Map());
	let finished = $state(false);
	let showConjugation = $state(false);
	let lastTapMs = Date.now();
	let flipBtnEl = $state<HTMLButtonElement | null>(null);
	let doneHeadingEl = $state<HTMLElement | null>(null);
	let firstGradeBtnEl = $state<HTMLButtonElement | null>(null);

	let currentCard = $derived(cards[index] ?? null);
	let rememberedCount = $derived(
		Array.from(graded.values()).filter(Boolean).length
	);

	function recordStudyDelta() {
		const now = Date.now();
		const delta = Math.min((now - lastTapMs) / 1000, 60);
		lastTapMs = now;
		if (delta >= 1) void app.addStudyTime(delta);
	}

	function loadSnapshot() {
		let list: Card[] = [];
		if (kind === 'mistakes') {
			list = app.mistakeIds
				.map((id) => app.cardById(id))
				.filter((c): c is Card => c !== undefined);
		} else {
			const favs = app.favoriteIds;
			for (const d of app.decks) {
				for (const c of d.cards) {
					if (favs.has(c.id)) list.push(c);
				}
			}
		}
		cards = list;
		index = 0;
		flipped = false;
		graded = new Map();
		finished = false;
		if (list[0] && settings.flashcardsDutchFirst) {
			void speaker.speakWord(list[0]);
		}
	}

	function scrollToTop() {
		if (typeof window !== 'undefined') {
			window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
		}
	}

	function shuffleCards() {
		const copy = [...cards];
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		cards = copy;
		index = 0;
		flipped = false;
		void tick().then(scrollToTop);
		if (copy[0] && settings.flashcardsDutchFirst) {
			void speaker.speakWord(copy[0]);
		}
	}

	function swapSides() {
		settings.flashcardsDutchFirst = !settings.flashcardsDutchFirst;
		flipped = false;
	}

	function toggleFlip() {
		if (!currentCard) return;
		recordStudyDelta();
		flipped = !flipped;
		if (flipped && !settings.flashcardsDutchFirst) {
			void speaker.speakWord(currentCard);
		}
		// In Mistakes mode the flip button is replaced by the grade buttons.
		void tick().then(() => {
			const active = document.activeElement;
			if (!active || active === document.body || !active.isConnected) firstGradeBtnEl?.focus();
		});
	}

	function goTo(nextIdx: number) {
		if (nextIdx < 0 || nextIdx >= cards.length) return;
		recordStudyDelta();
		index = nextIdx;
		flipped = false;
		void tick().then(scrollToTop);
		const c = cards[nextIdx];
		if (c && settings.flashcardsDutchFirst) {
			void speaker.speakWord(c);
		} else {
			speaker.stop();
		}
	}

	function gradeMistake(remembered: boolean) {
		if (!currentCard) return;
		recordStudyDelta();
		speaker.playChime(remembered ? 'correct' : 'wrong');
		void app.recordReview(
			currentCard.id,
			remembered ? RatingValue.Good : RatingValue.Again,
			true
		);
		const nextGraded = new Map(graded);
		nextGraded.set(currentCard.id, remembered);
		graded = nextGraded;
		// The grade buttons disappear; keep focus on the card controls (WCAG 2.4.3).
		void tick().then(() => (finished ? doneHeadingEl : flipBtnEl)?.focus());

		// Move to next ungraded card
		const nextUngraded = cards.findIndex((c, i) => i > index && !nextGraded.has(c.id));
		if (nextUngraded !== -1) {
			goTo(nextUngraded);
		} else {
			const firstUngraded = cards.findIndex((c) => !nextGraded.has(c.id));
			if (firstUngraded !== -1) {
				goTo(firstUngraded);
			} else {
				speaker.stop();
				speaker.playChime('complete');
				finished = true;
				void tick().then(scrollToTop);
			}
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (finished || !currentCard || showConjugation) return;
		// Single-key shortcuts are optional (WCAG 2.1.4) and never override a focused
		// control's own Space/Enter or typing (WCAG 2.1.1).
		if (!settings.keyboardShortcuts || hasModifier(e) || e.defaultPrevented) return;
		if (isTextEntryTarget(e.target)) return;
		if (e.key === ' ') {
			if (isInteractiveTarget(e.target)) return;
			e.preventDefault();
			toggleFlip();
		} else if (e.key === 'ArrowRight') {
			goTo(index + 1);
		} else if (e.key === 'ArrowLeft') {
			goTo(index - 1);
		} else if (kind === 'mistakes' && flipped && !graded.has(currentCard.id)) {
			if (e.key === '1') gradeMistake(false);
			if (e.key === '2') gradeMistake(true);
		}
	}

	function handleCardClick(e: MouseEvent) {
		// Pointer convenience only; keyboard users flip with the Show answer button.
		if (isInteractiveTarget(e.target)) return;
		toggleFlip();
	}

	onMount(() => {
		loadSnapshot();
	});

	onDestroy(() => {
		speaker.stop();
	});
</script>


<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>{kind === 'mistakes' ? t(lang, 'mistakes') : t(lang, 'favorites')} · Flashcards</title>
</svelte:head>

<div class="flex min-h-screen flex-col">
	<header class="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
		<div class="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
			<a
				href="/app"
				class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
			>
				<ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
				{t(lang, 'backHome')}
			</a>

			<h1 class="text-sm font-extrabold">
				{kind === 'mistakes' ? t(lang, 'mistakes') : t(lang, 'favorites')}
			</h1>

			<div class="flex items-center gap-1.5">
				<button
					type="button"
					onclick={shuffleCards}
					class="inline-flex min-h-8 min-w-8 items-center justify-center rounded-xl bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-bold hover:bg-[var(--bg-card-hover)] cursor-pointer"
					aria-label={t(lang, 'shuffle')}
					title={t(lang, 'shuffle')}
				>
					<Shuffle size={16} strokeWidth={2.5} aria-hidden="true" />
				</button>
				<button
					type="button"
					onclick={swapSides}
					aria-pressed={!settings.flashcardsDutchFirst}
					class="inline-flex min-h-8 min-w-8 items-center justify-center rounded-xl px-2.5 py-1.5 text-xs font-bold cursor-pointer {settings.flashcardsDutchFirst
						? 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-card-hover)]'
						: 'bg-accent-orange/15 text-accent-orange-text ring-2 ring-accent-orange'}"
					aria-label={t(lang, 'swapSides')}
					title={t(lang, 'swapSides')}
				>
					<ArrowLeftRight size={16} strokeWidth={2.5} aria-hidden="true" />
				</button>
			</div>
		</div>
	</header>

	{#if cards.length === 0}
		<main id="main" tabindex="-1" class="flex flex-1 flex-col items-center justify-center px-5 text-center outline-none">
			<h2 class="text-xl font-black">{t(lang, 'nothingHereYet')}</h2>
			<a
				href="/app"
				class="mt-6 rounded-2xl bg-accent-orange px-6 py-3 text-sm font-bold text-on-accent"
			>
				{t(lang, 'backHome')}
			</a>
		</main>
	{:else if finished}
		<main id="main" tabindex="-1" class="flex flex-1 flex-col items-center justify-center px-5 text-center outline-none">
			<div class="mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-accent-lime/20 text-accent-lime-text" aria-hidden="true">
				<Trophy size={48} strokeWidth={2} aria-hidden="true" />
			</div>
			<h2 bind:this={doneHeadingEl} tabindex="-1" class="text-3xl font-black outline-none">{t(lang, 'allDone')}</h2>
			<p class="mt-2 text-lg text-[var(--text-secondary)]">
				{t(lang, 'rememberedCount', { c: rememberedCount, t: cards.length })}
			</p>
			<a
				href="/app"
				class="glow-orange mt-8 rounded-2xl bg-accent-orange px-8 py-3.5 text-base font-extrabold text-on-accent"
			>
				{t(lang, 'done')}
			</a>
		</main>
	{:else if currentCard}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-between px-4 py-6 outline-none">
			<p class="font-mono text-sm font-bold text-[var(--text-secondary)]" role="status" aria-atomic="true">
				{index + 1} / {cards.length}
			</p>

			<!-- 3D Flip Card. Pointer users may click the card; the Show answer button is the
			     keyboard / screen-reader control. The hidden face is inert and aria-hidden. -->
			<div class="perspective-1000 my-4 w-full max-w-lg">
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					id="flashcard"
					onclick={handleCardClick}
					class="preserve-3d relative min-h-[380px] w-full cursor-pointer transition-transform duration-500 {flipped
						? 'rotate-y-180'
						: ''}"
				>
					<!-- Front Face -->
					<div
						inert={flipped}
						aria-hidden={flipped ? 'true' : undefined}
						class="card-surface backface-hidden absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-3xl p-8 text-center"
					>
						{#if settings.flashcardsDutchFirst}
							<h2 class="text-4xl font-black tracking-tight" lang="nl">{currentCard.dutch}</h2>
							{#if currentCard.ipa}
								<p class="font-ipa text-base text-[var(--text-secondary)]">/{currentCard.ipa}/</p>
							{/if}
							<SpeakControls card={currentCard} />
						{:else}
							<h2 class="text-3xl font-black tracking-tight" lang={meaningLang}>
								{resolveText(currentCard.translation, meaningLang)}
							</h2>
						{/if}
						<p class="mt-4 text-xs font-medium text-[var(--text-muted)]">
							{settings.keyboardShortcuts ? t(lang, 'tapToReveal') : t(lang, 'tapToRevealNoKeys')}
						</p>
					</div>

					<!-- Back Face -->
					<div
						inert={!flipped}
						aria-hidden={!flipped ? 'true' : undefined}
						class="card-surface backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto rounded-3xl p-7 text-center"
					>
						{#if currentCard.image}
							<img src={currentCard.image.url} alt="" class="h-28 rounded-2xl object-contain" />
						{/if}
						<h2 class="text-3xl font-black" lang="nl">{currentCard.dutch}</h2>
						<p class="text-xl font-bold text-[var(--text-secondary)]" lang={meaningLang}>
							{resolveText(currentCard.translation, meaningLang)}
						</p>
						<div class="space-y-3">
							<SpeakControls card={currentCard} />
							{#if currentCard.conjugation}
								<button
									type="button"
									onclick={() => (showConjugation = true)}
									class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
								>
									<ClipboardList size={14} strokeWidth={2.5} aria-hidden="true" />
									{t(lang, 'conjugation')}
								</button>
							{/if}
							{#if currentCard.example}
								<div class="border-t border-[var(--border-subtle)] pt-3">
									<ExampleBlock card={currentCard} centered />
								</div>
							{/if}
						</div>
						<span class="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
							{currentCard.level}
						</span>
					</div>
				</div>
			</div>

			<!-- Controls -->
			<div class="w-full max-w-lg space-y-3">
				{#if kind === 'mistakes' && flipped && !graded.has(currentCard.id)}
					<div class="grid grid-cols-2 gap-3">
						<button
							bind:this={firstGradeBtnEl}
							type="button"
							onclick={() => gradeMistake(false)}
							class="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent-magenta py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							<RotateCcw size={18} strokeWidth={2.5} aria-hidden="true" />
							{t(lang, 'stillLearning')}
						</button>
						<button
							type="button"
							onclick={() => gradeMistake(true)}
							class="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent-lime py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							<Check size={18} strokeWidth={3} aria-hidden="true" />
							{t(lang, 'gotIt')}
						</button>
					</div>
				{:else}
					<div class="flex items-center gap-3">
						<button
							type="button"
							disabled={index === 0}
							onclick={() => goTo(index - 1)}
							class="flex h-12 w-16 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] text-lg font-bold disabled:opacity-35 cursor-pointer"
							aria-label={t(lang, 'previousCard')}
						>
							<ChevronLeft size={22} strokeWidth={2.5} aria-hidden="true" />
						</button>
						<button
							bind:this={flipBtnEl}
							type="button"
							onclick={toggleFlip}
							aria-controls="flashcard"
							class="glow-orange h-12 flex-1 rounded-2xl bg-accent-orange text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							{flipped ? t(lang, 'hideAnswer') : t(lang, 'showAnswer')}
						</button>
						<button
							type="button"
							disabled={index === cards.length - 1}
							onclick={() => goTo(index + 1)}
							class="flex h-12 w-16 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] text-lg font-bold disabled:opacity-35 cursor-pointer"
							aria-label={t(lang, 'nextCard')}
						>
							<ChevronRight size={22} strokeWidth={2.5} aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>
		</main>

		{#if currentCard.conjugation}
			<ConjugationModal
				bind:open={showConjugation}
				verb={currentCard.dutch}
				conjugation={currentCard.conjugation}
			/>
		{/if}
	{/if}
</div>
