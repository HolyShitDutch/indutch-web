<script lang="ts">
	import { page } from '$app/state';
	import { hasModifier, isInteractiveTarget, isTextEntryTarget } from '$lib/a11y/keys';
	import ConjugationModal from '$lib/components/ConjugationModal.svelte';
	import SpeakControls from '$lib/components/SpeakControls.svelte';
	import { retrievability } from '$lib/domain/fsrs';
	import { gradeToRating, RETRY_GAP } from '$lib/domain/lessonBuilder';
	import { speaker } from '$lib/domain/speaker';
	import { resolveText, type Grade } from '$lib/domain/types';
	import {
		aroundGap,
		buildVerbSession,
		combinedGrade,
		filterVerbs,
		gradeParts,
		parseVerbFilter,
		perfectForms,
		planSession,
		retryExercise,
		sentenceText,
		verbItems,
		partsFrame,
		type PartsAnswer,
		type PartsGrade,
		type VerbExercise
	} from '$lib/domain/verbs';
	import { formatDurationMSS, glossSeparator, t, type StringKey } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { verbs } from '$lib/stores/verbs.svelte';
	import { onDestroy, onMount, tick } from 'svelte';
	import { Check, ChevronLeft, ClipboardList, PartyPopper, Star, Target, Timer, TriangleAlert, X } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $derived(settings.meaningLang);

	type Phase = 'loading' | 'session' | 'done' | 'empty';
	let phase = $state<Phase>('loading');
	let exercises = $state<VerbExercise[]>([]);
	let index = $state(0);
	let extraOnly = $state(false);

	let grade = $state<Grade | null>(null);
	let selected = $state<string | null>(null);
	let parts = $state<PartsAnswer>({ pastSingular: '', pastPlural: '', aux: null, participle: '' });
	let partsGrade = $state<PartsGrade | null>(null);
	let showConjugation = $state(false);
	let announcement = $state('');

	let sessionXp = $state(0);
	let answered = $state(0);
	let correct = $state(0);
	let startMs = $state(Date.now());
	let lastActiveMs = Date.now();
	let unsentSeconds = 0;

	let continueEl = $state<HTMLButtonElement | null>(null);
	let inputEls = $state<HTMLInputElement[]>([]);

	let current = $derived<VerbExercise | undefined>(exercises[index]);

	function start() {
		if (app.username) verbs.open(app.username);
		const filter = parseVerbFilter(page.url.searchParams);
		const items = verbItems(app.decks);
		const chosen = filterVerbs(items, filter, verbs.mistakeIds);
		const now = Date.now();
		const plan = filter.mistakesOnly
			? { due: [], fresh: [], extra: chosen }
			: planSession(chosen, verbs.memories, (m) => retrievability(m, now), now);
		extraOnly = !filter.mistakesOnly && plan.extra.length > 0;
		exercises = buildVerbSession(plan, (item) => verbs.memories.get(item.card.id)?.stability ?? null);
		index = 0;
		sessionXp = 0;
		answered = 0;
		correct = 0;
		startMs = Date.now();
		lastActiveMs = startMs;
		resetAnswer();
		phase = exercises.length > 0 ? 'session' : 'empty';
	}

	function resetAnswer() {
		grade = null;
		selected = null;
		parts = { pastSingular: '', pastPlural: '', aux: null, participle: '' };
		partsGrade = null;
	}

	// Time counts while answering, but a long pause isn't study time. It's sent as it
	// accrues, as in lessons: a closed tab never runs onDestroy.
	function markActive() {
		const now = Date.now();
		unsentSeconds += Math.min(now - lastActiveMs, 60_000) / 1000;
		lastActiveMs = now;
		flushStudyTime();
	}

	function flushStudyTime() {
		const seconds = Math.round(unsentSeconds);
		if (seconds <= 0) return;
		unsentSeconds -= seconds;
		void app.addStudyTime(seconds);
	}

	async function finish(result: Grade) {
		const ex = current;
		if (!ex || grade !== null) return;
		markActive();
		grade = result;
		answered++;
		if (result === 'correct') correct++;
		if (!ex.isRetry) sessionXp += verbs.record(ex.item.card.id, gradeToRating(result));
		if (result === 'wrong' && !ex.isRetry) {
			const at = Math.min(index + RETRY_GAP, exercises.length);
			exercises = [...exercises.slice(0, at), retryExercise(ex.item), ...exercises.slice(at)];
		}
		speaker.playChime(result === 'wrong' ? 'wrong' : 'correct');
		announcement = t(lang, result === 'correct' ? 'correct' : result === 'almost' ? 'almost' : 'notQuite');
		await tick();
		continueEl?.focus();
	}

	function choose(option: string) {
		const ex = current;
		if (!ex || !('answer' in ex.kind)) return;
		selected = option;
		void finish(option === ex.kind.answer ? 'correct' : 'wrong');
	}

	function submitParts(e: SubmitEvent) {
		e.preventDefault();
		if (!current) return;
		partsGrade = gradeParts(current.item, parts);
		void finish(combinedGrade(partsGrade));
	}

	async function next() {
		markActive();
		if (index + 1 >= exercises.length) {
			flushStudyTime();
			speaker.playChime('complete');
			phase = 'done';
			return;
		}
		index++;
		resetAnswer();
		await tick();
		if (current?.kind.type === 'typeParts') inputEls[0]?.focus();
		else document.getElementById('exercise-prompt')?.focus();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (phase !== 'session' || !current || showConjugation) return;
		if (!settings.keyboardShortcuts || hasModifier(e) || e.defaultPrevented) return;
		const kind = current.kind;
		if (!isTextEntryTarget(e.target) && grade === null && 'options' in kind) {
			const n = Number(e.key);
			if (n >= 1 && n <= kind.options.length) {
				e.preventDefault();
				choose(kind.options[n - 1]);
				return;
			}
		}
		if (isInteractiveTarget(e.target)) return;
		if (e.key === 'Enter' && (kind.type === 'study' || grade !== null)) {
			e.preventDefault();
			void next();
		}
	}

	onMount(start);
	onDestroy(flushStudyTime);

	function promptKey(ex: VerbExercise): StringKey {
		switch (ex.kind.type) {
			case 'study':
				return 'newVerb';
			case 'choosePast':
				return 'fillPast';
			case 'choosePerfect':
				return 'fillParticiple';
			case 'chooseAux':
				return 'fillAux';
			case 'typeParts':
				return 'typeTheForms';
		}
	}

	const inputClass =
		'card-surface min-w-0 flex-1 rounded-2xl px-4 py-3 text-lg font-semibold focus:border-accent-orange disabled:opacity-80';

	function gradeBorder(g: Grade | undefined): string {
		if (g === 'correct') return 'border-accent-lime';
		if (g === 'almost') return 'border-accent-orange';
		if (g === 'wrong') return 'border-accent-magenta';
		return '';
	}

	let progressPct = $derived(exercises.length > 0 ? Math.round((index / exercises.length) * 100) : 0);
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>{t(lang, 'verbsTitle')} · InDutch</title>
</svelte:head>

{#snippet forms(ex: VerbExercise)}
	{@const c = ex.item.conjugation}
	<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left">
		<dt class="text-sm text-[var(--text-secondary)]">{t(lang, 'pastIk')}</dt>
		<dd class="font-bold" lang="nl">ik {c.pastSingular}</dd>
		<dt class="text-sm text-[var(--text-secondary)]">{t(lang, 'pastWij')}</dt>
		<dd class="font-bold" lang="nl">wij {c.pastPlural}</dd>
		<dt class="text-sm text-[var(--text-secondary)]">{t(lang, 'perfectHij')}</dt>
		<dd class="font-bold" lang="nl">hij {perfectForms(c).join(' / ')}</dd>
	</dl>
{/snippet}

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
				<div
					class="h-2.5 max-w-xs flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]"
					role="progressbar"
					aria-label={t(lang, 'lessonProgress')}
					aria-valuemin={0}
					aria-valuemax={exercises.length}
					aria-valuenow={index}
					aria-valuetext={t(lang, 'progressOf', { n: index, m: exercises.length })}
				>
					<div class="h-full rounded-full bg-gradient-to-r from-accent-orange to-accent-magenta transition-all" style="width: {progressPct}%"></div>
				</div>
			{/if}
		</div>
	</header>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>

	{#if phase === 'session' && current}
		{@const ex = current}
		{@const card = ex.item.card}
		<main id="main" class="mx-auto w-full max-w-xl flex-1 space-y-6 px-4 py-6 outline-none">
			{#if extraOnly && index === 0}
				<p class="rounded-2xl bg-accent-cyan/10 px-4 py-3 text-sm text-accent-cyan-text">{t(lang, 'verbsExtraNotice')}</p>
			{/if}

			<p id="exercise-prompt" tabindex="-1" class="text-center text-sm font-bold text-[var(--text-secondary)] outline-none">
				{t(lang, promptKey(ex))}
			</p>

			<div class="space-y-1 text-center">
				<h1 class="text-3xl font-black tracking-tight" lang="nl">{card.dutch}</h1>
				<p class="text-[var(--text-secondary)]" lang={meaningLang}>{resolveText(card.translation, meaningLang)}</p>
			</div>

			{#if ex.kind.type === 'study'}
				<div class="flex justify-center"><SpeakControls {card} size="lg" /></div>
				<div class="card-surface rounded-3xl p-5">
					{@render forms(ex)}
				</div>
				<button
					type="button"
					onclick={next}
					class="glow-orange w-full rounded-2xl bg-accent-orange py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 cursor-pointer"
				>
					{t(lang, 'continueBtn')}
				</button>
			{:else if ex.kind.type === 'typeParts'}
				{@const frame = partsFrame(ex.item)}
				<form onsubmit={submitParts} class="space-y-5">
					{#each [{ key: 'pastSingular', label: 'pastIk', subject: 'ik' }, { key: 'pastPlural', label: 'pastWij', subject: 'wij' }] as const as field, i}
						{@const g = partsGrade?.[field.key]}
						<label class="block space-y-1.5">
							<span class="text-sm font-bold text-[var(--text-secondary)]">{t(lang, field.label)}</span>
							<span class="flex items-center gap-2 text-lg" lang="nl">
								<span>{field.subject}</span>
								<input
									bind:this={inputEls[i]}
									bind:value={parts[field.key]}
									disabled={grade !== null}
									autocapitalize="off"
									autocomplete="off"
									autocorrect="off"
									spellcheck="false"
									class="{inputClass} {gradeBorder(g)}"
								/>
								{#if frame[field.key].rest}<span>{frame[field.key].rest}</span>{/if}
							</span>
							{#if g && g !== 'correct'}
								<span class="block text-sm font-bold text-accent-lime-text" lang="nl">{field.subject} {ex.item.conjugation[field.key]}</span>
							{/if}
						</label>
					{/each}

					<fieldset class="space-y-1.5">
						<legend class="text-sm font-bold text-[var(--text-secondary)]">{t(lang, 'perfectHij')}</legend>
						<div class="flex flex-wrap items-center gap-2 text-lg" lang="nl">
							<span>hij</span>
							{#each ['heeft', 'is'] as aux}
								<label
									class="inline-flex min-h-12 items-center rounded-2xl border-2 px-3 font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-orange {parts.aux === aux
										? partsGrade
											? partsGrade.aux === 'correct'
												? 'border-accent-lime bg-accent-lime/15'
												: 'border-accent-magenta bg-accent-magenta/15'
											: 'border-accent-orange bg-accent-orange/15'
										: 'border-[var(--border-subtle)]'} {grade === null ? 'cursor-pointer' : 'opacity-80'}"
								>
									<input type="radio" name="aux" value={aux} bind:group={parts.aux} disabled={grade !== null} class="sr-only" />
									{aux}
								</label>
							{/each}
							{#if frame.participle.before}<span>{frame.participle.before}</span>{/if}
							<input
								bind:value={parts.participle}
								disabled={grade !== null}
								aria-label={t(lang, 'perfectHij')}
								autocapitalize="off"
								autocomplete="off"
								autocorrect="off"
								spellcheck="false"
								class="{inputClass} min-w-32 {gradeBorder(partsGrade?.participle)}"
							/>
							{#if frame.participle.after}<span>{frame.participle.after}</span>{/if}
						</div>
						{#if partsGrade && (partsGrade.aux !== 'correct' || partsGrade.participle !== 'correct')}
							<span class="block text-sm font-bold text-accent-lime-text" lang="nl">hij {perfectForms(ex.item.conjugation).join(' / ')}</span>
						{/if}
					</fieldset>

					{#if grade === null}
						<button
							type="submit"
							disabled={!parts.pastSingular.trim() || !parts.pastPlural.trim() || !parts.aux || !parts.participle.trim()}
							class="glow-orange w-full rounded-2xl bg-accent-orange py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110 disabled:opacity-40 cursor-pointer"
						>
							{t(lang, 'check')}
						</button>
					{/if}
				</form>
			{:else}
				{@const kind = ex.kind}
				<p class="card-surface rounded-3xl px-5 py-6 text-center text-2xl font-bold" lang="nl">
					{#if grade === null}
						{sentenceText(kind)}
					{:else}
						{@const { before, after } = aroundGap(kind)}
						{before}<span class="rounded-lg bg-accent-lime/20 px-1.5 text-accent-lime-text">{kind.answer}</span>{after}
					{/if}
				</p>
				<div class="space-y-2.5" role="group" aria-labelledby="exercise-prompt">
					{#each kind.options as option, i}
						{@const isRight = grade !== null && option === kind.answer}
						{@const isWrong = grade !== null && option === selected && option !== kind.answer}
						<button
							type="button"
							disabled={grade !== null}
							onclick={() => choose(option)}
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
								{#if isRight}<Check size={16} strokeWidth={3} />{:else if isWrong}<X size={16} strokeWidth={3} />{:else}{i + 1}{/if}
							</span>
							<span class="flex-1 {isWrong ? 'line-through decoration-2' : ''}" lang="nl">{option}</span>
							{#if isRight}
								<span class="sr-only">({t(lang, 'correctAnswer')})</span>
							{:else if isWrong}
								<span class="sr-only">({t(lang, 'yourChoice')})</span>
							{/if}
						</button>
					{/each}
				</div>
			{/if}

			{#if grade !== null}
				<div
					role="group"
					aria-labelledby="feedback-heading"
					class="space-y-3 rounded-3xl border bg-[var(--bg-card)] p-4 shadow-xl {grade === 'correct'
						? 'border-accent-lime ring-1 ring-accent-lime/25'
						: grade === 'almost'
							? 'border-accent-orange ring-1 ring-accent-orange/25'
							: 'border-accent-magenta ring-1 ring-accent-magenta/25'}"
				>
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
					<p class="text-base font-bold">
						<span lang="nl">{card.dutch}</span>{glossSeparator(meaningLang)}<span lang={meaningLang}>{resolveText(card.translation, meaningLang)}</span>
					</p>
					{@render forms(ex)}
					<div class="flex flex-wrap items-center gap-2">
						<SpeakControls {card} />
						<button
							type="button"
							onclick={() => (showConjugation = true)}
							class="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:border-accent-orange hover:text-accent-orange-text cursor-pointer"
						>
							<ClipboardList size={14} strokeWidth={2.5} aria-hidden="true" />
							{t(lang, 'conjugation')}
						</button>
					</div>
					<button
						bind:this={continueEl}
						type="button"
						onclick={next}
						class="w-full rounded-2xl py-3.5 text-base font-extrabold text-on-accent transition cursor-pointer {grade === 'correct'
							? 'bg-accent-lime'
							: grade === 'almost'
								? 'bg-accent-orange'
								: 'bg-accent-magenta'}"
					>
						{t(lang, 'continueBtn')}
					</button>
				</div>
			{/if}
		</main>

		<ConjugationModal bind:open={showConjugation} verb={card.dutch} conjugation={ex.item.conjugation} />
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
					<div class="tabular-nums text-xl font-black text-accent-lime-text" aria-hidden="true">{correct}/{answered}</div>
					<div class="text-xs text-[var(--text-secondary)]">{t(lang, 'correctCount', { c: correct, t: answered })}</div>
				</div>
				<div class="space-y-1">
					<div class="flex justify-center text-accent-cyan-text" aria-hidden="true"><Timer size={28} strokeWidth={2.25} /></div>
					<div class="tabular-nums text-xl font-black text-accent-cyan-text">{formatDurationMSS((Date.now() - startMs) / 1000)}</div>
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
