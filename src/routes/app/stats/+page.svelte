<script lang="ts">
	import {
		dayKey,
		monthCalendarGrid,
		monthDaysFor,
		parseDayKey,
		shiftPeriodAnchor,
		weekDaysFor,
		type StatsPeriod
	} from '$lib/domain/progress';
	import { formatDurationHMM, t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { tick } from 'svelte';
	import { Check, ChevronLeft, ChevronRight, Circle, Flame, Trophy } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let stats = $derived(app.stats);
	let today = $derived(stats.todayKey);

	let period = $state<StatsPeriod>('week');
	let anchor = $state(dayKey(new Date()));
	let selectedDay = $state(dayKey(new Date()));

	let periodDays = $derived(
		period === 'week' ? weekDaysFor(anchor) : monthDaysFor(anchor)
	);

	let canGoNext = $derived(periodDays[periodDays.length - 1] < today);

	function selectPeriod(p: StatsPeriod) {
		period = p;
		anchor = selectedDay;
	}

	function shift(delta: number) {
		if (delta > 0 && !canGoNext) return;
		const nextAnchor = shiftPeriodAnchor(anchor, delta, period);
		anchor = nextAnchor;
		const days = period === 'week' ? weekDaysFor(nextAnchor) : monthDaysFor(nextAnchor);
		if (days.includes(today)) {
			selectedDay = today;
		} else {
			const beforeToday = days.filter((d) => d <= today);
			selectedDay = beforeToday[beforeToday.length - 1] ?? days[0];
		}
	}

	let periodLabel = $derived.by(() => {
		const locale = lang === 'zh-Hant' ? 'zh-Hant' : 'en-US';
		if (period === 'month') {
			return parseDayKey(anchor).toLocaleDateString(locale, {
				year: 'numeric',
				month: 'long'
			});
		}
		const first = parseDayKey(periodDays[0]);
		const last = parseDayKey(periodDays[periodDays.length - 1]);
		const f = first.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
		const l = last.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
		return `${f} – ${l}`;
	});

	let selectedDayLabel = $derived.by(() => {
		if (selectedDay === today) return t(lang, 'todayLabel');
		const locale = lang === 'zh-Hant' ? 'zh-Hant' : 'en-US';
		return parseDayKey(selectedDay).toLocaleDateString(locale, {
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		});
	});

	function axisLabel(day: string): string {
		const dt = parseDayKey(day);
		if (period === 'week') {
			const locale = lang === 'zh-Hant' ? 'zh-Hant' : 'en-US';
			return dt.toLocaleDateString(locale, { weekday: 'short' });
		}
		const n = dt.getDate();
		return n === 1 || n % 5 === 0 || day === selectedDay ? String(n) : '';
	}

	let locale = $derived(lang === 'zh-Hant' ? 'zh-Hant' : 'en-US');

	/** Full spoken date for accessible names, e.g. "Monday, March 3". */
	function fullDayLabel(day: string): string {
		return parseDayKey(day).toLocaleDateString(locale, {
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		});
	}

	// Only the selected day of each chart is a tab stop; arrow keys move between days
	// (roving tabindex), so a month view is 1 stop per chart instead of ~31.
	let chartFocusDay = $derived(periodDays.includes(selectedDay) ? selectedDay : periodDays[0]);

	async function onChartKey(e: KeyboardEvent) {
		const idx = periodDays.indexOf(chartFocusDay);
		let next = idx;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = Math.min(periodDays.length - 1, idx + 1);
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = Math.max(0, idx - 1);
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = periodDays.length - 1;
		else return;
		e.preventDefault();
		const day = periodDays[next];
		selectedDay = day;
		const group = (e.currentTarget as HTMLElement).closest('[role="radiogroup"]');
		await tick();
		group?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
	}

	// Ring metrics for selected day
	let goalMins = $derived(settings.dailyGoalMinutes > 0 ? settings.dailyGoalMinutes : 15);
	let selMins = $derived(Math.round((stats.secondsPerDay[selectedDay] ?? 0) / 60));
	let selXp = $derived(stats.xpPerDay[selectedDay] ?? 0);
	let selTally = $derived(stats.tallyPerDay[selectedDay] ?? { reviews: 0, newWords: 0 });
	let selWords = $derived(selTally.reviews + selTally.newWords);

	let selectedSummary = $derived(
		`${selectedDayLabel}: ${t(lang, 'minutesShort', { n: selMins })}, ${selXp} ${t(lang, 'xp')}, ${selWords} ${t(lang, 'words')}`
	);

	let ringTimePct = $derived(Math.min(1, selMins / Math.max(1, goalMins)));
	let ringXpPct = $derived(Math.min(1, selXp / 150));
	let ringWordsPct = $derived(Math.min(1, selWords / 15));

	function dashOffset(radius: number, pct: number): number {
		const circ = 2 * Math.PI * radius;
		return circ * (1 - Math.max(0, Math.min(1, pct)));
	}

	// Bar chart series
	let timeSeries = $derived(
		periodDays.map((d) => ({ day: d, value: Math.round((stats.secondsPerDay[d] ?? 0) / 60) }))
	);
	let maxTime = $derived(Math.max(goalMins, ...timeSeries.map((x) => x.value), 10));

	let xpSeries = $derived(
		periodDays.map((d) => ({ day: d, value: stats.xpPerDay[d] ?? 0 }))
	);
	let maxXp = $derived(Math.max(150, ...xpSeries.map((x) => x.value)));

	let wordSeries = $derived(
		periodDays.map((d) => {
			const tl = stats.tallyPerDay[d] ?? { reviews: 0, newWords: 0 };
			return { day: d, newWords: tl.newWords, reviews: tl.reviews, total: tl.newWords + tl.reviews };
		})
	);
	let maxWords = $derived(Math.max(15, ...wordSeries.map((x) => x.total)));

	// Period totals
	let periodTotals = $derived.by(() => {
		let seconds = 0;
		let xp = 0;
		let newWords = 0;
		let reviews = 0;
		let daysStudied = 0;
		for (const d of periodDays) {
			seconds += stats.secondsPerDay[d] ?? 0;
			xp += stats.xpPerDay[d] ?? 0;
			const tl = stats.tallyPerDay[d];
			if (tl) {
				newWords += tl.newWords;
				reviews += tl.reviews;
			}
			if (stats.studyDays.has(d)) daysStudied += 1;
		}
		const perDaySec = daysStudied > 0 ? Math.round(seconds / daysStudied) : 0;
		return { seconds, xp, newWords, reviews, daysStudied, perDaySec };
	});

	let calendarRows = $derived(monthCalendarGrid(selectedDay));
	const weekdayHeaders = $derived(
		lang === 'zh-Hant'
			? ['一', '二', '三', '四', '五', '六', '日']
			: ['M', 'T', 'W', 'T', 'F', 'S', 'S']
	);
</script>

<svelte:head>
	<title>{t(lang, 'navStats')} · InDutch</title>
</svelte:head>

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-16 outline-none sm:px-6 sm:py-8">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-black tracking-tight">{t(lang, 'navStats')}</h1>
		<!-- Week / Month Segmented Switch -->
		<div
			class="flex rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-1 text-xs font-bold"
			role="group"
			aria-label={`${t(lang, 'week')} / ${t(lang, 'month')}`}
		>
			{#each [{ p: 'week' as const, key: 'week' as const }, { p: 'month' as const, key: 'month' as const }] as opt}
				{@const selected = period === opt.p}
				<button
					type="button"
					aria-pressed={selected}
					onclick={() => selectPeriod(opt.p)}
					class="min-h-8 rounded-xl px-3.5 py-1.5 transition cursor-pointer {selected
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)]'}"
				>
					{#if selected}<Check
							size={14}
							strokeWidth={3}
							class="mr-1 inline-block align-[-2px]"
							aria-hidden="true"
						/>{/if}{t(lang, opt.key)}
				</button>
			{/each}
		</div>
	</div>

	<!-- Period Header -->
	<div class="flex items-center justify-between px-1">
		<button
			type="button"
			onclick={() => shift(-1)}
			class="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] font-bold hover:border-accent-orange cursor-pointer"
			aria-label={t(lang, 'previousPeriod')}
		>
			<ChevronLeft size={18} strokeWidth={2.5} aria-hidden="true" />
		</button>
		<h2 class="text-base font-extrabold" aria-live="polite">{periodLabel}</h2>
		<button
			type="button"
			disabled={!canGoNext}
			onclick={() => shift(1)}
			class="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] font-bold hover:border-accent-orange disabled:opacity-30 cursor-pointer"
			aria-label={t(lang, 'nextPeriod')}
		>
			<ChevronRight size={18} strokeWidth={2.5} aria-hidden="true" />
		</button>
	</div>

	<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{selectedSummary}</div>

	<!-- Activity Rings Card -->
	<section class="card-surface rounded-3xl p-6" aria-labelledby="selected-day-heading">
		<h2 id="selected-day-heading" class="mb-4 text-lg font-black">{selectedDayLabel}</h2>
		<div class="flex flex-col items-center gap-6 sm:flex-row sm:justify-around">
			<!-- Decorative: the same values are given as text beside the rings -->
			<svg viewBox="0 0 200 200" class="h-44 w-44 shrink-0 -rotate-90" aria-hidden="true" focusable="false">
				<circle cx="100" cy="100" r="82" fill="none" class="stroke-accent-cyan/20" stroke-width="15" />
				<circle
					cx="100"
					cy="100"
					r="82"
					fill="none"
					class="stroke-accent-cyan transition-all duration-500"
					stroke-width="15"
					stroke-linecap="round"
					stroke-dasharray={2 * Math.PI * 82}
					stroke-dashoffset={dashOffset(82, ringTimePct)}
				/>
				<circle cx="100" cy="100" r="61" fill="none" class="stroke-accent-orange/20" stroke-width="15" />
				<circle
					cx="100"
					cy="100"
					r="61"
					fill="none"
					class="stroke-accent-orange transition-all duration-500"
					stroke-width="15"
					stroke-linecap="round"
					stroke-dasharray={2 * Math.PI * 61}
					stroke-dashoffset={dashOffset(61, ringXpPct)}
				/>
				<circle cx="100" cy="100" r="40" fill="none" class="stroke-accent-lime/20" stroke-width="15" />
				<circle
					cx="100"
					cy="100"
					r="40"
					fill="none"
					class="stroke-accent-lime transition-all duration-500"
					stroke-width="15"
					stroke-linecap="round"
					stroke-dasharray={2 * Math.PI * 40}
					stroke-dashoffset={dashOffset(40, ringWordsPct)}
				/>
			</svg>

			<dl class="grid w-full grid-cols-3 gap-3 text-center sm:w-auto sm:grid-cols-1 sm:text-left">
				<div>
					<dt class="text-xs font-bold text-[var(--text-secondary)]">{t(lang, 'studyTime')}</dt>
					<dd class="tabular-nums text-xl font-black text-accent-cyan-text">
						{selMins}/{t(lang, 'minutesShort', { n: goalMins })}
					</dd>
				</div>
				<div>
					<dt class="text-xs font-bold text-[var(--text-secondary)]">{t(lang, 'xp')}</dt>
					<dd class="tabular-nums text-xl font-black text-accent-orange-text">{selXp}/150</dd>
				</div>
				<div>
					<dt class="text-xs font-bold text-[var(--text-secondary)]">{t(lang, 'words')}</dt>
					<dd class="tabular-nums text-xl font-black text-accent-lime-text">{selWords}/15</dd>
				</div>
			</dl>
		</div>
	</section>

	<!--
		Bar charts. Each day is ONE control (bar + axis label merged). In month view the
		columns can be narrower than 24px; the calendar below offers the same day selection
		with large targets (WCAG 2.5.8 "equivalent" exception).
	-->
	{#snippet dayColumn(day: string, ariaLabel: string, valueText: string, selColor: string, bar: import('svelte').Snippet)}
		{@const isSel = selectedDay === day}
		<button
			type="button"
			role="radio"
			aria-checked={isSel}
			aria-label={ariaLabel}
			tabindex={day === chartFocusDay ? 0 : -1}
			data-day={day}
			onclick={() => (selectedDay = day)}
			onkeydown={onChartKey}
			class="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1 cursor-pointer"
			title={ariaLabel}
		>
			<span class="flex h-full w-full flex-col items-center justify-end border-b border-[var(--border-strong)] pb-1" aria-hidden="true">
				{#if isSel && valueText}
					<span class="tabular-nums mb-1 text-[10px] font-extrabold {selColor}">{valueText}</span>
				{/if}
				{@render bar()}
			</span>
			<span
				class="h-5 w-full truncate rounded-md text-center text-[11px] leading-5 font-bold transition {isSel
					? 'bg-[var(--text-primary)] text-[var(--bg-card)]'
					: 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'}"
				aria-hidden="true"
			>
				{axisLabel(day) || ' '}
			</span>
		</button>
	{/snippet}

	{#snippet emptyBar()}
		<span class="block h-[3px] w-full max-w-6 rounded-full bg-[var(--border-strong)]"></span>
	{/snippet}

	<section class="card-surface space-y-7 rounded-3xl p-6" aria-label={`${t(lang, 'studyTime')}, ${t(lang, 'xp')}, ${t(lang, 'words')}`}>
		<!-- Study Time Bars -->
		<div>
			<div class="mb-3 flex items-center justify-between">
				<h3 id="chart-time" class="text-sm font-extrabold">{t(lang, 'studyTime')} (min)</h3>
				{#if settings.dailyGoalMinutes > 0}
					<span class="text-xs font-bold text-accent-cyan-text">
						{t(lang, 'goal')}: {t(lang, 'minutesShort', { n: settings.dailyGoalMinutes })}
					</span>
				{/if}
			</div>
			<div class="relative flex h-32 items-stretch gap-1.5" role="radiogroup" aria-labelledby="chart-time">
				{#if settings.dailyGoalMinutes > 0}
					<div
						class="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-accent-cyan"
						style="bottom: calc(29px + (100% - 29px) * {Math.min(1, settings.dailyGoalMinutes / maxTime)})"
						aria-hidden="true"
					></div>
				{/if}
				{#each timeSeries as item (item.day)}
					{#snippet timeBar()}
						{#if item.value > 0}
							<span
								class="block w-full max-w-8 rounded-t-lg bg-accent-cyan transition-all {selectedDay === item.day ? 'ring-2 ring-[var(--text-primary)]' : ''}"
								style="height: {Math.max(8, (item.value / maxTime) * 100)}%"
							></span>
						{:else}
							{@render emptyBar()}
						{/if}
					{/snippet}
					{@render dayColumn(
						item.day,
						`${fullDayLabel(item.day)}: ${t(lang, 'minutesShort', { n: item.value })}`,
						item.value > 0 ? `${item.value}` : '',
						'text-accent-cyan-text',
						timeBar
					)}
				{/each}
			</div>
		</div>

		<!-- XP Bars -->
		<div>
			<h3 id="chart-xp" class="mb-3 text-sm font-extrabold">{t(lang, 'xp')}</h3>
			<div class="flex h-28 items-stretch gap-1.5" role="radiogroup" aria-labelledby="chart-xp">
				{#each xpSeries as item (item.day)}
					{#snippet xpBar()}
						{#if item.value > 0}
							<span
								class="block w-full max-w-8 rounded-t-lg bg-accent-orange transition-all {selectedDay === item.day ? 'ring-2 ring-[var(--text-primary)]' : ''}"
								style="height: {Math.max(8, (item.value / maxXp) * 100)}%"
							></span>
						{:else}
							{@render emptyBar()}
						{/if}
					{/snippet}
					{@render dayColumn(
						item.day,
						`${fullDayLabel(item.day)}: ${item.value} ${t(lang, 'xp')}`,
						item.value > 0 ? `${item.value}` : '',
						'text-accent-orange-text',
						xpBar
					)}
				{/each}
			</div>
		</div>

		<!-- Words Bars (Stacked New + Reviews) -->
		<div>
			<div class="mb-3 flex items-center justify-between">
				<h3 id="chart-words" class="text-sm font-extrabold">{t(lang, 'words')}</h3>
				<div class="flex items-center gap-3 text-[11px] font-bold text-[var(--text-secondary)]" aria-hidden="true">
					<span class="flex items-center gap-1">
						<span class="h-3 w-3 rounded-sm bg-accent-lime ring-1 ring-[var(--border-strong)]"></span>
						{t(lang, 'newWordsLabel')}
					</span>
					<span class="flex items-center gap-1">
						<span class="h-3 w-3 rounded-sm bg-chart-review bg-[repeating-linear-gradient(45deg,transparent_0_2px,rgba(255,255,255,0.45)_2px_4px)] ring-1 ring-[var(--border-strong)]"></span>
						{t(lang, 'reviewsLabel')}
					</span>
				</div>
			</div>
			<div class="flex h-28 items-stretch gap-1.5" role="radiogroup" aria-labelledby="chart-words">
				{#each wordSeries as item (item.day)}
					{#snippet wordsBar()}
						{#if item.total > 0}
							<span
								class="flex w-full max-w-8 flex-col justify-end gap-px overflow-hidden rounded-t-lg {selectedDay === item.day ? 'ring-2 ring-[var(--text-primary)]' : ''}"
								style="height: {Math.max(10, (item.total / maxWords) * 100)}%"
							>
								{#if item.newWords > 0}
									<span class="block w-full bg-accent-lime" style="flex: {item.newWords}"></span>
								{/if}
								{#if item.reviews > 0}
									<!-- Striped so the two series differ by more than colour (WCAG 1.4.1) -->
									<span
										class="block w-full bg-chart-review bg-[repeating-linear-gradient(45deg,transparent_0_2px,rgba(255,255,255,0.45)_2px_4px)]"
										style="flex: {item.reviews}"
									></span>
								{/if}
							</span>
						{:else}
							{@render emptyBar()}
						{/if}
					{/snippet}
					{@render dayColumn(
						item.day,
						`${fullDayLabel(item.day)}: ${item.newWords} ${t(lang, 'newWordsLabel')}, ${item.reviews} ${t(lang, 'reviewsLabel')}`,
						item.total > 0 ? `${item.total}` : '',
						'text-accent-lime-text',
						wordsBar
					)}
				{/each}
			</div>
		</div>
	</section>

	<!-- Period Totals -->
	<section class="card-surface rounded-3xl p-6" aria-labelledby="totals-heading">
		<h2 id="totals-heading" class="mb-4 text-lg font-black">
			{period === 'week' ? t(lang, 'thisWeek') : t(lang, 'thisMonth')}
		</h2>
		<dl class="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'studyTime')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black">{formatDurationHMM(periodTotals.seconds)}</dd>
			</div>
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'xp')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black text-accent-orange-text">{periodTotals.xp}</dd>
			</div>
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'newWordsLabel')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black">{periodTotals.newWords}</dd>
			</div>
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'reviewsLabel')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black">{periodTotals.reviews}</dd>
			</div>
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'daysStudied')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black">
					{periodTotals.daysStudied}/{periodDays.length}
				</dd>
			</div>
			<div class="rounded-2xl bg-[var(--bg-subtle)] p-3.5">
				<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'perStudyDay')}</dt>
				<dd class="tabular-nums mt-1 text-xl font-black">{formatDurationHMM(periodTotals.perDaySec)}</dd>
			</div>
		</dl>
	</section>

	<!-- Streaks + Month Calendar Grid -->
	<section class="card-surface space-y-5 rounded-3xl p-6" aria-label={t(lang, 'daysStudied')}>
		<dl class="grid grid-cols-2 gap-4">
			<div class="flex items-center gap-3 rounded-2xl bg-[var(--bg-subtle)] p-4">
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-magenta/15 text-accent-magenta-text" aria-hidden="true">
					<Flame size={22} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<div>
					<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'currentStreak')}</dt>
					<dd class="tabular-nums text-xl font-black">
						{t(lang, 'daysCount', { n: stats.currentStreak })}
					</dd>
				</div>
			</div>
			<div class="flex items-center gap-3 rounded-2xl bg-[var(--bg-subtle)] p-4">
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-orange/15 text-accent-orange-text" aria-hidden="true">
					<Trophy size={22} strokeWidth={2.25} aria-hidden="true" />
				</span>
				<div>
					<dt class="text-xs text-[var(--text-secondary)]">{t(lang, 'longestStreak')}</dt>
					<dd class="tabular-nums text-xl font-black">
						{t(lang, 'daysCount', { n: stats.longestStreak })}
					</dd>
				</div>
			</div>
		</dl>

		<div>
			<div class="mb-2 grid grid-cols-7 text-center text-xs font-bold text-[var(--text-secondary)]" aria-hidden="true">
				{#each weekdayHeaders as wd}
					<span>{wd}</span>
				{/each}
			</div>
			<div class="space-y-1.5">
				{#each calendarRows as row}
					<div class="grid grid-cols-7 gap-1.5">
						{#each row as cell}
							{#if cell === null}
								<div></div>
							{:else}
								{@const studied = stats.studyDays.has(cell)}
								{@const isToday = cell === today}
								{@const isSelected = cell === selectedDay}
								{@const isFuture = cell > today}
								<button
									type="button"
									disabled={isFuture}
									aria-pressed={isSelected}
									aria-current={isToday ? 'date' : undefined}
									aria-label={`${fullDayLabel(cell)}${studied ? `, ${t(lang, 'studied')}` : ''}`}
									onclick={() => {
										selectedDay = cell;
										anchor = cell;
									}}
									class="tabular-nums relative flex h-9 flex-col items-center justify-center rounded-xl text-xs font-bold leading-none transition cursor-pointer {studied
										? 'bg-gradient-to-br from-accent-orange to-accent-magenta text-on-accent'
										: 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'} {isSelected
										? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-card)]'
										: isToday
											? 'ring-2 ring-accent-cyan'
											: ''} {isToday ? 'underline decoration-2 underline-offset-2' : ''} {isFuture
										? 'opacity-40 cursor-default'
										: ''}"
								>
									<span aria-hidden="true">{Number(cell.slice(-2))}</span>
									{#if studied}
										<Circle size={5} fill="currentColor" strokeWidth={0} class="mt-0.5" aria-hidden="true" />
									{/if}
								</button>
							{/if}
						{/each}
					</div>
				{/each}
			</div>
		</div>
	</section>
</main>
