<script lang="ts">
	import { highlightExample } from '$lib/domain/exampleHighlight';
	import { pickExampleClip, speaker } from '$lib/domain/speaker';
	import { resolveText, type Card } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { Turtle, Volume2 } from 'lucide-svelte';

	let {
		card,
		centered = false,
		onPlay
	}: {
		card: Card;
		centered?: boolean;
		onPlay?: () => void;
	} = $props();

	let lang = $derived(settings.appLang);
	let segments = $derived(
		card.example ? highlightExample(card.dutch, card.example.dutch) : []
	);
	let hasClip = $derived(pickExampleClip(card, settings.voiceSlot) !== null);

	function play(slow: boolean) {
		onPlay?.();
		void speaker.speakExample(card, slow);
	}
</script>

{#if card.example}
	<div class="space-y-1 {centered ? 'text-center' : 'text-left'}">
		<div
			class="flex flex-wrap items-baseline gap-2 {centered ? 'justify-center' : 'justify-start'}"
		>
			{#if hasClip}
				<button
					type="button"
					onclick={() => play(false)}
					class="group inline-flex items-baseline gap-1.5 text-left text-base leading-snug transition hover:opacity-85 cursor-pointer"
				>
					<span lang="nl">
						{#each segments as seg}
							{#if seg.highlighted}
								<strong class="font-bold text-accent-orange-text">{seg.text}</strong>
							{:else}
								{seg.text}
							{/if}
						{/each}
					</span>
					<span
						class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent-orange/15 text-xs text-accent-orange-text group-hover:bg-accent-orange/20"
					>
						<Volume2 size={14} strokeWidth={2.5} aria-hidden="true" />
						<span class="sr-only">{t(lang, 'listen')}</span>
					</span>
				</button>
				<button
					type="button"
					onclick={() => play(true)}
					class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-sm transition hover:bg-accent-cyan/20 cursor-pointer"
					aria-label={t(lang, 'playSlowly')}
					title={`${t(lang, 'playSlowly')} (0.6×)`}
				>
					<Turtle size={16} strokeWidth={2.25} aria-hidden="true" />
				</button>
			{:else}
				<p class="text-base leading-snug" lang="nl">
					{#each segments as seg}
						{#if seg.highlighted}
							<strong class="font-bold text-accent-orange-text">{seg.text}</strong>
						{:else}
							{seg.text}
						{/if}
					{/each}
				</p>
			{/if}
		</div>
		<p class="text-sm text-[var(--text-secondary)]" lang={settings.meaningLang}>
			{resolveText(card.example.translation, settings.meaningLang)}
		</p>
	</div>
{/if}
