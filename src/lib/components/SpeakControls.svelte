<script lang="ts">
	import { speaker, type VoiceSlot } from '$lib/domain/speaker';
	import type { Card } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { Check, Turtle, Volume2 } from 'lucide-svelte';
	import ManIcon from '$lib/icons/ManIcon.svelte';
	import WomanIcon from '$lib/icons/WomanIcon.svelte';
	import type { Component } from 'svelte';

	let {
		card,
		size = 'sm',
		onSpeak
	}: {
		card: Card;
		size?: 'sm' | 'lg';
		onSpeak?: () => void;
	} = $props();

	let lang = $derived(settings.appLang);

	const voices: {
		slot: VoiceSlot;
		icon: Component<{ size?: number; strokeWidth?: number }>;
		labelKey: 'playFemaleVoice' | 'playMaleVoice';
	}[] = [
		{ slot: 1, icon: WomanIcon, labelKey: 'playFemaleVoice' },
		{ slot: 2, icon: ManIcon, labelKey: 'playMaleVoice' }
	];

	let iconSize = $derived(size === 'lg' ? 28 : 18);

	function play(slot?: VoiceSlot, slow = false) {
		onSpeak?.();
		if (slot && !slow) {
			settings.voiceSlot = slot;
		}
		void speaker.speakWord(card, { slot, slow });
	}
</script>

<div class="flex items-center justify-center gap-3">
	{#each voices as voice}
		{@const selected = settings.voiceSlot === voice.slot}
		{@const VoiceIcon = voice.icon}
		<button
			type="button"
			onclick={() => play(voice.slot, false)}
			aria-pressed={selected}
			aria-label={t(lang, voice.labelKey)}
			title={t(lang, voice.labelKey)}
			class="relative inline-flex items-center justify-center gap-1.5 rounded-2xl font-semibold transition active:scale-95 cursor-pointer {size === 'lg'
				? 'h-20 w-24 text-2xl'
				: 'h-11 px-4 text-base'} {selected
				? 'bg-accent-orange/15 text-accent-orange-text ring-2 ring-accent-orange'
				: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'}"
		>
			<VoiceIcon size={iconSize} strokeWidth={2.25} />
			<Volume2 size={size === 'lg' ? 22 : 16} strokeWidth={2.25} aria-hidden="true" />
			{#if selected}
				<span
					class="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-orange text-[11px] font-black text-on-accent"
					aria-hidden="true"><Check size={12} strokeWidth={3.5} aria-hidden="true" /></span
				>
			{/if}
		</button>
	{/each}

	<button
		type="button"
		onclick={() => play(undefined, true)}
		class="inline-flex items-center justify-center rounded-2xl bg-[var(--bg-subtle)] transition hover:bg-accent-cyan/20 active:scale-95 cursor-pointer {size === 'lg'
			? 'h-20 w-20 text-2xl'
			: 'h-11 w-11 text-lg'}"
		aria-label={t(lang, 'playSlowly')}
		title={`${t(lang, 'playSlowly')} (0.6×)`}
	>
		<Turtle size={iconSize} strokeWidth={2.25} aria-hidden="true" />
	</button>
</div>
