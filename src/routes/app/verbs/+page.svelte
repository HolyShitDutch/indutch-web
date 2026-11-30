<script lang="ts">
	import ConjugationModal from '$lib/components/ConjugationModal.svelte';
	import { parseLevel, resolveText, type Level } from '$lib/domain/types';
	import {
		filterVerbs,
		levelsOf,
		participleDisplay,
		verbFilterQuery,
		verbItems,
		verbStatus,
		type VerbFilter,
		type VerbItem,
		type VerbStatus
	} from '$lib/domain/verbs';
	import { t, type StringKey } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { verbs } from '$lib/stores/verbs.svelte';
	import { Play } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let meaningLang = $derived(settings.meaningLang);

	$effect.pre(() => {
		if (app.username) verbs.open(app.username);
	});

	const items = $derived(verbItems(app.decks));
	const levels = $derived(levelsOf(items));

	let filter = $state<VerbFilter>({ level: null, mistakesOnly: false });

	const shown = $derived(filterVerbs(items, filter, verbs.mistakeIds));
	const isFiltered = $derived(filter.level !== null || filter.mistakesOnly);

	const counts = $derived.by(() => {
		const now = Date.now();
		let due = 0;
		let fresh = 0;
		for (const item of shown) {
			const m = verbs.memories.get(item.card.id);
			if (!m || m.lastReview === null) fresh++;
			else if (m.due <= now) due++;
		}
		return { due, fresh };
	});

	const byLevel = $derived(
		levels
			.map((level) => ({ level, items: shown.filter((i) => parseLevel(i.card.level) === level) }))
			.filter((g) => g.items.length > 0)
	);

	const statusLabel: Record<VerbStatus, StringKey> = {
		new: 'verbNew',
		learning: 'verbLearning',
		known: 'verbKnown',
		mistake: 'verbMistake'
	};
	const statusClass: Record<VerbStatus, string> = {
		new: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
		learning: 'bg-accent-cyan/15 text-accent-cyan-text',
		known: 'bg-accent-lime/15 text-accent-lime-text',
		mistake: 'bg-accent-magenta/15 text-accent-magenta-text'
	};

	function setLevel(level: Level | null) {
		filter = { ...filter, level };
	}

	let openItem = $state<VerbItem | null>(null);
	let modalOpen = $state(false);

	function showVerb(item: VerbItem) {
		openItem = item;
		modalOpen = true;
	}

	const chip =
		'inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3.5 py-2 text-sm font-bold transition cursor-pointer';
	const chipOn = 'border-accent-orange bg-accent-orange/15 text-accent-orange-text';
	const chipOff =
		'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-accent-orange hover:text-[var(--text-primary)]';
</script>

<svelte:head>
	<title>{t(lang, 'verbsTitle')} · InDutch</title>
</svelte:head>

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 outline-none sm:px-6 sm:py-8">
	<header class="space-y-1 px-1">
		<h1 class="text-3xl font-black tracking-tight">{t(lang, 'verbsTitle')}</h1>
		<p class="text-sm text-[var(--text-secondary)]">{t(lang, 'verbsIntro', { n: items.length })}</p>
	</header>

	<section class="card-surface space-y-4 rounded-3xl p-5" aria-label={t(lang, 'verbsTitle')}>
		<div class="flex flex-wrap gap-2" role="group" aria-label={t(lang, 'allLevels')}>
			<button type="button" class="{chip} {filter.level === null ? chipOn : chipOff}" aria-pressed={filter.level === null} onclick={() => setLevel(null)}>
				{t(lang, 'allLevels')}
			</button>
			{#each levels as level}
				<button type="button" class="{chip} {filter.level === level ? chipOn : chipOff}" aria-pressed={filter.level === level} onclick={() => setLevel(level)}>
					{level}
				</button>
			{/each}
		</div>

		<label class="flex min-h-11 items-center gap-2.5 text-sm font-bold cursor-pointer">
			<input type="checkbox" bind:checked={filter.mistakesOnly} class="h-4 w-4 accent-[var(--color-accent-orange)]" />
			{t(lang, 'onlyMistakes')}
			<span class="tabular-nums text-xs font-semibold text-[var(--text-secondary)]">{verbs.mistakeIds.size}</span>
		</label>

		<div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
			<p class="text-sm font-bold text-accent-cyan-text tabular-nums">
				{t(lang, 'dueCount', { n: counts.due })} · {t(lang, 'verbsToLearn', { n: counts.fresh })}
			</p>
			{#if shown.length > 0}
				<a
					href={`/app/verbs/practice${verbFilterQuery(filter)}`}
					class="glow-orange inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-accent-orange to-accent-magenta px-5 py-3 text-sm font-extrabold text-on-accent transition hover:brightness-110"
				>
					<Play size={16} fill="currentColor" strokeWidth={2} aria-hidden="true" />
					{isFiltered ? t(lang, 'verbsStartFiltered', { n: shown.length }) : t(lang, 'verbsStart')}
				</a>
			{/if}
		</div>
	</section>

	{#if shown.length === 0}
		<p class="card-surface rounded-3xl p-6 text-center text-[var(--text-secondary)]">{t(lang, 'noVerbsMatch')}</p>
	{/if}

	{#each byLevel as g (g.level)}
		<section class="space-y-2.5">
			<h2 class="flex items-baseline gap-2 px-1 text-lg font-extrabold">
				<span>{g.level}</span>
				<span class="tabular-nums text-sm font-semibold text-[var(--text-secondary)]">{g.items.length}</span>
			</h2>
			<ul class="card-surface divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl">
				{#each g.items as item (item.card.id)}
					{@const status = verbStatus(verbs.memories.get(item.card.id), verbs.mistakeIds.has(item.card.id))}
					{@const part = participleDisplay(item.conjugation)}
					<li>
						<button
							type="button"
							onclick={() => showVerb(item)}
							class="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[var(--bg-subtle)] cursor-pointer"
						>
							<span class="min-w-0 flex-1">
								<span class="block truncate font-bold" lang="nl">{item.card.dutch}</span>
								<span class="block truncate text-xs text-[var(--text-secondary)]" lang={meaningLang}>
									{resolveText(item.card.translation, meaningLang)}
								</span>
							</span>
							<span class="hidden text-right text-sm sm:block" lang="nl">
								{item.conjugation.pastSingular} – {#if part.aux}<span class="font-semibold text-accent-cyan-text">{part.aux}</span>{' '}{/if}{part.participle}
							</span>
							<span class="shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold {statusClass[status]}">
								{t(lang, statusLabel[status])}
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</main>

{#if openItem}
	<ConjugationModal bind:open={modalOpen} verb={openItem.card.dutch} conjugation={openItem.conjugation} />
{/if}
