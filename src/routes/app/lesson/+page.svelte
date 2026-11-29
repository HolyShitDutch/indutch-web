<script lang="ts">
	import { page } from '$app/state';
	import { hasModifier, isInteractiveTarget, isTextEntryTarget } from '$lib/a11y/keys';
	import ConjugationModal from '$lib/components/ConjugationModal.svelte';
	import ExampleBlock from '$lib/components/ExampleBlock.svelte';
	import SpeakControls from '$lib/components/SpeakControls.svelte';
	import { gradeTyped } from '$lib/domain/grader';
	import {
		AUTO_ADVANCE_CHIME_DELAY_MS,
		autoAdvanceApplies,
		buildLesson,
		countdownFraction,
		createAutoAdvanceCountdown,
		droppingFutureQuizzes,
		extendAutoAdvanceCountdown,
		gradeToRating,
		isFavoritableExercise,
		isGradedExercise,
		retryExercise,
		retryPosition,
		type AutoAdvanceCountdown
	} from '$lib/domain/lessonBuilder';
	import {
		allLearnedCards,
		learnedCardsInDeck,
		studyEverything,
		unitLesson
	} from '$lib/domain/selection';
	import { gradeSentenceTiles } from '$lib/domain/sentenceTiles';
	import { speaker } from '$lib/domain/speaker';
	import {
		isNewMemory,
		isSentence,
		RatingValue,
		resolveText,
		type Card,
		type Exercise,
		type Grade
	} from '$lib/domain/types';
	import { formatDurationMSS, glossSeparator, t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import {
		Check,
		ChevronLeft,
		Circle,
		ClipboardList,
		Coffee,
		Flame,
		PartyPopper,
		Star,
		Target,
		Timer,
		TriangleAlert,
		Turtle,
		Volume2,
		VolumeX,
		X
	} from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $state(settings.meaningLang);

	type Phase = 'loading' | 'lesson' | 'done' | 'nothingDue';
	let phase = $state<Phase>('loading');
	let exercises = $state<Exercise[]>([]);
	let index = $state(0);

	// Per-exercise interaction state
	let grade = $state<Grade | null>(null);
	let selectedOption = $state<string | null>(null);
	let typedAnswer = $state('');
	let placedTileIndices = $state<number[]>([]);
	let interrupted = $state(false);
	let showConjugation = $state(false);

	// MatchPairs state
	let pickedDutchId = $state<string | null>(null);
	let pickedTransId = $state<string | null>(null);
	let matchedIds = $state<Set<string>>(new Set());
	let mismatchFlash = $state<{ dutchId: string; transId: string } | null>(null);
	let matchDone = $state(false);

	// Auto-advance countdown state
	let countdown = $state<AutoAdvanceCountdown | null>(null);
	let countdownPct = $state(0);
	let postAnswerToken = 0;
	let rafId: number | null = null;
	let advanceTimer: ReturnType<typeof setTimeout> | null = null;

	// Toast for sound toggle
	let soundToast = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	// Session stats
	let sessionXp = $state(0);
	let sessionAnswered = $state(0);
	let sessionCorrect = $state(0);
	let sessionStartMs = $state(Date.now());
	let lastTapMs = Date.now();

	let typingInputEl = $state<HTMLInputElement | null>(null);
	let continueBtnEl = $state<HTMLButtonElement | null>(null);
	let mainEl = $state<HTMLElement | null>(null);

	// Screen-reader announcements for grading / matching (WCAG 4.1.3)
	let announcement = $state('');

	function announce(msg: string) {
		// Clear first so repeating the same message is re-announced.
		announcement = '';
		void tick().then(() => {
			announcement = msg;
		});
	}

	function focusLost(): boolean {
		const active = document.activeElement;
		return !active || active === document.body || !active.isConnected;
	}

	/** After grading, move focus to Continue so it is not dropped to <body> (WCAG 2.4.3). */
	async function focusContinue() {
		await tick();
		continueBtnEl?.focus();
	}

	function scrollToTop() {
		if (typeof window !== 'undefined') {
			window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
		}
	}

	/** On a new exercise, put focus on its prompt heading if focus was lost. */
	async function focusExercisePrompt() {
		await tick();
		scrollToTop();
		if (!focusLost()) return;
		mainEl?.querySelector<HTMLElement>('[data-exercise-focus]')?.focus({ preventScroll: true });
	}

	let deckParam = $derived(page.url.searchParams.get('deck'));
	let sourceParam = $derived(page.url.searchParams.get('source'));

	let targetDeck = $derived(
		deckParam ? app.decks.find((d) => d.id === deckParam) ?? null : null
	);

	let lessonTitle = $derived.by(() => {
		if (targetDeck) return resolveText(targetDeck.name, lang);
		if (sourceParam === 'favorites') return t(lang, 'favorites');
		return t(lang, 'studyEverything');
	});

	let currentExercise = $derived(exercises[index] ?? null);
	let progressPct = $derived(
		exercises.length > 0 ? Math.min(100, (index / exercises.length) * 100) : 0
	);

	function shuffle<T>(arr: readonly T[]): T[] {
		const copy = [...arr];
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		return copy;
	}

	function recordTapStudyTime() {
		const now = Date.now();
		const deltaSec = Math.min((now - lastTapMs) / 1000, 60);
		lastTapMs = now;
		if (deltaSec >= 1) {
			void app.addStudyTime(deltaSec);
		}
	}

	function cancelPostAnswer() {
		postAnswerToken += 1;
		countdown = null;
		countdownPct = 0;
		if (rafId !== null) {
			cancelAnimationFrame(rafId);
			rafId = null;
		}
		if (advanceTimer !== null) {
			clearTimeout(advanceTimer);
			advanceTimer = null;
		}
	}

	function interruptAutoAdvance() {
		if (grade !== null) {
			interrupted = true;
			cancelPostAnswer();
		}
	}

	function resetExerciseState() {
		cancelPostAnswer();
		grade = null;
		selectedOption = null;
		typedAnswer = '';
		placedTileIndices = [];
		interrupted = false;
		showConjugation = false;
		pickedDutchId = null;
		pickedTransId = null;
		matchedIds = new Set();
		mismatchFlash = null;
		matchDone = false;
	}

	function onEnterExercise(ex: Exercise | null) {
		resetExerciseState();
		if (!ex) return;
		if (
			ex.kind.type === 'introduce' ||
			ex.kind.type === 'listen' ||
			ex.kind.type === 'chooseTranslation'
		) {
			void speaker.speakWord(ex.card);
		} else {
			speaker.stop();
		}
		if (ex.kind.type === 'typeDutch') {
			void tick().then(() => {
				scrollToTop();
				setTimeout(() => typingInputEl?.focus({ preventScroll: true }), 50);
			});
		} else {
			void focusExercisePrompt();
		}
	}

	function startLesson(practice = false) {
		meaningLang = settings.meaningLang;
		const nowMs = Date.now();
		let reviews: Card[] = [];
		let newCards: Card[] = [];

		if (targetDeck) {
			settings.noteDeckStarted(targetDeck.id);
			if (practice) {
				reviews = shuffle(learnedCardsInDeck(targetDeck, app.progress.memories));
				newCards = [];
			} else {
				const ul = unitLesson(targetDeck, app.decks, app.progress.memories, nowMs);
				reviews = ul.reviews;
				newCards = ul.newCards;
				if (newCards.length > 0) {
					void app.setFocusDeck(targetDeck.id);
				}
			}
		} else if (sourceParam === 'favorites') {
			const favIds = app.favoriteIds;
			const favCards: Card[] = [];
			for (const d of app.decks) {
				for (const c of d.cards) {
					if (favIds.has(c.id)) favCards.push(c);
				}
			}
			reviews = shuffle(favCards.filter((c) => !isNewMemory(app.progress.memories.get(c.id))));
			newCards = favCards.filter((c) => isNewMemory(app.progress.memories.get(c.id)));
		} else {
			if (practice) {
				reviews = shuffle(allLearnedCards(app.decks, app.progress.memories));
				newCards = [];
			} else {
				const se = studyEverything(app.decks, app.progress.memories, nowMs);
				reviews = se.reviews;
				newCards = se.newCards;
				if (se.newCards.length > 0 && se.nextDeck) {
					settings.noteDeckStarted(se.nextDeck.id);
				}
			}
		}

		const built = buildLesson({
			reviews,
			newCards,
			decks: app.decks,
			stabilityOf: (c) => app.progress.memories.get(c.id)?.stability ?? null,
			translationLanguage: meaningLang
		});

		sessionXp = 0;
		sessionAnswered = 0;
		sessionCorrect = 0;
		sessionStartMs = Date.now();
		lastTapMs = Date.now();
		index = 0;
		exercises = built;

		if (built.length === 0) {
			phase = 'nothingDue';
		} else {
			phase = 'lesson';
			onEnterExercise(built[0]);
		}
	}

	function scheduleAutoAdvanceLoop(exId: string, token: number) {
		const tick = () => {
			if (token !== postAnswerToken || !countdown) return;
			const frac = countdownFraction(countdown, Date.now());
			countdownPct = Math.round(frac * 100);
			if (frac >= 1) {
				if (
					currentExercise &&
					currentExercise.id === exId &&
					autoAdvanceApplies(settings.autoAdvance, currentExercise, grade, interrupted)
				) {
					advance(exId);
				}
				return;
			}
			rafId = requestAnimationFrame(tick);
		};
		rafId = requestAnimationFrame(tick);
	}

	function handleGradedAnswer(result: Grade) {
		const ex = currentExercise;
		if (!ex || grade !== null) return;
		recordTapStudyTime();
		grade = result;
		sessionAnswered += 1;
		if (result !== 'wrong') sessionCorrect += 1;

		speaker.playChime(result === 'wrong' ? 'wrong' : 'correct');

		const gloss = `${ex.card.dutch}${glossSeparator(meaningLang)}${resolveText(ex.card.translation, meaningLang)}`;
		const verdict =
			result === 'correct'
				? t(lang, 'correct')
				: result === 'almost'
					? t(lang, 'almost')
					: t(lang, 'notQuite');
		announce(
			result === 'correct' ? `${verdict} ${gloss}` : `${verdict} ${t(lang, 'correctAnswer')}: ${gloss}`
		);
		void focusContinue();

		const rating = gradeToRating(result);
		void app.recordReview(ex.card.id, rating, !ex.isRetry).then(({ xpEarned }) => {
			sessionXp += xpEarned;
		});

		if (result === 'wrong') {
			const pos = retryPosition(index, exercises.length);
			const retry = retryExercise(ex.card, app.decks);
			const nextList = [...exercises];
			nextList.splice(pos, 0, retry);
			exercises = nextList;
		}

		// Post-answer audio + optional auto-advance
		const token = ++postAnswerToken;
		const exId = ex.id;
		advanceTimer = setTimeout(async () => {
			if (token !== postAnswerToken) return;
			const startNow = Date.now();
			const shouldAdvance = autoAdvanceApplies(settings.autoAdvance, ex, result, interrupted);

			if (shouldAdvance) {
				countdown = createAutoAdvanceCountdown(startNow, 1200);
				scheduleAutoAdvanceLoop(exId, token);
			}

			const dur = await speaker.speakWord(ex.card, {
				onDuration: (ms) => {
					if (token === postAnswerToken && countdown) {
						countdown = extendAutoAdvanceCountdown(countdown, Date.now(), ms);
					}
				}
			});

			if (token === postAnswerToken && countdown && dur > 0) {
				countdown = extendAutoAdvanceCountdown(countdown, Date.now(), dur);
			}
		}, AUTO_ADVANCE_CHIME_DELAY_MS);
	}

	function selectChoice(opt: string) {
		const ex = currentExercise;
		if (!ex || grade !== null) return;
		if (
			ex.kind.type !== 'chooseTranslation' &&
			ex.kind.type !== 'chooseDutch' &&
			ex.kind.type !== 'listen'
		) {
			return;
		}
		selectedOption = opt;
		handleGradedAnswer(opt === ex.kind.answer ? 'correct' : 'wrong');
	}

	function submitTyped(e?: Event) {
		e?.preventDefault();
		const ex = currentExercise;
		if (!ex || ex.kind.type !== 'typeDutch' || grade !== null) return;
		if (typedAnswer.trim().length === 0) return;
		handleGradedAnswer(gradeTyped(typedAnswer, ex.card.dutch));
	}

	/** Focus a tile button after the one under focus was disabled or removed (WCAG 2.4.3). */
	async function focusTile(selector: string, fallback?: string) {
		await tick();
		const el =
			mainEl?.querySelector<HTMLElement>(selector) ??
			(fallback ? mainEl?.querySelector<HTMLElement>(fallback) : null);
		el?.focus();
	}

	function tapPoolTile(tileIdx: number) {
		const ex = currentExercise;
		if (!ex || ex.kind.type !== 'buildSentence' || grade !== null) return;
		if (placedTileIndices.includes(tileIdx)) return;
		placedTileIndices = [...placedTileIndices, tileIdx];
		if (placedTileIndices.length === ex.kind.tiles.length) {
			const placedWords = placedTileIndices.map((i) =>
				ex.kind.type === 'buildSentence' ? ex.kind.tiles[i] : ''
			);
			handleGradedAnswer(gradeSentenceTiles(placedWords, ex.kind.solution));
		} else {
			// The tapped tile is now disabled: move to the next free tile.
			const total = ex.kind.tiles.length;
			for (let step = 1; step < total; step++) {
				const next = (tileIdx + step) % total;
				if (!placedTileIndices.includes(next)) {
					void focusTile(`[data-pool-idx="${next}"]`);
					break;
				}
			}
		}
	}

	function removePlacedTile(pos: number) {
		if (grade !== null) return;
		const tileIdx = placedTileIndices[pos];
		placedTileIndices = placedTileIndices.filter((_, i) => i !== pos);
		// The placed tile is gone: focus the same word back in the pool.
		void focusTile(`[data-pool-idx="${tileIdx}"]`);
	}

	function tapMatchDutch(card: Card) {
		if (mismatchFlash || matchedIds.has(card.id)) return;
		void speaker.speakWord(card);
		pickedDutchId = card.id;
		checkMatchPair();
	}

	function tapMatchTrans(card: Card) {
		if (mismatchFlash || matchedIds.has(card.id)) return;
		pickedTransId = card.id;
		checkMatchPair();
	}

	function checkMatchPair() {
		const ex = currentExercise;
		if (!ex || ex.kind.type !== 'matchPairs') return;
		if (!pickedDutchId || !pickedTransId) return;

		if (pickedDutchId === pickedTransId) {
			const nextSet = new Set(matchedIds);
			nextSet.add(pickedDutchId);
			matchedIds = nextSet;
			pickedDutchId = null;
			pickedTransId = null;
			if (nextSet.size === ex.kind.pairs.length) {
				matchDone = true;
				speaker.playChime('correct');
				announce(t(lang, 'correct'));
				void focusContinue();
			} else {
				announce(t(lang, 'matched'));
			}
		} else {
			const dId = pickedDutchId;
			const tId = pickedTransId;
			mismatchFlash = { dutchId: dId, transId: tId };
			speaker.playChime('wrong');
			announce(t(lang, 'notAMatch'));
			setTimeout(() => {
				mismatchFlash = null;
				pickedDutchId = null;
				pickedTransId = null;
			}, 600);
		}
	}

	function handleAlreadyKnow() {
		const ex = currentExercise;
		if (!ex || ex.kind.type !== 'introduce') return;
		recordTapStudyTime();
		void app.recordReview(ex.card.id, RatingValue.Easy, true).then(({ xpEarned }) => {
			sessionXp += xpEarned;
		});
		exercises = droppingFutureQuizzes(ex.card, exercises, index);
		advance(ex.id);
	}

	function advance(expectedExerciseId?: string) {
		if (expectedExerciseId && currentExercise && currentExercise.id !== expectedExerciseId) {
			return;
		}
		recordTapStudyTime();
		cancelPostAnswer();
		if (index + 1 >= exercises.length) {
			speaker.stop();
			speaker.playChime('complete');
			phase = 'done';
			void tick().then(scrollToTop);
		} else {
			index += 1;
			onEnterExercise(exercises[index]);
		}
	}

	function toggleSound() {
		settings.chimesMuted = !settings.chimesMuted;
		soundToast = settings.chimesMuted ? t(lang, 'answerSoundsOff') : t(lang, 'answerSoundsOn');
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			soundToast = null;
		}, 1500);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (phase !== 'lesson' || !currentExercise || showConjugation) return;
		// Single-key shortcuts can be turned off in Settings (WCAG 2.1.4) and never
		// override modifier combos or the native Enter/Space of a focused control (2.1.1).
		if (!settings.keyboardShortcuts || hasModifier(e) || e.defaultPrevented) return;
		const isTyping = isTextEntryTarget(e.target);
		const onControl = isInteractiveTarget(e.target);

		if (
			!isTyping &&
			grade === null &&
			(currentExercise.kind.type === 'chooseTranslation' ||
				currentExercise.kind.type === 'chooseDutch' ||
				currentExercise.kind.type === 'listen')
		) {
			const num = Number(e.key);
			if (num >= 1 && num <= currentExercise.kind.options.length) {
				e.preventDefault();
				selectChoice(currentExercise.kind.options[num - 1]);
				return;
			}
		}

		if (onControl) return;

		if (e.key === 'Enter') {
			if (currentExercise.kind.type === 'introduce' || matchDone || grade !== null) {
				e.preventDefault();
				advance(currentExercise.id);
				return;
			}
		}

		if (e.key === ' ') {
			e.preventDefault();
			interruptAutoAdvance();
			void speaker.speakWord(currentExercise.card);
		}
	}

	onMount(() => {
		startLesson(false);
	});

	onDestroy(() => {
		cancelPostAnswer();
		speaker.stop();
		if (toastTimer) clearTimeout(toastTimer);
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>{lessonTitle} · InDutch</title>
</svelte:head>

{#snippet choiceOptions(options: string[], answer: string, optionLang: string)}
	<div class="space-y-2.5" role="group" aria-labelledby="exercise-prompt">
		{#each options as opt, idx}
			{@const isRight = grade !== null && opt === answer}
			{@const isWrong = grade !== null && selectedOption === opt && opt !== answer}
			<button
				type="button"
				disabled={grade !== null}
				onclick={() => selectChoice(opt)}
				class="card-surface flex w-full items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left font-semibold transition active:scale-[0.98] cursor-pointer {isRight
					? 'border-2 border-accent-lime bg-accent-lime/15'
					: isWrong
						? 'border-2 border-dashed border-accent-magenta bg-accent-magenta/15'
						: grade !== null
							? 'opacity-70'
							: 'hover:border-accent-orange'}"
			>
				<span
					class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold {isRight
						? 'bg-accent-lime text-on-accent'
						: isWrong
							? 'bg-accent-magenta text-on-accent'
							: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}"
					aria-hidden="true"
				>
					{#if isRight}
						<Check size={16} strokeWidth={3} aria-hidden="true" />
					{:else if isWrong}
						<X size={16} strokeWidth={3} aria-hidden="true" />
					{:else}
						{idx + 1}
					{/if}
				</span>
				<span class="flex-1 {isWrong ? 'line-through decoration-2' : ''}" lang={optionLang}>{opt}</span>
				{#if isRight}
					<span class="sr-only">({t(lang, 'correctAnswer')})</span>
				{:else if isWrong}
					<span class="sr-only">({t(lang, 'yourChoice')})</span>
				{/if}
			</button>
		{/each}
	</div>
{/snippet}

<div class="flex min-h-dvh flex-col">
	<!-- Top Bar -->
	<header class="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
		<div class="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
			<a
				href="/app"
				class="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
			>
				<ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
				{t(lang, 'backHome')}
			</a>

			<span class="max-w-[50%] truncate text-sm font-extrabold">{lessonTitle}</span>

			<div class="flex items-center gap-1.5">
				{#if phase === 'lesson' && currentExercise && isFavoritableExercise(currentExercise)}
					{@const starred = app.isFavorite(currentExercise.card.id)}
					<button
						type="button"
						onclick={() => {
							interruptAutoAdvance();
							void app.toggleFavorite(currentExercise.card.id);
						}}
						class="flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-[var(--bg-subtle)] cursor-pointer"
						aria-label={starred ? t(lang, 'removeFromFavorites') : t(lang, 'addToFavorites')}
					>
						<Star
							size={20}
							strokeWidth={2.25}
							fill={starred ? 'currentColor' : 'none'}
							class={starred ? 'text-star' : 'text-[var(--text-secondary)]'}
							aria-hidden="true"
						/>
					</button>
				{/if}

				<button
					type="button"
					onclick={toggleSound}
					class="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-base transition hover:bg-[var(--bg-card-hover)] cursor-pointer"
					aria-label={settings.chimesMuted ? t(lang, 'unmuteAnswerSounds') : t(lang, 'muteAnswerSounds')}
				>
					{#if settings.chimesMuted}
						<VolumeX size={18} strokeWidth={2.25} aria-hidden="true" />
					{:else}
						<Volume2 size={18} strokeWidth={2.25} aria-hidden="true" />
					{/if}
				</button>
			</div>
		</div>

		{#if phase === 'lesson'}
			<div class="mx-auto max-w-2xl px-4 pb-2">
				<div
					class="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] ring-1 ring-[var(--border-strong)]"
					role="progressbar"
					aria-label={t(lang, 'lessonProgress')}
					aria-valuemin={0}
					aria-valuemax={exercises.length}
					aria-valuenow={index}
					aria-valuetext={t(lang, 'progressOf', { n: index, m: exercises.length })}
				>
					<div
						class="h-full rounded-full bg-gradient-to-r from-accent-lime via-accent-cyan to-accent-orange transition-all duration-300"
						style="width: {progressPct}%"
					></div>
				</div>
			</div>
		{/if}
	</header>

	<!-- Persistent live regions: must exist before their content changes -->
	<div class="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2" role="status" aria-live="polite">
		{#if soundToast}
			<div class="rounded-full bg-[#13092B] px-4 py-1.5 text-xs font-bold text-white shadow-xl ring-1 ring-white/15">
				{soundToast}
			</div>
		{/if}
	</div>
	<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

	<!-- Body -->
	{#if phase === 'lesson' && currentExercise}
		<main
			id="main"
			tabindex="-1"
			bind:this={mainEl}
			class="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between px-4 pt-4 pb-0 outline-none sm:px-6 sm:pt-5"
		>
			<div class="space-y-5 pb-4">
				{#if currentExercise.kind.type === 'introduce'}
					<div class="space-y-4 text-center">
						<span id="exercise-prompt" class="inline-block rounded-full bg-accent-cyan/15 px-3 py-1 text-xs font-bold text-accent-cyan-text">
							{isSentence(currentExercise.card) ? t(lang, 'newSentence') : t(lang, 'newWord')}
						</span>

						{#if currentExercise.card.image}
							<div class="flex flex-col items-center gap-1">
								<img
									src={currentExercise.card.image.url}
									alt=""
									class="h-28 max-w-xs rounded-2xl object-contain shadow-md sm:h-32"
								/>
								<a
									href={currentExercise.card.image.sourceUrl}
									target="_blank"
									rel="noreferrer"
									class="text-[11px] text-[var(--text-muted)] underline hover:no-underline"
								>
									{currentExercise.card.image.author} · {currentExercise.card.image.license} (scaled)
								</a>
							</div>
						{/if}

						<div>
							<h1
								tabindex="-1"
								data-exercise-focus
								lang="nl"
								class="font-black tracking-tight outline-none {currentExercise.card.dutch.length > 24
									? 'text-2xl'
									: 'text-4xl'}"
							>
								{currentExercise.card.dutch}
							</h1>
							<div class="mt-2 flex items-center justify-center gap-2">
								{#if currentExercise.card.ipa}
									<span class="font-ipa text-base text-[var(--text-secondary)]">
										/{currentExercise.card.ipa}/
									</span>
								{/if}
								<span class="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-secondary)]">
									{currentExercise.card.level}
								</span>
							</div>
						</div>

						<p class="text-2xl font-bold text-[var(--text-secondary)]" lang={meaningLang}>
							{resolveText(currentExercise.card.translation, meaningLang)}
						</p>

						<SpeakControls card={currentExercise.card} />

						{#if currentExercise.card.conjugation}
							<div>
								<button
									type="button"
									onclick={() => (showConjugation = true)}
									class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-bold text-[var(--text-secondary)] transition hover:border-accent-orange hover:text-accent-orange-text cursor-pointer"
								>
									<ClipboardList size={16} strokeWidth={2.25} aria-hidden="true" />
									{t(lang, 'conjugation')}
								</button>
							</div>
						{/if}

						{#if currentExercise.card.example}
							<div class="mx-auto max-w-md border-t border-[var(--border-subtle)] pt-4">
								<ExampleBlock card={currentExercise.card} centered />
							</div>
						{/if}
					</div>
				{:else if currentExercise.kind.type === 'chooseTranslation'}
					<div class="space-y-6">
						<p id="exercise-prompt" class="text-center text-sm font-bold text-[var(--text-secondary)]">
							{t(lang, 'whatDoesThisMean')}
						</p>
						<div class="space-y-2 text-center">
							<h1
								tabindex="-1"
								data-exercise-focus
								lang="nl"
								class="font-black tracking-tight outline-none {currentExercise.card.dutch.length > 24
									? 'text-2xl'
									: 'text-4xl'}"
							>
								{currentExercise.card.dutch}
							</h1>
							{#if currentExercise.card.ipa}
								<p class="font-ipa text-base text-[var(--text-secondary)]">
									/{currentExercise.card.ipa}/
								</p>
							{/if}
						</div>
						<SpeakControls card={currentExercise.card} onSpeak={interruptAutoAdvance} />
						<div class="pt-2">
							{@render choiceOptions(currentExercise.kind.options, currentExercise.kind.answer, meaningLang)}
						</div>
					</div>
				{:else if currentExercise.kind.type === 'chooseDutch'}
					<div class="space-y-6">
						<p id="exercise-prompt" class="text-center text-sm font-bold text-[var(--text-secondary)]">
							{t(lang, 'howDoYouSay')}
						</p>
						<h1
							tabindex="-1"
							data-exercise-focus
							lang={meaningLang}
							class="text-center text-3xl font-black tracking-tight outline-none"
						>
							{resolveText(currentExercise.card.translation, meaningLang)}
						</h1>
						<div class="pt-2">
							{@render choiceOptions(currentExercise.kind.options, currentExercise.kind.answer, 'nl')}
						</div>
					</div>
				{:else if currentExercise.kind.type === 'listen'}
					<div class="space-y-6">
						<h1
							id="exercise-prompt"
							tabindex="-1"
							data-exercise-focus
							class="text-center text-sm font-bold text-[var(--text-secondary)] outline-none"
						>
							{t(lang, 'whatDoYouHear')}
						</h1>
						<div class="py-3">
							<SpeakControls card={currentExercise.card} size="lg" onSpeak={interruptAutoAdvance} />
						</div>
						{@render choiceOptions(currentExercise.kind.options, currentExercise.kind.answer, meaningLang)}
					</div>
				{:else if currentExercise.kind.type === 'typeDutch'}
					<div class="space-y-6">
						<p id="exercise-prompt" class="text-center text-sm font-bold text-[var(--text-secondary)]">
							{t(lang, 'typeInDutch')}
						</p>
						<h1
							id="exercise-heading"
							tabindex="-1"
							data-exercise-focus
							lang={meaningLang}
							class="text-center text-3xl font-black tracking-tight outline-none"
						>
							{resolveText(currentExercise.card.translation, meaningLang)}
						</h1>
						<form onsubmit={submitTyped} class="space-y-3">
							<input
								bind:this={typingInputEl}
								type="text"
								bind:value={typedAnswer}
								disabled={grade !== null}
								aria-labelledby="exercise-prompt exercise-heading"
								lang="nl"
								autocapitalize="off"
								autocomplete="off"
								autocorrect="off"
								spellcheck="false"
								placeholder={t(lang, 'yourAnswer')}
								class="card-surface w-full rounded-2xl px-5 py-4 text-xl font-semibold focus:border-accent-orange disabled:opacity-70"
							/>
							{#if grade === null}
								<button
									type="submit"
									disabled={typedAnswer.trim().length === 0}
									class="glow-orange w-full rounded-2xl bg-accent-orange py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 disabled:opacity-40 cursor-pointer"
								>
									{t(lang, 'check')}
								</button>
							{/if}
						</form>
					</div>
				{:else if currentExercise.kind.type === 'buildSentence'}
					<div class="space-y-6">
						<p id="exercise-prompt" class="text-center text-sm font-bold text-[var(--text-secondary)]">
							{t(lang, 'putWordsInOrder')}
						</p>
						<h1
							tabindex="-1"
							data-exercise-focus
							lang={meaningLang}
							class="text-center text-2xl font-black tracking-tight outline-none"
						>
							{resolveText(currentExercise.card.translation, meaningLang)}
						</h1>

						<div
							role="group"
							aria-label={t(lang, 'yourAnswer')}
							lang="nl"
							class="flex min-h-24 flex-wrap items-start gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] p-3.5"
						>
							{#each placedTileIndices as tileIdx, pos}
								<button
									type="button"
									disabled={grade !== null}
									onclick={() => removePlacedTile(pos)}
									class="rounded-xl bg-accent-orange/15 px-3.5 py-2 text-base font-bold text-accent-orange-text ring-1 ring-accent-orange transition active:scale-95 cursor-pointer"
								>
									{currentExercise.kind.tiles[tileIdx]}
								</button>
							{/each}
						</div>

						<div class="flex flex-wrap justify-center gap-2.5" lang="nl">
							{#each currentExercise.kind.tiles as word, idx}
								{@const used = placedTileIndices.includes(idx)}
								<button
									type="button"
									disabled={used || grade !== null}
									aria-hidden={used ? 'true' : undefined}
									data-pool-idx={idx}
									onclick={() => tapPoolTile(idx)}
									class="rounded-xl border px-4 py-2.5 text-base font-semibold transition cursor-pointer {used
										? 'border-transparent bg-[var(--border-subtle)] text-transparent'
										: 'border-[var(--border-strong)] bg-[var(--bg-card)] shadow-sm hover:border-accent-orange active:scale-95'}"
								>
									{word}
								</button>
							{/each}
						</div>
					</div>
				{:else if currentExercise.kind.type === 'matchPairs'}
					<div class="space-y-5">
						<h1
							id="exercise-prompt"
							tabindex="-1"
							data-exercise-focus
							class="text-center text-sm font-bold text-[var(--text-secondary)] outline-none"
						>
							{t(lang, 'matchThePairs')}
						</h1>
						<div class="grid grid-cols-2 gap-3">
							<div class="space-y-2.5" lang="nl">
								{#each currentExercise.kind.dutchColumn as pairCard}
									{@const isMatched = matchedIds.has(pairCard.id)}
									{@const isPicked = pickedDutchId === pairCard.id}
									{@const isMismatch = mismatchFlash?.dutchId === pairCard.id}
									<button
										type="button"
										aria-disabled={isMatched || mismatchFlash !== null}
										aria-pressed={isPicked}
										onclick={() => tapMatchDutch(pairCard)}
										class="card-surface flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-sm font-bold transition active:scale-95 {isMatched
											? 'border-2 border-dashed border-accent-lime bg-accent-lime/10 text-accent-lime-text cursor-default'
											: isMismatch
												? 'border-2 border-accent-magenta bg-accent-magenta/15 text-accent-magenta-text ring-2 ring-accent-magenta'
												: isPicked
													? 'border-2 border-accent-orange bg-accent-orange/15 text-accent-orange-text ring-2 ring-accent-orange cursor-pointer'
													: 'hover:border-accent-orange cursor-pointer'}"
									>
										<span class="flex-1 text-center {isMatched ? 'line-through decoration-2' : ''}">
											{pairCard.dutch}
										</span>
										{#if isMatched}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-lime text-[11px] font-black text-on-accent"
												aria-hidden="true"><Check size={12} strokeWidth={3.5} aria-hidden="true" /></span
											>
											<span class="sr-only" lang={lang}>{t(lang, 'matched')}</span>
										{:else if isMismatch}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-magenta text-[11px] font-black text-on-accent"
												aria-hidden="true"><X size={12} strokeWidth={3.5} aria-hidden="true" /></span
											>
											<span class="sr-only" lang={lang}>{t(lang, 'notAMatch')}</span>
										{:else if isPicked}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-orange text-[10px] font-black text-on-accent"
												aria-hidden="true"><Circle size={8} fill="currentColor" strokeWidth={0} aria-hidden="true" /></span
											>
										{/if}
									</button>
								{/each}
							</div>

							<div class="space-y-2.5" lang={meaningLang}>
								{#each currentExercise.kind.translationColumn as pairCard}
									{@const isMatched = matchedIds.has(pairCard.id)}
									{@const isPicked = pickedTransId === pairCard.id}
									{@const isMismatch = mismatchFlash?.transId === pairCard.id}
									<button
										type="button"
										aria-disabled={isMatched || mismatchFlash !== null}
										aria-pressed={isPicked}
										onclick={() => tapMatchTrans(pairCard)}
										class="card-surface flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold transition active:scale-95 {isMatched
											? 'border-2 border-dashed border-accent-lime bg-accent-lime/10 text-accent-lime-text cursor-default'
											: isMismatch
												? 'border-2 border-accent-magenta bg-accent-magenta/15 text-accent-magenta-text ring-2 ring-accent-magenta'
												: isPicked
													? 'border-2 border-accent-cyan bg-accent-cyan/15 text-accent-cyan-text ring-2 ring-accent-cyan cursor-pointer'
													: 'hover:border-accent-cyan cursor-pointer'}"
									>
										<span class="flex-1 text-center {isMatched ? 'line-through decoration-2' : ''}">
											{resolveText(pairCard.translation, meaningLang)}
										</span>
										{#if isMatched}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-lime text-[11px] font-black text-on-accent"
												aria-hidden="true"><Check size={12} strokeWidth={3.5} aria-hidden="true" /></span
											>
											<span class="sr-only" lang={lang}>{t(lang, 'matched')}</span>
										{:else if isMismatch}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-magenta text-[11px] font-black text-on-accent"
												aria-hidden="true"><X size={12} strokeWidth={3.5} aria-hidden="true" /></span
											>
											<span class="sr-only" lang={lang}>{t(lang, 'notAMatch')}</span>
										{:else if isPicked}
											<span
												class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-cyan text-[10px] font-black text-on-accent"
												aria-hidden="true"><Circle size={8} fill="currentColor" strokeWidth={0} aria-hidden="true" /></span
											>
										{/if}
									</button>
								{/each}
							</div>
						</div>
					</div>
				{/if}
			</div>

			<!-- Bottom Action / Feedback Bar (sticky so Continue is always reachable on landscape iPads & phones) -->
			{#if currentExercise.kind.type === 'introduce' || matchDone || grade !== null}
				<div
					class="sticky bottom-0 z-20 -mx-4 mt-4 bg-gradient-to-t from-[var(--bg-page)] via-[var(--bg-page)]/95 to-transparent px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6"
				>
					{#if currentExercise.kind.type === 'introduce'}
						<div class="card-surface flex flex-col gap-2 rounded-3xl p-3 sm:flex-row-reverse sm:items-center">
							<button
								type="button"
								onclick={() => advance(currentExercise.id)}
								class="glow-orange w-full rounded-2xl bg-accent-orange py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer sm:flex-1"
							>
								{t(lang, 'continueBtn')}
							</button>
							<button
								type="button"
								onclick={handleAlreadyKnow}
								class="w-full rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-sm font-bold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] cursor-pointer sm:w-auto sm:shrink-0"
							>
								{t(lang, 'alreadyKnow')}
							</button>
						</div>
					{:else if matchDone}
						<div class="space-y-2.5 rounded-3xl border border-accent-lime bg-[var(--bg-card)] p-4 shadow-xl ring-1 ring-accent-lime/25">
							<p class="flex items-center gap-1.5 text-lg font-black text-accent-lime-text">
								<Check size={20} strokeWidth={3} aria-hidden="true" />
								{t(lang, 'correct')}
							</p>
							<button
								bind:this={continueBtnEl}
								type="button"
								onclick={() => advance(currentExercise.id)}
								class="w-full rounded-2xl bg-accent-lime py-3.5 text-base font-extrabold text-on-accent cursor-pointer"
							>
								{t(lang, 'continueBtn')}
							</button>
						</div>
					{:else if grade !== null}
						<!-- Moving focus inside the panel (other than the auto-focused Continue) pauses auto-advance -->
						<div
							role="group"
							aria-labelledby="feedback-heading"
							onfocusin={(e) => {
								if (e.target !== continueBtnEl) interruptAutoAdvance();
							}}
							class="space-y-3 rounded-3xl border bg-[var(--bg-card)] p-4 shadow-xl {grade === 'correct'
								? 'border-accent-lime ring-1 ring-accent-lime/25'
								: grade === 'almost'
									? 'border-accent-orange ring-1 ring-accent-orange/25'
									: 'border-accent-magenta ring-1 ring-accent-magenta/25'}"
						>
							<div class="max-h-[34dvh] space-y-2.5 overflow-y-auto">
								<div class="flex items-center justify-between gap-2">
									<p
										id="feedback-heading"
										class="flex items-center gap-1.5 text-lg font-black {grade === 'correct'
											? 'text-accent-lime-text'
											: grade === 'almost'
												? 'text-accent-orange-text'
												: 'text-accent-magenta-text'}"
									>
										{#if grade === 'correct'}
											<Check size={20} strokeWidth={3} aria-hidden="true" /> {t(lang, 'correct')}
										{:else if grade === 'almost'}
											<TriangleAlert size={20} strokeWidth={2.5} aria-hidden="true" /> {t(lang, 'almost')}
										{:else}
											<X size={20} strokeWidth={3} aria-hidden="true" /> {t(lang, 'notQuite')}
										{/if}
									</p>
									{#if grade !== 'correct'}
										<span class="text-xs font-bold tracking-wide text-[var(--text-secondary)] uppercase">
											{t(lang, 'correctAnswer')}
										</span>
									{/if}
								</div>

								<div class="flex flex-wrap items-center gap-2">
									<button
										type="button"
										onclick={() => {
											interruptAutoAdvance();
											void speaker.speakWord(currentExercise.card);
										}}
										class="inline-flex min-h-10 items-center gap-2 text-left text-base font-bold transition hover:opacity-80 cursor-pointer"
									>
										<span>
											<span lang="nl">{currentExercise.card.dutch}</span>{glossSeparator(meaningLang)}<span
												lang={meaningLang}>{resolveText(currentExercise.card.translation, meaningLang)}</span
											>
										</span>
										<Volume2 size={18} strokeWidth={2.25} class="shrink-0" aria-hidden="true" />
									</button>
									<button
										type="button"
										onclick={() => {
											interruptAutoAdvance();
											void speaker.speakWord(currentExercise.card, { slow: true });
										}}
										class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-sm hover:bg-accent-cyan/20 cursor-pointer"
										aria-label={t(lang, 'playSlowly')}
										title={`${t(lang, 'playSlowly')} (0.6×)`}
									>
										<Turtle size={18} strokeWidth={2.25} aria-hidden="true" />
									</button>
									{#if currentExercise.card.conjugation}
										<button
											type="button"
											onclick={() => {
												interruptAutoAdvance();
												showConjugation = true;
											}}
											class="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:border-accent-orange hover:text-accent-orange-text cursor-pointer"
										>
											<ClipboardList size={14} strokeWidth={2.5} aria-hidden="true" />
											{t(lang, 'conjugation')}
										</button>
									{/if}
								</div>

								{#if currentExercise.card.example}
									<ExampleBlock card={currentExercise.card} onPlay={interruptAutoAdvance} />
								{/if}
							</div>

							<button
								bind:this={continueBtnEl}
								type="button"
								onclick={() => advance(currentExercise.id)}
								class="relative w-full overflow-hidden rounded-2xl py-3.5 text-base font-extrabold text-on-accent transition cursor-pointer {grade === 'correct'
									? 'bg-accent-lime'
									: grade === 'almost'
										? 'bg-accent-orange'
										: 'bg-accent-magenta'}"
							>
								{#if countdown !== null}
									<span
										class="pointer-events-none absolute inset-y-0 left-0 bg-[var(--countdown-overlay)] transition-[width] duration-75"
										style="width: {countdownPct}%"
										aria-hidden="true"
									></span>
								{/if}
								<span class="relative z-10">{t(lang, 'continueBtn')}</span>
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</main>

		{#if currentExercise.card.conjugation}
			<ConjugationModal
				bind:open={showConjugation}
				verb={currentExercise.card.dutch}
				conjugation={currentExercise.card.conjugation}
			/>
		{/if}
	{:else if phase === 'done'}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-12 text-center outline-none">
			<div
				class="glow-orange mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-accent-orange to-accent-magenta text-on-accent shadow-2xl"
				aria-hidden="true"
			>
				<PartyPopper size={56} strokeWidth={2} aria-hidden="true" />
			</div>
			<h1 class="text-4xl font-black tracking-tight" lang="nl">{t(lang, 'goedGedaan')}</h1>
			<p class="mt-1 text-[var(--text-secondary)]">{t(lang, 'lessonComplete')}</p>

			<div class="card-surface mt-8 grid w-full grid-cols-2 gap-4 rounded-3xl p-5 sm:grid-cols-4">
				<div class="space-y-1">
					<div class="flex justify-center text-accent-orange-text" aria-hidden="true">
						<Star size={28} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<div class="tabular-nums text-xl font-black text-accent-orange-text">+{sessionXp}</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'xp')}</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-lime-text" aria-hidden="true">
						<Target size={28} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<div class="tabular-nums text-xl font-black text-accent-lime-text" aria-hidden="true">
						{sessionCorrect}/{sessionAnswered}
					</div>
					<div class="text-xs text-[var(--text-secondary)]">
						{t(lang, 'correctCount', { c: sessionCorrect, t: sessionAnswered })}
					</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-cyan-text" aria-hidden="true">
						<Timer size={28} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<div class="tabular-nums text-xl font-black text-accent-cyan-text">
						{formatDurationMSS((Date.now() - sessionStartMs) / 1000)}
					</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'studyTime')}</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-magenta-text" aria-hidden="true">
						<Flame size={28} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<div class="tabular-nums text-xl font-black text-accent-magenta-text">
						{app.stats.currentStreak}
					</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'dayStreak')}</div>
				</div>
			</div>

			<div class="mt-8 flex w-full max-w-xs flex-col gap-3">
				<button
					type="button"
					onclick={() => startLesson(false)}
					class="glow-orange w-full rounded-2xl bg-gradient-to-r from-accent-orange to-accent-magenta py-4 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
				>
					{t(lang, 'keepGoing')}
				</button>
				<a
					href="/app"
					class="block w-full rounded-2xl bg-[var(--bg-subtle)] py-3.5 text-sm font-bold text-[var(--text-primary)]"
				>
					{t(lang, 'done')}
				</a>
			</div>
		</main>
	{:else if phase === 'nothingDue'}
		<main id="main" tabindex="-1" class="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 py-12 text-center outline-none">
			<div class="mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-accent-cyan/15 text-accent-cyan-text" aria-hidden="true">
				<Coffee size={44} strokeWidth={2} aria-hidden="true" />
			</div>
			<h1 class="text-3xl font-black">{t(lang, 'allCaughtUp')}</h1>
			<p class="mt-2 text-[var(--text-secondary)]">{t(lang, 'nothingDueBody')}</p>
			<div class="mt-8 flex w-full max-w-xs flex-col gap-3">
				<button
					type="button"
					onclick={() => startLesson(true)}
					class="w-full rounded-2xl border-2 border-accent-orange py-3.5 text-base font-extrabold text-accent-orange-text transition hover:bg-accent-orange/10 cursor-pointer"
				>
					{t(lang, 'practiceAnyway')}
				</button>
				<a
					href="/app"
					class="block w-full rounded-2xl bg-[var(--bg-subtle)] py-3.5 text-sm font-bold"
				>
					{t(lang, 'backHome')}
				</a>
			</div>
		</main>
	{:else}
		<main id="main" tabindex="-1" class="flex flex-1 items-center justify-center outline-none" aria-busy="true">
			<p role="status" class="text-sm text-[var(--text-secondary)]">{t(lang, 'loadingCatalog')}</p>
		</main>
	{/if}
</div>
