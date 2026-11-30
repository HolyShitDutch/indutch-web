<script lang="ts">
	import { page } from '$app/state';
	import { hasModifier, isInteractiveTarget, isTextEntryTarget } from '$lib/a11y/keys';
	import ConjugationModal from '$lib/components/ConjugationModal.svelte';
	import ExampleBlock from '$lib/components/ExampleBlock.svelte';
	import SpeakControls from '$lib/components/SpeakControls.svelte';
	import { createNewMemory, retrievability } from '$lib/domain/fsrs';
	import { speaker } from '$lib/domain/speaker';
	import { RatingValue, resolveText, type Rating } from '$lib/domain/types';
	import {
		comesBack,
		filterVerbs,
		formatInterval,
		nextInterval,
		parseVerbFilter,
		participleDisplay,
		pickNext,
		planSession,
		sessionSteps,
		verbItems,
		type LearningCard,
		type VerbStep
	} from '$lib/domain/verbs';
	import { formatDurationMSS, t, type StringKey } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { verbs } from '$lib/stores/verbs.svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import { Check, ChevronLeft, ClipboardList, PartyPopper, RotateCcw, Star, Target, Timer } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $derived(settings.meaningLang);

	type Phase = 'loading' | 'session' | 'done' | 'empty';
	let phase = $state<Phase>('loading');
	let queue = $state<VerbStep[]>([]);
	let learning = $state<LearningCard[]>([]);
	let current = $state<VerbStep | undefined>(undefined);
	let shown = $state(0);
	let revealed = $state(false);
	let extraOnly = $state(false);
	let showConjugation = $state(false);

	let sessionXp = $state(0);
	let reviewed = $state(0);
	let startMs = $state(Date.now());
	let doneSeconds = $state(0);
	let lastActiveMs = Date.now();
	let unsentSeconds = 0;

	function scrollToTop() {
		if (typeof window !== 'undefined') {
			window.scrollTo({ top: 0, behavior: 'instant' });
		}
	}

	let primaryEl = $state<HTMLButtonElement | null>(null);
	let rightEl = $state<HTMLButtonElement | null>(null);

	let isIntro = $derived(current?.kind === 'intro');
	let isNew = $derived(current ? !verbs.memories.get(current.item.card.id)?.lastReview : false);
	let cardsLeft = $derived(
		queue.filter((s) => s.kind === 'review').length +
			learning.length +
			(current?.kind === 'review' ? 1 : 0)
	);

	const ratings: { rating: Rating; label: StringKey; key: string; style: string }[] = [
		{ rating: RatingValue.Again, label: 'gotItWrong', key: '1', style: 'bg-accent-magenta' },
		{ rating: RatingValue.Good, label: 'gotItRight', key: '2', style: 'bg-accent-lime' }
	];

	let intervals = $derived.by(() => {
		if (!current || current.kind !== 'review' || !revealed) return [];
		const memory = verbs.memories.get(current.item.card.id) ?? createNewMemory();
		const now = Date.now();
		return ratings.map((r) => formatInterval(nextInterval(memory, r.rating, now)));
	});

	function start() {
		if (app.username) verbs.open(app.username);
		const filter = parseVerbFilter(page.url.searchParams);
		const chosen = filterVerbs(verbItems(app.decks), filter, verbs.mistakeIds);
		const now = Date.now();
		const plan = filter.mistakesOnly
			? { due: [], fresh: [], extra: chosen }
			: planSession(chosen, verbs.memories, (m) => retrievability(m, now), now);
		extraOnly = !filter.mistakesOnly && plan.extra.length > 0;
		queue = sessionSteps(plan);
		learning = [];
		shown = 0;
		revealed = false;
		sessionXp = 0;
		reviewed = 0;
		startMs = Date.now();
		doneSeconds = 0;
		lastActiveMs = startMs;
		if (queue.length === 0) {
			phase = 'empty';
			return;
		}
		phase = 'session';
		next();
	}

	// Time counts while studying, but a long pause isn't study time. It's sent as it
	// accrues: a closed tab never runs onDestroy.
	function markActive() {
		const now = Date.now();
		unsentSeconds += Math.min(now - lastActiveMs, 60_000) / 1000;
		lastActiveMs = now;
		flushStudyTime();
	}

	// Whole seconds only; the remainder waits for the next flush instead of being lost.
	function flushStudyTime() {
		const seconds = Math.floor(unsentSeconds);
		if (seconds <= 0) return;
		unsentSeconds -= seconds;
		void app.addStudyTime(seconds);
	}

	async function showCard() {
		if (current) void speaker.speakWord(current.item.card);
		await tick();
		primaryEl?.focus();
	}

	function continueIntro() {
		if (!current || current.kind !== 'intro') return;
		markActive();
		next();
	}

	function markAlreadyKnown() {
		if (!current || current.kind !== 'intro') return;
		const cardId = current.item.card.id;
		markActive();
		sessionXp += verbs.record(cardId, RatingValue.Easy);
		reviewed++;
		// Skip the paired review step for this verb since the learner already knows it.
		queue = queue.filter((s) => !(s.kind === 'review' && s.item.card.id === cardId));
		next();
	}

	async function reveal() {
		if (!current || current.kind !== 'review' || revealed) return;
		markActive();
		revealed = true;
		await tick();
		rightEl?.focus();
	}

	function rate(rating: Rating) {
		const step = current;
		if (!step || step.kind !== 'review' || !revealed) return;
		markActive();
		sessionXp += verbs.record(step.item.card.id, rating);
		reviewed++;
		const memory = verbs.memories.get(step.item.card.id);
		if (memory && comesBack(memory)) learning = [...learning, { item: step.item, due: memory.due }];
		revealed = false;
		next();
	}

	function next() {
		const pick = pickNext(queue, learning, Date.now());
		if (!pick) {
			current = undefined;
			doneSeconds = Math.max(0, (Date.now() - startMs) / 1000);
			speaker.stop();
			speaker.playChime('complete');
			phase = 'done';
			scrollToTop();
			return;
		}
		if (pick.from === 'queue') {
			current = queue[pick.index];
			queue = queue.filter((_, i) => i !== pick.index);
		} else {
			current = { kind: 'review', item: learning[pick.index].item };
			learning = learning.filter((_, i) => i !== pick.index);
		}
		shown++;
		scrollToTop();
		void showCard();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (phase !== 'session' || !current || showConjugation) return;
		if (!settings.keyboardShortcuts || hasModifier(e) || e.defaultPrevented) return;
		if (isTextEntryTarget(e.target)) return;
		if (current.kind === 'intro') {
			if ((e.key === ' ' || e.key === 'Enter') && !isInteractiveTarget(e.target)) {
				e.preventDefault();
				continueIntro();
			}
			return;
		}
		if (!revealed) {
			if ((e.key === ' ' || e.key === 'Enter') && !isInteractiveTarget(e.target)) {
				e.preventDefault();
				void reveal();
			}
			return;
		}
		const r = ratings.find((x) => x.key === e.key);
		if (r) {
			e.preventDefault();
			rate(r.rating);
		}
	}

	onMount(start);
	onDestroy(() => {
		// Only a card in progress counts: time on the done or empty screen isn't study.
		if (phase === 'session') markActive();
		speaker.stop();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>{t(lang, 'verbsTitle')} · InDutch</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header class="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
		<div class="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
			<a
				href="/app/verbs"
				class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
			>
				<ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
				{t(lang, 'verbsTitle')}
			</a>
			{#if phase === 'session'}
				<p class="tabular-nums text-sm font-bold text-[var(--text-secondary)]">
					{t(lang, 'cardsLeft', { n: cardsLeft })}
				</p>
			{/if}
		</div>
	</header>

	{#if phase === 'session' && current}
		{@const card = current.item.card}
		{@const c = current.item.conjugation}
		{@const showForms = isIntro || revealed}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-6 outline-none">
			{#if extraOnly && shown === 1}
				<p class="rounded-2xl bg-accent-cyan/10 px-4 py-3 text-sm text-accent-cyan-text">{t(lang, 'verbsExtraNotice')}</p>
			{/if}

			<!-- Pointer convenience only; keyboard users reveal with the Show answer button. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
			<section
				onclick={(e) => {
					if (!showForms && !isInteractiveTarget(e.target)) void reveal();
				}}
				class="card-surface flex min-h-64 flex-col items-center gap-4 rounded-3xl p-6 text-center {showForms ? '' : 'cursor-pointer'}"
			>
				{#if isNew}
					<span class="rounded-full bg-accent-orange/15 px-2.5 py-0.5 text-xs font-bold text-accent-orange-text">{t(lang, 'verbNew')}</span>
				{/if}
				<h1 class="text-4xl font-black tracking-tight" lang="nl">{card.dutch}</h1>
				<p class="text-lg text-[var(--text-secondary)]" lang={meaningLang}>{resolveText(card.translation, meaningLang)}</p>
				<SpeakControls {card} />

				{#if showForms}
					{@const part = participleDisplay(c)}
					<div class="mt-2 flex w-full flex-col items-center gap-4 border-t border-[var(--border-subtle)] pt-5">
						<p class="text-2xl font-extrabold tracking-tight" lang="nl">
							{card.dutch}
							<span class="mx-1 text-[var(--text-muted)]" aria-hidden="true">–</span>
							{c.pastSingular}
							<span class="mx-1 text-[var(--text-muted)]" aria-hidden="true">–</span>
							{#if part.aux}
								<span class="text-accent-cyan-text">{part.aux}</span>{' '}
							{/if}
							{part.participle}
						</p>
						{#if card.example}
							<div class="w-full border-t border-[var(--border-subtle)] pt-4">
								<ExampleBlock {card} centered />
							</div>
						{/if}
						<button
							type="button"
							onclick={() => (showConjugation = true)}
							class="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:border-accent-orange hover:text-accent-orange-text cursor-pointer"
						>
							<ClipboardList size={14} strokeWidth={2.5} aria-hidden="true" />
							{t(lang, 'conjugation')}
						</button>
					</div>
				{:else}
					<p class="mt-auto text-xs font-medium text-[var(--text-muted)]">
						{settings.keyboardShortcuts ? t(lang, 'tapToReveal') : t(lang, 'tapToRevealNoKeys')}
					</p>
				{/if}
			</section>

			<div class="sticky bottom-0 -mx-4 bg-[var(--bg-page)]/95 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:mx-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:backdrop-blur-none">
				{#if isIntro}
					<div class="flex flex-col gap-2.5 sm:flex-row">
						<button
							type="button"
							onclick={markAlreadyKnown}
							class="w-full rounded-2xl border border-[var(--border-strong)] py-3.5 text-sm font-bold text-[var(--text-secondary)] transition hover:border-accent-cyan hover:text-accent-cyan-text cursor-pointer sm:w-auto sm:px-5"
						>
							{t(lang, 'alreadyKnowVerb')}
						</button>
						<button
							bind:this={primaryEl}
							type="button"
							onclick={continueIntro}
							class="glow-orange w-full flex-1 rounded-2xl bg-accent-orange py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							{t(lang, 'continueBtn')}
						</button>
					</div>
				{:else if revealed}
					<div class="grid grid-cols-2 gap-3">
						<button
							type="button"
							onclick={() => rate(RatingValue.Again)}
							class="flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-accent-magenta py-3.5 font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							<span class="inline-flex items-center gap-1.5 text-base">
								<RotateCcw size={16} strokeWidth={2.5} aria-hidden="true" />
								{t(lang, 'gotItWrong')}
							</span>
							<span class="text-xs font-semibold tabular-nums">{intervals[0]}</span>
						</button>
						<button
							bind:this={rightEl}
							type="button"
							onclick={() => rate(RatingValue.Good)}
							class="flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-accent-lime py-3.5 font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
						>
							<span class="inline-flex items-center gap-1.5 text-base">
								<Check size={18} strokeWidth={2.75} aria-hidden="true" />
								{t(lang, 'gotItRight')}
							</span>
							<span class="text-xs font-semibold tabular-nums">{intervals[1]}</span>
						</button>
					</div>
				{:else}
					<button
						bind:this={primaryEl}
						type="button"
						onclick={reveal}
						class="glow-orange w-full rounded-2xl bg-accent-orange py-4 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
					>
						{t(lang, 'showAnswer')}
					</button>
				{/if}
			</div>
		</main>

		<ConjugationModal bind:open={showConjugation} verb={card.dutch} conjugation={c} />
	{:else if phase === 'done'}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-12 text-center outline-none">
			<div class="glow-orange mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-accent-orange to-accent-magenta text-on-accent shadow-2xl" aria-hidden="true">
				<PartyPopper size={56} strokeWidth={2} />
			</div>
			<h1 class="text-4xl font-black tracking-tight" lang="nl">{t(lang, 'goedGedaan')}</h1>
			<div class="card-surface mt-8 grid w-full grid-cols-3 gap-4 rounded-3xl p-5">
				<div class="space-y-1">
					<div class="flex justify-center text-accent-orange-text" aria-hidden="true"><Star size={28} strokeWidth={2.25} /></div>
					<div class="tabular-nums text-xl font-black text-accent-orange-text">+{sessionXp}</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'xp')}</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-lime-text" aria-hidden="true"><Target size={28} strokeWidth={2.25} /></div>
					<div class="tabular-nums text-xl font-black text-accent-lime-text">{reviewed}</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'reviewedLabel')}</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-cyan-text" aria-hidden="true"><Timer size={28} strokeWidth={2.25} /></div>
					<div class="tabular-nums text-xl font-black text-accent-cyan-text">{formatDurationMSS(doneSeconds)}</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'studyTime')}</div>
				</div>
			</div>
			<div class="mt-8 flex w-full max-w-xs flex-col gap-3">
				<button
					type="button"
					onclick={start}
					class="glow-orange w-full rounded-2xl bg-gradient-to-r from-accent-orange to-accent-magenta py-4 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
				>
					{t(lang, 'keepGoing')}
				</button>
				<a href="/app/verbs" class="block w-full rounded-2xl bg-[var(--bg-subtle)] py-3.5 text-sm font-bold">{t(lang, 'done')}</a>
			</div>
		</main>
	{:else if phase === 'empty'}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-5 py-12 text-center outline-none">
			<p class="text-lg font-bold">{t(lang, 'noVerbsMatch')}</p>
			<a href="/app/verbs" class="block w-full max-w-xs rounded-2xl bg-[var(--bg-subtle)] py-3.5 text-sm font-bold">{t(lang, 'verbsTitle')}</a>
		</main>
	{:else}
		<main id="main" class="flex flex-1 items-center justify-center" aria-busy="true">
			<p role="status" class="text-sm text-[var(--text-secondary)]">{t(lang, 'loadingCatalog')}</p>
		</main>
	{/if}
</div>
