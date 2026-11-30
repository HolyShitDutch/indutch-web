<script lang="ts">
	import { gradeSentenceTiles } from '$lib/domain/sentenceTiles';
	import { speaker, type VoiceSlot } from '$lib/domain/speaker';
	import type { Language } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import ManIcon from '$lib/icons/ManIcon.svelte';
	import WomanIcon from '$lib/icons/WomanIcon.svelte';
	import { tick } from 'svelte';
	import {
		ArrowRight,
		Check,
		Flame,
		Lightbulb,
		PartyPopper,
		Sparkles,
		TriangleAlert,
		Turtle,
		Volume2,
		X
	} from 'lucide-svelte';

	let { lang }: { lang: Language } = $props();

	let step = $state<0 | 1 | 2>(0);
	let rootEl = $state<HTMLElement | null>(null);

	/** Change card; when the trigger lives inside the card it disappears, so move focus to the new card heading. */
	async function goStep(next: 0 | 1 | 2, moveFocus = true) {
		step = next;
		await tick();
		if (rootEl && rootEl.getBoundingClientRect().top < 0) {
			rootEl.scrollIntoView({ block: 'start', behavior: 'instant' });
		}
		if (!moveFocus) return;
		rootEl?.querySelector<HTMLElement>('[data-demo-focus]')?.focus({ preventScroll: true });
	}

	async function focusIn(selector: string) {
		await tick();
		rootEl?.querySelector<HTMLElement>(selector)?.focus();
	}

	// Step 1: multiple choice
	const mcOptions = $derived(
		lang === 'zh-Hant'
			? ['起司麵包', '黑咖啡', '腳踏車道', '陣雨']
			: ['cheese sandwich', 'black coffee', 'bicycle lane', 'rain shower']
	);
	const mcAnswer = $derived(lang === 'zh-Hant' ? '起司麵包' : 'cheese sandwich');
	let mcPicked = $state<string | null>(null);

	// Step 2: sentence tiles
	const tilePool = ['probleem', 'hebben', 'serieus', 'we', 'een'];
	const tileSolution = ['we', 'hebben', 'een', 'serieus', 'probleem'];
	let placedIndices = $state<number[]>([]);
	let tileGrade = $state<'correct' | 'almost' | 'wrong' | null>(null);

	const demoClips: Record<VoiceSlot, Record<string, string>> = {
		1: {
			'het ravefeest': '/audio/demo-ravefeest.mp3?v=2',
			'het broodje kaas': '/audio/demo-broodje-kaas.mp3',
			'We hebben een serieus probleem.': '/audio/demo-serieus-probleem.mp3'
		},
		2: {
			'het ravefeest': '/audio/male/demo-ravefeest.mp3',
			'het broodje kaas': '/audio/male/demo-broodje-kaas.mp3',
			'We hebben een serieus probleem.': '/audio/male/demo-serieus-probleem.mp3'
		}
	};

	function tileUrl(word: string, slot: VoiceSlot = settings.voiceSlot): string {
		return slot === 2 ? `/audio/tiles/male/${word}.mp3` : `/audio/tiles/${word}.mp3`;
	}

	function selectVoice(slot: VoiceSlot, replayText?: string) {
		settings.voiceSlot = slot;
		if (replayText) {
			speakDemo(replayText, false, slot);
		}
	}

	function speakDemo(text: string, slow = false, slot: VoiceSlot = settings.voiceSlot) {
		const url = demoClips[slot][text];
		if (url) {
			void speaker.speakClip(url, text, slow);
		} else {
			void speaker.speakTextFallback(text, slow);
		}
	}

	function pickMc(opt: string) {
		if (mcPicked !== null) return;
		mcPicked = opt;
		void focusIn('[data-demo-next]');
		speaker.playChime(opt === mcAnswer ? 'correct' : 'wrong');
		speakDemo('het broodje kaas', false);
	}

	async function tapPoolTile(idx: number) {
		if (tileGrade !== null || placedIndices.includes(idx)) return;
		const word = tilePool[idx];
		placedIndices = [...placedIndices, idx];
		const wordMs = speaker.speakClip(tileUrl(word), word, false);
		if (placedIndices.length === tilePool.length) {
			const placedWords = placedIndices.map((i) => tilePool[i]);
			const grade = gradeSentenceTiles(placedWords, tileSolution);
			tileGrade = grade;
			void focusIn('[data-demo-replay]');
			const ms = await wordMs;
			if (step !== 2 || tileGrade !== grade) return;
			if (ms > 0) {
				await new Promise((r) => setTimeout(r, ms));
				if (step !== 2 || tileGrade !== grade) return;
			}
			speaker.playChime(grade === 'wrong' ? 'wrong' : 'correct');
			await new Promise((r) => setTimeout(r, 250));
			if (step !== 2 || tileGrade !== grade) return;
			speakDemo('We hebben een serieus probleem.', false);
		} else {
			// The tapped tile is now disabled: keep focus on the next free tile (WCAG 2.4.3).
			for (let s = 1; s < tilePool.length; s++) {
				const next = (idx + s) % tilePool.length;
				if (!placedIndices.includes(next)) {
					void focusIn(`[data-demo-pool="${next}"]`);
					break;
				}
			}
		}
	}

	function removePlaced(pos: number) {
		if (tileGrade !== null) return;
		const tileIdx = placedIndices[pos];
		placedIndices = placedIndices.filter((_, i) => i !== pos);
		void focusIn(`[data-demo-pool="${tileIdx}"]`);
	}

	function resetDemo() {
		mcPicked = null;
		placedIndices = [];
		tileGrade = null;
		void goStep(0);
	}
</script>

<div class="card-surface overflow-hidden rounded-3xl p-6 sm:p-8" bind:this={rootEl}>
	<div class="mb-6 flex items-center justify-between">
		<div class="flex items-center gap-1" role="group" aria-label={t(lang, 'tryDemoTitle')}>
			{#each [0, 1, 2] as idx}
				<!-- 24×24 hit area around a small visual dot (WCAG 2.5.8) -->
				<button
					type="button"
					onclick={() => goStep(idx as 0 | 1 | 2, false)}
					aria-current={step === idx ? 'step' : undefined}
					aria-label={t(lang, 'demoCard', { n: idx + 1 })}
					class="group flex h-6 min-w-6 items-center justify-center cursor-pointer"
				>
					<span
						class="block h-2.5 rounded-full transition-all {step === idx
							? 'w-10 bg-gradient-to-r from-accent-orange to-accent-magenta'
							: 'w-2.5 bg-[var(--border-strong)] group-hover:bg-accent-orange'}"
					></span>
				</button>
			{/each}
		</div>
		<div class="flex items-center gap-2">
			<div
				class="flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
				role="group"
				aria-label={lang === 'zh-Hant' ? '語音' : 'Voice'}
			>
				<button
					type="button"
					onclick={() => selectVoice(1, step === 0 ? 'het ravefeest' : step === 1 ? 'het broodje kaas' : undefined)}
					aria-pressed={settings.voiceSlot === 1}
					aria-label={t(lang, 'playFemaleVoice')}
					title={t(lang, 'playFemaleVoice')}
					class="inline-flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer {settings.voiceSlot === 1
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
				>
					<WomanIcon size={16} strokeWidth={2.25} />
				</button>
				<button
					type="button"
					onclick={() => selectVoice(2, step === 0 ? 'het ravefeest' : step === 1 ? 'het broodje kaas' : undefined)}
					aria-pressed={settings.voiceSlot === 2}
					aria-label={t(lang, 'playMaleVoice')}
					title={t(lang, 'playMaleVoice')}
					class="inline-flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer {settings.voiceSlot === 2
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
				>
					<ManIcon size={16} strokeWidth={2.25} />
				</button>
			</div>
			<span class="rounded-full bg-accent-cyan/15 px-3 py-1 text-xs font-bold text-accent-cyan-text">
				{step + 1} / 3
			</span>
		</div>
	</div>

	<!-- Persistent live region for quiz feedback (WCAG 4.1.3) -->
	<div role="status" aria-live="polite" class="sr-only">
		{#if step === 1 && mcPicked !== null}
			{mcPicked === mcAnswer ? t(lang, 'correct') : `${t(lang, 'notQuite')} ${t(lang, 'correctAnswer')}: ${mcAnswer}`}
		{:else if step === 2 && tileGrade !== null}
			{tileGrade === 'correct' ? t(lang, 'correct') : tileGrade === 'almost' ? t(lang, 'almost') : t(lang, 'notQuite')}
			<span lang="nl">We hebben een serieus probleem.</span>
		{/if}
	</div>

	{#if step === 0}
		<div class="space-y-5 text-center">
			<h3
				tabindex="-1"
				data-demo-focus
				class="inline-block rounded-full bg-accent-orange/15 px-3 py-1 text-xs font-bold text-accent-orange-text outline-none"
			>
				{lang === 'zh-Hant' ? '1 · 聽荷蘭語發音' : '1 · Listen & Learn'}
			</h3>
			<div>
				<p class="text-4xl font-black tracking-tight" lang="nl">het ravefeest</p>
				<p class="mt-1 font-ipa text-base text-[var(--text-secondary)]">/ˈreːf.feːst/</p>
			</div>
			<p class="text-xl font-semibold text-[var(--text-secondary)]">
				{lang === 'zh-Hant' ? '電音派對' : 'rave party'}
			</p>
			<div class="flex items-center justify-center gap-3">
				<button
					type="button"
					onclick={() => selectVoice(1, 'het ravefeest')}
					aria-pressed={settings.voiceSlot === 1}
					aria-label={t(lang, 'playFemaleVoice')}
					title={t(lang, 'playFemaleVoice')}
					class="relative inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-base font-semibold transition active:scale-95 cursor-pointer {settings.voiceSlot === 1
						? 'bg-accent-orange/15 text-accent-orange-text ring-2 ring-accent-orange'
						: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'}"
				>
					<WomanIcon size={18} strokeWidth={2.25} />
					<Volume2 size={16} strokeWidth={2.25} aria-hidden="true" />
					{#if settings.voiceSlot === 1}
						<span
							class="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-orange text-[11px] font-black text-on-accent"
							aria-hidden="true"><Check size={12} strokeWidth={3.5} aria-hidden="true" /></span
						>
					{/if}
				</button>
				<button
					type="button"
					onclick={() => selectVoice(2, 'het ravefeest')}
					aria-pressed={settings.voiceSlot === 2}
					aria-label={t(lang, 'playMaleVoice')}
					title={t(lang, 'playMaleVoice')}
					class="relative inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-base font-semibold transition active:scale-95 cursor-pointer {settings.voiceSlot === 2
						? 'bg-accent-orange/15 text-accent-orange-text ring-2 ring-accent-orange'
						: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'}"
				>
					<ManIcon size={18} strokeWidth={2.25} />
					<Volume2 size={16} strokeWidth={2.25} aria-hidden="true" />
					{#if settings.voiceSlot === 2}
						<span
							class="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent-orange text-[11px] font-black text-on-accent"
							aria-hidden="true"><Check size={12} strokeWidth={3.5} aria-hidden="true" /></span
						>
					{/if}
				</button>
				<button
					type="button"
					onclick={() => speakDemo('het ravefeest', true)}
					aria-label={`${t(lang, 'playSlowly')} 0.6×`}
					title={`${t(lang, 'playSlowly')} (0.6×)`}
					class="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] transition hover:bg-accent-cyan/20 active:scale-95 cursor-pointer"
				>
					<Turtle size={18} strokeWidth={2.25} aria-hidden="true" />
				</button>
			</div>
			<div class="pt-2">
				<button
					type="button"
					onclick={() => goStep(1)}
					class="inline-flex items-center gap-1 text-sm font-bold text-accent-orange-text underline-offset-2 hover:underline cursor-pointer"
				>
					{lang === 'zh-Hant' ? '下一張示範卡' : 'Next demo card'}
					<ArrowRight size={16} strokeWidth={2.5} aria-hidden="true" />
				</button>
			</div>
		</div>
	{:else if step === 1}
		<div class="space-y-5">
			<div class="text-center">
				<h3
					tabindex="-1"
					data-demo-focus
					id="demo-mc-prompt"
					class="inline-block rounded-full bg-accent-magenta/15 px-3 py-1 text-xs font-bold text-accent-magenta-text outline-none"
				>
					{lang === 'zh-Hant' ? '2 · 選擇正確意思' : '2 · Pick the Meaning'}
				</h3>
				<p class="mt-3 text-3xl font-black" lang="nl">het broodje kaas</p>
				<p class="mt-1 font-ipa text-base text-[var(--text-secondary)]">/ˈbroːtʃə kaːs/</p>
			</div>

			<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-labelledby="demo-mc-prompt">
				{#each mcOptions as opt}
					{@const isRight = mcPicked !== null && opt === mcAnswer}
					{@const isWrong = mcPicked === opt && opt !== mcAnswer}
					<button
						type="button"
						onclick={() => pickMc(opt)}
						aria-disabled={mcPicked !== null}
						class="flex items-center gap-2.5 rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition active:scale-[0.98] cursor-pointer {isRight
							? 'border-accent-lime bg-accent-lime/15 text-accent-lime-text'
							: isWrong
								? 'border-dashed border-accent-magenta bg-accent-magenta/10 text-accent-magenta-text'
								: 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-accent-orange'}"
					>
						{#if isRight}
							<span
								class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-lime text-xs font-black text-on-accent"
								aria-hidden="true"><Check size={14} strokeWidth={3} aria-hidden="true" /></span
							>
						{:else if isWrong}
							<span
								class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-magenta text-xs font-black text-on-accent"
								aria-hidden="true"><X size={14} strokeWidth={3} aria-hidden="true" /></span
							>
						{/if}
						<span class="flex-1 {isWrong ? 'line-through decoration-2' : ''}">{opt}</span>
						{#if isRight}
							<span class="sr-only">({t(lang, 'correctAnswer')})</span>
						{:else if isWrong}
							<span class="sr-only">({t(lang, 'yourChoice')})</span>
						{/if}
					</button>
				{/each}
			</div>

			{#if mcPicked !== null}
				<div class="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3">
					<span class="text-sm font-bold">
						{#if mcPicked === mcAnswer}
							<PartyPopper size={16} class="mr-1 inline-block align-[-3px] text-accent-lime-text" aria-hidden="true" />
						{:else}
							<Lightbulb size={16} class="mr-1 inline-block align-[-3px] text-accent-orange-text" aria-hidden="true" />
						{/if}
						{#if mcPicked === mcAnswer}
							{lang === 'zh-Hant' ? '答對了！' : 'Spot on!'}
							<span lang="nl">het broodje kaas</span>
							{lang === 'zh-Hant' ? '就是起司麵包' : '= cheese sandwich'}
						{:else}
							{lang === 'zh-Hant' ? '正確答案：起司麵包 (cheese sandwich)' : 'Correct answer: cheese sandwich'}
						{/if}
					</span>
					<button
						type="button"
						data-demo-next
						onclick={() => goStep(2)}
						class="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accent-orange px-4 py-1.5 text-sm font-bold text-on-accent cursor-pointer"
					>
						{lang === 'zh-Hant' ? '下一題' : 'Next'}
						<ArrowRight size={16} strokeWidth={2.5} aria-hidden="true" />
					</button>
				</div>
			{/if}
		</div>
	{:else}
		<div class="space-y-5">
			<div class="text-center">
				<h3
					tabindex="-1"
					data-demo-focus
					class="inline-block rounded-full bg-accent-lime/15 px-3 py-1 text-xs font-bold text-accent-lime-text outline-none"
				>
					{lang === 'zh-Hant' ? '3 · 排句子練習' : '3 · Build the Sentence'}
				</h3>
				<p class="mt-3 text-xl font-bold">
					{lang === 'zh-Hant' ? '我們有一個嚴重的問題。' : 'We have a serious problem.'}
				</p>
			</div>

			<div
				role="group"
				aria-label={t(lang, 'yourAnswer')}
				lang="nl"
				class="flex min-h-20 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3"
			>
				{#each placedIndices as tileIdx, pos}
					<button
						type="button"
						onclick={() => removePlaced(pos)}
						class="rounded-xl bg-accent-orange/15 px-3.5 py-2 font-bold text-accent-orange-text ring-1 ring-accent-orange transition active:scale-95 cursor-pointer"
					>
						{tilePool[tileIdx]}
					</button>
				{/each}
			</div>

			<div class="flex flex-wrap justify-center gap-2" lang="nl">
				{#each tilePool as word, idx}
					{@const used = placedIndices.includes(idx)}
					<button
						type="button"
						data-demo-pool={idx}
						disabled={used || tileGrade !== null}
						aria-hidden={used ? 'true' : undefined}
						onclick={() => tapPoolTile(idx)}
						class="rounded-xl border px-3.5 py-2 font-semibold transition cursor-pointer {used
							? 'border-transparent bg-[var(--border-subtle)] text-transparent'
							: 'border-[var(--border-strong)] bg-[var(--bg-card)] hover:border-accent-orange active:scale-95'}"
					>
						{word}
					</button>
				{/each}
			</div>

			{#if tileGrade !== null}
				<div
					class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3 {tileGrade === 'correct'
						? 'border-accent-lime bg-accent-lime/10'
						: tileGrade === 'almost'
							? 'border-accent-orange bg-accent-orange/10'
							: 'border-dashed border-accent-magenta bg-accent-magenta/10'}"
				>
					<span class="text-sm font-bold">
						<span class="mr-1 inline-flex items-center gap-0.5 align-[-3px]" aria-hidden="true">
							{#if tileGrade === 'correct'}
								<Check size={16} strokeWidth={3} class="text-accent-lime-text" aria-hidden="true" />
								<Flame size={16} class="text-accent-orange-text" aria-hidden="true" />
							{:else if tileGrade === 'almost'}
								<TriangleAlert size={16} class="text-accent-orange-text" aria-hidden="true" />
								<Sparkles size={16} class="text-accent-magenta-text" aria-hidden="true" />
							{:else}
								<X size={16} strokeWidth={3} class="text-accent-magenta-text" aria-hidden="true" />
								<Lightbulb size={16} class="text-accent-orange-text" aria-hidden="true" />
							{/if}
						</span>
						{#if tileGrade === 'correct'}
							<span lang="nl">Goed gedaan!</span>
						{:else if tileGrade === 'almost'}
							{lang === 'zh-Hant' ? '差一點！' : 'Almost!'}
						{:else}
							{lang === 'zh-Hant' ? '正確語序：' : 'Answer:'}
						{/if}
						<span lang="nl">We hebben een serieus probleem.</span>
					</span>
					<button
						type="button"
						data-demo-replay
						onclick={resetDemo}
						class="rounded-xl bg-accent-orange px-4 py-1.5 text-sm font-bold text-on-accent cursor-pointer"
					>
						{lang === 'zh-Hant' ? '再玩一次' : 'Replay demo'}
					</button>
				</div>
			{/if}
		</div>
	{/if}
</div>
