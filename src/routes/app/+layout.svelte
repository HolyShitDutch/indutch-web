<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { t, type StringKey } from '$lib/i18n/strings';
	import { app } from '$lib/stores/app.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { onMount } from 'svelte';
	import { ChartColumn, House, Library, Settings, WifiOff } from 'lucide-svelte';
	import type { LucideIcon } from '$lib/icons/categoryIcon';

	let { children } = $props();
	let lang = $derived(settings.appLang);

	let isImmersive = $derived(
		page.url.pathname.startsWith('/app/lesson') ||
			page.url.pathname.startsWith('/app/flashcards') ||
			page.url.pathname.startsWith('/app/verbs/practice')
	);

	// `iconOnly`: shown as just the icon in the top bar (wide screens); the bottom tab bar
	// on phones shows every item with its icon and label.
	const navItems: { href: string; labelKey: StringKey; icon: LucideIcon; iconOnly?: boolean; exact?: boolean }[] = [
		{ href: '/app', labelKey: 'navHome', icon: House, exact: true },
		{ href: '/app/decks', labelKey: 'navDecks', icon: Library },
		{ href: '/app/stats', labelKey: 'navStats', icon: ChartColumn },
		{ href: '/app/settings', labelKey: 'navSettings', icon: Settings, iconOnly: true }
	];

	function isActive(href: string, exact = false): boolean {
		return exact ? page.url.pathname === href : page.url.pathname.startsWith(href);
	}

	onMount(async () => {
		const ok = await app.bootstrap();
		if (!ok) {
			await goto('/sign-in');
		}
	});
</script>

<a
	href="#main"
	class="sr-only z-50 rounded-xl bg-[var(--bg-card)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] shadow-xl focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
>
	{t(lang, 'skipToContent')}
</a>

<div class="rave-backdrop min-h-screen">
	{#if app.loading && !app.initialized}
		<main
			id="main"
			tabindex="-1"
			class="flex min-h-screen flex-col items-center justify-center gap-5 px-5 text-center"
			aria-busy="true"
		>
			<img
				src="/indutch-turkey-mark.svg"
				alt=""
				class="h-20 w-20 motion-safe:animate-bounce rounded-3xl bg-[var(--bg-subtle)] p-2"
			/>
			<div class="space-y-1" role="status">
				<p class="text-xl font-black">{t(lang, 'loadingCatalog')}</p>
				<p class="text-sm text-[var(--text-secondary)]">InDutch · FSRS-6</p>
			</div>
		</main>
	{:else if app.error && !app.catalog}
		<main
			id="main"
			tabindex="-1"
			class="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center"
		>
			<div
				class="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-magenta/15 text-accent-magenta-text"
				aria-hidden="true"
			>
				<WifiOff size={32} strokeWidth={2.25} aria-hidden="true" />
			</div>
			<div role="alert" class="space-y-4">
				<h1 class="text-xl font-bold">{t(lang, 'couldNotLoadDecks')}</h1>
				<p class="max-w-sm text-sm text-[var(--text-secondary)]">{app.error}</p>
			</div>
			<button
				type="button"
				onclick={() => app.bootstrap(true)}
				class="rounded-2xl bg-accent-orange px-6 py-3 text-sm font-bold text-on-accent cursor-pointer"
			>
				{t(lang, 'tryAgain')}
			</button>
		</main>
	{:else if app.initialized}
		{#if !isImmersive}
			<header
				class="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md"
			>
				<div class="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
					<a href="/app" class="flex items-center gap-2.5">
						<img
							src="/indutch-turkey-mark.svg"
							alt=""
							class="h-9 w-9 rounded-xl bg-[var(--bg-subtle)] p-1"
						/>
						<span class="brand-wordmark text-xl font-black">InDutch</span>
					</a>

					<nav aria-label={t(lang, 'mainNav')} class="hidden items-center gap-2 sm:flex">
						{#each navItems as item}
							{@const active = isActive(item.href, item.exact)}
							{@const NavIcon = item.icon}
							<a
								href={item.href}
								aria-current={active ? 'page' : undefined}
								aria-label={item.iconOnly ? t(lang, item.labelKey) : undefined}
								title={item.iconOnly ? t(lang, item.labelKey) : undefined}
								class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl px-3 py-1.5 text-sm font-bold transition {active
									? 'bg-accent-orange/15 text-accent-orange-text underline decoration-2 underline-offset-4'
									: 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'}"
							>
								{#if item.iconOnly}
									<NavIcon size={20} strokeWidth={2.25} aria-hidden="true" />
								{:else}
									{t(lang, item.labelKey)}
								{/if}
							</a>
						{/each}
					</nav>
				</div>
			</header>
		{/if}

		{@render children()}

		{#if !isImmersive}
			<!-- Phones: the same links as a bottom tab bar, where the thumb is. The spacer keeps
			     the end of the page clear of it. -->
			<div class="h-[calc(4.5rem+env(safe-area-inset-bottom))] sm:hidden" aria-hidden="true"></div>
			<nav
				aria-label={t(lang, 'mainNav')}
				class="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/90 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur-md sm:hidden"
			>
				<ul class="grid grid-cols-4">
					{#each navItems as item}
						{@const active = isActive(item.href, item.exact)}
						{@const NavIcon = item.icon}
						<li>
							<a
								href={item.href}
								aria-current={active ? 'page' : undefined}
								class="flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-bold transition {active
									? 'text-accent-orange-text'
									: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
							>
								<NavIcon size={22} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
								<span class="max-w-full truncate">{t(lang, item.labelKey)}</span>
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
	{/if}
</div>
