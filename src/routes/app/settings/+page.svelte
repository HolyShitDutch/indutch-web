<script lang="ts">
	import { goto } from '$app/navigation';
	import type {
		ThemeMode,
		TranslationLanguageSetting,
		UiLanguageSetting
	} from '$lib/domain/types';
	import { formatMinutesLabel, t } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { Check } from 'lucide-svelte';
	import PasskeyManager from '$lib/components/PasskeyManager.svelte';
	import ManIcon from '$lib/icons/ManIcon.svelte';
	import WomanIcon from '$lib/icons/WomanIcon.svelte';

	let lang = $derived(settings.appLang);
	let signingOut = $state(false);

	const goalPresets = [0, 15, 30, 45, 60, 90, 120];
	const themeOptions: { value: ThemeMode; labelKey: 'themeSystem' | 'themeLight' | 'themeDark' }[] = [
		{ value: 'system', labelKey: 'themeSystem' },
		{ value: 'light', labelKey: 'themeLight' },
		{ value: 'dark', labelKey: 'themeDark' }
	];

	async function handleSignOut() {
		signingOut = true;
		try {
			await app.signOut();
			await goto('/');
		} finally {
			signingOut = false;
		}
	}
</script>

<svelte:head>
	<title>{t(lang, 'settings')} · InDutch</title>
</svelte:head>

{#snippet sectionHeading(id: string, key: Parameters<typeof t>[1])}
	<h2 {id} class="px-1 text-xs font-extrabold tracking-wider text-accent-orange-text uppercase">
		{t(lang, key)}
	</h2>
{/snippet}

{#snippet check(selected: boolean)}
	{#if selected}<Check
			size={14}
			strokeWidth={3}
			class="mr-1 inline-block align-[-2px]"
			aria-hidden="true"
		/>{/if}
{/snippet}

<main id="main" tabindex="-1" class="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-16 outline-none sm:px-6 sm:py-8">
	<h1 class="text-3xl font-black tracking-tight">{t(lang, 'settings')}</h1>

	<!-- Lessons -->
	<section class="space-y-2" aria-labelledby="sec-lessons">
		{@render sectionHeading('sec-lessons', 'lessonsSection')}
		<div class="card-surface divide-y divide-[var(--border-subtle)] rounded-3xl">
			<label class="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
				<span class="font-semibold">{t(lang, 'autoAdvanceLabel')}</span>
				<input
					type="checkbox"
					bind:checked={settings.autoAdvance}
					class="h-5 w-5 shrink-0 accent-accent-orange cursor-pointer"
				/>
			</label>
			<label class="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
				<span class="font-semibold">{t(lang, 'answerSoundsLabel')}</span>
				<input
					type="checkbox"
					checked={!settings.chimesMuted}
					onchange={(e) => (settings.chimesMuted = !(e.currentTarget as HTMLInputElement).checked)}
					class="h-5 w-5 shrink-0 accent-accent-orange cursor-pointer"
				/>
			</label>
			<label class="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
				<span class="font-semibold">{t(lang, 'keyboardShortcutsLabel')}</span>
				<input
					type="checkbox"
					bind:checked={settings.keyboardShortcuts}
					class="h-5 w-5 shrink-0 accent-accent-orange cursor-pointer"
				/>
			</label>
		</div>
	</section>

	<!-- Study Goal -->
	<section class="space-y-2" aria-labelledby="sec-goal">
		{@render sectionHeading('sec-goal', 'studyGoalSection')}
		<div class="card-surface space-y-4 rounded-3xl p-5">
			<div class="flex items-center justify-between">
				<span id="goal-label" class="font-semibold">{t(lang, 'dailyStudyTime')}</span>
				<span class="tabular-nums font-bold text-accent-cyan-text" role="status" aria-live="polite">
					{formatMinutesLabel(settings.dailyGoalMinutes, lang)}
				</span>
			</div>
			<div class="flex flex-wrap gap-2" role="group" aria-labelledby="goal-label">
				{#each goalPresets as preset}
					{@const selected = settings.dailyGoalMinutes === preset}
					<button
						type="button"
						aria-pressed={selected}
						onclick={() => (settings.dailyGoalMinutes = preset)}
						class="min-h-8 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer {selected
							? 'bg-accent-orange text-on-accent'
							: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
					>
						{@render check(selected)}{preset === 0 ? t(lang, 'off') : formatMinutesLabel(preset, lang)}
					</button>
				{/each}
			</div>
			{#if settings.dailyGoalMinutes > 0}
				<div class="flex items-center justify-end gap-2 pt-1">
					<button
						type="button"
						onclick={() => (settings.dailyGoalMinutes = Math.max(5, settings.dailyGoalMinutes - 5))}
						class="h-9 w-9 rounded-xl bg-[var(--bg-subtle)] font-black hover:bg-accent-orange/20 cursor-pointer"
						aria-label={t(lang, 'decreaseGoal')}
					>
						<span aria-hidden="true">−</span>
					</button>
					<button
						type="button"
						onclick={() => (settings.dailyGoalMinutes = Math.min(480, settings.dailyGoalMinutes + 5))}
						class="h-9 w-9 rounded-xl bg-[var(--bg-subtle)] font-black hover:bg-accent-orange/20 cursor-pointer"
						aria-label={t(lang, 'increaseGoal')}
					>
						<span aria-hidden="true">+</span>
					</button>
				</div>
			{/if}
		</div>
	</section>

	<!-- Appearance -->
	<section class="space-y-2" aria-labelledby="sec-appearance">
		{@render sectionHeading('sec-appearance', 'appearanceSection')}
		<div class="card-surface grid grid-cols-3 gap-2 rounded-3xl p-2" role="group" aria-labelledby="sec-appearance">
			{#each themeOptions as opt}
				{@const selected = settings.theme === opt.value}
				<button
					type="button"
					aria-pressed={selected}
					onclick={() => (settings.theme = opt.value)}
					class="rounded-2xl py-2.5 text-sm font-bold transition cursor-pointer {selected
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'}"
				>
					{@render check(selected)}{t(lang, opt.labelKey)}
				</button>
			{/each}
		</div>
	</section>

	<!-- Languages -->
	<section class="space-y-2">
		<h2 class="px-1 text-xs font-extrabold tracking-wider text-accent-orange-text uppercase">
			<label for="ui-language">{t(lang, 'screensInSection')}</label>
		</h2>
		<div class="card-surface rounded-3xl p-4">
			<select
				id="ui-language"
				aria-describedby="ui-language-hint"
				value={settings.uiLanguage}
				onchange={(e) =>
					(settings.uiLanguage = (e.currentTarget as HTMLSelectElement).value as UiLanguageSetting)}
				class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm font-bold"
			>
				<option value="system">{t(lang, 'themeSystem')}</option>
				<option value="en" lang="en">English</option>
				<option value="zh-Hant" lang="zh-Hant">繁體中文</option>
			</select>
		</div>
		<p id="ui-language-hint" class="px-2 text-xs text-[var(--text-muted)]">{t(lang, 'screensInFooter')}</p>
	</section>

	<section class="space-y-2">
		<h2 class="px-1 text-xs font-extrabold tracking-wider text-accent-orange-text uppercase">
			<label for="meaning-language">{t(lang, 'meaningsInSection')}</label>
		</h2>
		<div class="card-surface rounded-3xl p-4">
			<select
				id="meaning-language"
				aria-describedby="meaning-language-hint"
				value={settings.translationLanguage}
				onchange={(e) =>
					(settings.translationLanguage = (e.currentTarget as HTMLSelectElement)
						.value as TranslationLanguageSetting)}
				class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm font-bold"
			>
				<option value="app">{t(lang, 'sameAsScreens')}</option>
				<option value="en" lang="en">English</option>
				<option value="zh-Hant" lang="zh-Hant">繁體中文</option>
			</select>
		</div>
		<p id="meaning-language-hint" class="px-2 text-xs text-[var(--text-muted)]">{t(lang, 'meaningsInFooter')}</p>
	</section>

	<!-- Voice -->
	<section class="space-y-2" aria-labelledby="sec-voice">
		{@render sectionHeading('sec-voice', 'voiceSection')}
		<div class="card-surface grid grid-cols-2 gap-2 rounded-3xl p-2" role="group" aria-labelledby="sec-voice">
			{#each [{ slot: 1 as const, icon: WomanIcon, key: 'voiceFemale' as const }, { slot: 2 as const, icon: ManIcon, key: 'voiceMale' as const }] as v}
				{@const selected = settings.voiceSlot === v.slot}
				{@const VoiceIcon = v.icon}
				<button
					type="button"
					aria-pressed={selected}
					onclick={() => (settings.voiceSlot = v.slot)}
					class="rounded-2xl py-3 text-sm font-bold transition cursor-pointer {selected
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'}"
				>
					{@render check(selected)}<VoiceIcon
							size={18}
							strokeWidth={2.25}
							class="mr-1 inline-block align-[-3px]"
						/>
					{t(lang, v.key)}
				</button>
			{/each}
		</div>
	</section>

	<!-- Passkeys -->
	<PasskeyManager />

	<!-- Account -->
	<section class="space-y-2" aria-labelledby="sec-account">
		{@render sectionHeading('sec-account', 'accountSection')}
		<div class="card-surface divide-y divide-[var(--border-subtle)] rounded-3xl">
			<div class="flex items-center justify-between px-5 py-4 text-sm">
				<span class="text-[var(--text-secondary)]">{t(lang, 'signedInAs')}</span>
				<span class="font-extrabold">{app.username}</span>
			</div>
			<button
				type="button"
				disabled={signingOut}
				aria-busy={signingOut}
				onclick={handleSignOut}
				class="w-full px-5 py-4 text-left text-sm font-extrabold text-accent-magenta-text transition hover:bg-accent-magenta/10 disabled:opacity-70 cursor-pointer"
			>
				{t(lang, 'signOut')}
			</button>
		</div>
	</section>
</main>
