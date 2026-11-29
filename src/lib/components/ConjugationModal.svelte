<script lang="ts">
	import type { Conjugation } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { onDestroy } from 'svelte';

	let {
		open = $bindable(false),
		verb,
		conjugation
	}: {
		open: boolean;
		verb: string;
		conjugation: Conjugation;
	} = $props();

	let lang = $derived(settings.appLang);
	let dialogEl = $state<HTMLDialogElement | null>(null);
	let returnFocusEl: HTMLElement | null = null;
	const uid = $props.id();
	const titleId = `conj-title-${uid}`;

	const presentRows = $derived([
		{ pronoun: 'ik', form: conjugation.present.ik },
		{ pronoun: 'jij / je', form: conjugation.present.jij },
		{ pronoun: 'hij / zij / het', form: conjugation.present.hij },
		{ pronoun: 'wij / we', form: conjugation.present.wij },
		{ pronoun: 'jullie', form: conjugation.present.jullie },
		{ pronoun: 'zij / ze', form: conjugation.present.zij }
	]);

	const perfectAux = $derived(
		conjugation.auxiliary === 'hebben'
			? 'heeft'
			: conjugation.auxiliary === 'zijn'
				? 'is'
				: 'heeft / is'
	);

	// Native modal dialog: moves focus in, traps Tab, makes the page inert and closes on Escape.
	$effect(() => {
		const el = dialogEl;
		if (!el) return;
		if (open && !el.open) {
			returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			el.showModal();
			document.documentElement.style.overflow = 'hidden';
		} else if (!open && el.open) {
			el.close();
		}
	});

	function handleClose() {
		open = false;
		document.documentElement.style.overflow = '';
		const target = returnFocusEl;
		returnFocusEl = null;
		if (target?.isConnected) target.focus();
	}

	onDestroy(() => {
		if (typeof document !== 'undefined') document.documentElement.style.overflow = '';
	});

	function handleBackdropClick(e: MouseEvent) {
		// Clicks on the ::backdrop land on the <dialog> itself, outside the panel.
		if (e.target === e.currentTarget) open = false;
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={dialogEl}
	aria-labelledby={titleId}
	onclose={handleClose}
	onclick={handleBackdropClick}
	class="modal-dialog m-auto w-full max-w-md bg-transparent p-4 text-[var(--text-primary)]"
>
	{#if open}
		<div class="card-surface w-full rounded-3xl p-6 shadow-2xl">
			<div class="mb-5 flex items-center justify-between">
				<h2 id={titleId} lang="nl" class="text-xl font-bold">{verb}</h2>
				<button
					type="button"
					onclick={() => (open = false)}
					class="rounded-full bg-accent-orange px-4 py-1.5 text-sm font-semibold text-on-accent transition hover:brightness-110 cursor-pointer"
				>
					{t(lang, 'done')}
				</button>
			</div>

			<div class="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
				<section>
					<h3 class="mb-2 text-xs font-bold tracking-wider text-accent-orange-text uppercase">
						{t(lang, 'present')}
					</h3>
					<div class="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-subtle)]" lang="nl">
						{#each presentRows as row}
							<div class="flex items-center justify-between px-4 py-2.5 text-sm">
								<span class="min-w-28 text-[var(--text-secondary)]">{row.pronoun}</span>
								<span class="font-semibold">{row.form}</span>
							</div>
						{/each}
					</div>
				</section>

				<section>
					<h3 class="mb-2 text-xs font-bold tracking-wider text-accent-cyan-text uppercase">
						{t(lang, 'past')}
					</h3>
					<div class="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-subtle)]" lang="nl">
						<div class="flex items-center justify-between px-4 py-2.5 text-sm">
							<span class="min-w-28 text-[var(--text-secondary)]">ik</span>
							<span class="font-semibold">{conjugation.pastSingular}</span>
						</div>
						<div class="flex items-center justify-between px-4 py-2.5 text-sm">
							<span class="min-w-28 text-[var(--text-secondary)]">wij</span>
							<span class="font-semibold">{conjugation.pastPlural}</span>
						</div>
					</div>
				</section>

				<section>
					<h3 class="mb-2 text-xs font-bold tracking-wider text-accent-magenta-text uppercase">
						{t(lang, 'perfect')}
					</h3>
					<div class="rounded-2xl bg-[var(--bg-subtle)] px-4 py-2.5 text-sm" lang="nl">
						<div class="flex items-center justify-between">
							<span class="min-w-28 text-[var(--text-secondary)]">hij / zij / het</span>
							<span class="font-semibold">{perfectAux} {conjugation.participle}</span>
						</div>
					</div>
				</section>
			</div>
		</div>
	{/if}
</dialog>
