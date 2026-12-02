<script lang="ts">
	import LandingDemo from '$lib/components/LandingDemo.svelte';
	import type { Language } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { onMount } from 'svelte';
	import {
		ArrowRight,
		Brain,
		ClipboardList,
		Headphones,
		KeyRound,
		Languages,
		Library,
		WifiOff
	} from 'lucide-svelte';

	// Prerendered in English; in the browser, the saved choice or else the browser's language.
	let lang = $state<Language>('en');
	onMount(() => {
		lang = settings.appLang;
	});

	let otherLang = $derived<Language>(lang === 'en' ? 'zh-Hant' : 'en');

	function switchLang() {
		lang = otherLang;
		settings.uiLanguage = lang;
	}

	// This page has its own language toggle; keep <html lang> in sync (WCAG 3.1.1).
	$effect(() => {
		settings.applyDocumentLang(lang);
	});
</script>

<svelte:head>
	<title>InDutch — {t(lang, 'heroTitle')}</title>
	<meta name="description" content={t(lang, 'tagline')} />
</svelte:head>

<a
	href="#main"
	class="sr-only z-50 rounded-xl bg-[var(--bg-card)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] shadow-xl focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
>
	{t(lang, 'skipToContent')}
</a>

<div class="rave-backdrop min-h-screen">
	<!-- Top Navbar -->
	<header class="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:px-5 sm:py-5">
		<a href="/" class="flex min-w-0 items-center gap-2.5 sm:gap-3">
			<img
				src="/indutch-turkey-mark.svg"
				alt=""
				class="h-9 w-9 shrink-0 rounded-xl bg-[var(--bg-subtle)] p-1 sm:h-11 sm:w-11 sm:rounded-2xl"
			/>
			<span class="brand-wordmark text-xl font-black tracking-tight sm:text-2xl">InDutch</span>
		</a>

		<div class="flex shrink-0 items-center gap-1 sm:gap-3">
			<!-- One quiet switch to the other language; the page already follows the browser's. -->
			<button
				type="button"
				onclick={switchLang}
				lang={otherLang}
				aria-label={otherLang === 'en' ? 'Switch to English' : '切換為中文'}
				class="inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] cursor-pointer"
			>
				<Languages size={16} strokeWidth={2.25} aria-hidden="true" />
				{otherLang === 'en' ? 'EN' : '中文'}
			</button>

			<a
				href="/sign-in"
				class="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold transition hover:text-accent-orange-text sm:border sm:border-[var(--border-strong)] sm:px-4 sm:hover:border-accent-orange"
			>
				{t(lang, 'signIn')}
			</a>
			<!-- On phones the hero's own button, right below, does this. -->
			<a
				href="/sign-up"
				class="hidden min-h-10 items-center rounded-full bg-accent-orange px-4 text-sm font-bold text-on-accent shadow-lg transition hover:brightness-110 sm:inline-flex"
			>
				{t(lang, 'startLearning')}
			</a>
		</div>
	</header>

	<!-- Full-bleed 2016-style Hero -->
	<main id="main" tabindex="-1" class="outline-none">
		<section class="relative overflow-hidden border-y border-white/10 bg-[#13092B] text-white">
			<!-- Full-bleed rave hero photograph -->
			<img
				src="/hero/rave-hero.jpg"
				alt=""
				aria-hidden="true"
				class="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-60"
			/>
			<!-- Rich dark gradient scrim for crisp contrast -->
			<div
				class="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#13092B]/75 via-[#13092B]/65 to-[#13092B]/92"
				aria-hidden="true"
			></div>

			<div class="relative mx-auto max-w-4xl px-5 py-20 text-center sm:py-28">
				<h1 class="text-4xl leading-tight font-black tracking-tight text-white drop-shadow-sm sm:text-6xl">
					{t(lang, 'heroTitle')}
				</h1>

				<p class="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[#E2DCF2]">
					{t(lang, 'heroSubtitle')}
				</p>

				<div class="mt-8 flex flex-wrap items-center justify-center gap-4">
					<a
						href="/sign-up"
						class="glow-orange inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] px-7 py-4 text-base font-extrabold text-[#13092B] transition hover:scale-[1.02] active:scale-[0.98]"
					>
						{t(lang, 'startLearning')}
						<ArrowRight size={20} strokeWidth={2.75} class="ml-2" aria-hidden="true" />
					</a>
					<a
						href="/sign-in"
						class="inline-flex items-center justify-center rounded-2xl border border-white/30 bg-[#13092B]/70 px-6 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:border-[#00E5FF]"
					>
						{t(lang, 'signIn')}
					</a>
				</div>

				<ul class="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-[#D6CEEC]">
					<li>{t(lang, 'statCards')}</li>
					<li aria-hidden="true" class="hidden text-white/30 sm:inline">·</li>
					<li>{t(lang, 'statVerbs')}</li>
					<li aria-hidden="true" class="hidden text-white/30 sm:inline">·</li>
					<li>{t(lang, 'statFree')}</li>
				</ul>

				<!-- App Store & Google Play badges -->
				<div class="mt-10 flex flex-col items-center">
					<p class="mb-2.5 text-xs font-bold tracking-wider text-[#C7BCE6] uppercase">
						{t(lang, 'getMobileApp')}
					</p>
					<div class="flex flex-wrap justify-center gap-3">
						<div
							class="inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-[#13092B]/75 px-4 py-2.5 text-left backdrop-blur-sm"
						>
							<!-- Apple mark (Simple Icons, CC0) -->
							<svg
								viewBox="0 0 24 24"
								class="h-7 w-7 shrink-0 text-white"
								fill="currentColor"
								aria-hidden="true"
								focusable="false"
							>
								<path
									d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
								/>
							</svg>
							<div class="leading-tight">
								<div class="text-[11px] text-[#C7BCE6]">{t(lang, 'comingSoon')}</div>
								<div class="text-sm font-bold text-white">{t(lang, 'appStore')}</div>
							</div>
						</div>
						<div
							class="inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-[#13092B]/75 px-4 py-2.5 text-left backdrop-blur-sm"
						>
							<!-- Google Play mark (Simple Icons, CC0) -->
							<svg
								viewBox="0 0 24 24"
								class="h-6 w-6 shrink-0 text-white"
								fill="currentColor"
								aria-hidden="true"
								focusable="false"
							>
								<path
									d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z"
								/>
							</svg>
							<div class="leading-tight">
								<div class="text-[11px] text-[#C7BCE6]">{t(lang, 'comingSoon')}</div>
								<div class="text-sm font-bold text-white">{t(lang, 'googlePlay')}</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>

		<div class="mx-auto max-w-6xl px-5 pb-20">

		<!-- Interactive 3-Card Demo -->
		<section class="mt-20">
			<div class="mx-auto max-w-2xl text-center">
				<h2 class="text-3xl font-black tracking-tight sm:text-4xl">
					{t(lang, 'tryDemoTitle')}
				</h2>
				<p class="mt-2 text-[var(--text-secondary)]">
					{t(lang, 'tryDemoSubtitle')}
				</p>
			</div>
			<div class="mx-auto mt-8 max-w-xl">
				<LandingDemo {lang} />
			</div>
		</section>

		<!-- Feature Cards -->
		<section class="mt-24">
			<h2 class="text-center text-3xl font-black tracking-tight sm:text-4xl">
				{t(lang, 'featuresTitle')}
			</h2>

			<div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-orange/15 text-accent-orange-text"
						aria-hidden="true"
					>
						<Brain size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureFsrsTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureFsrsBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-cyan/15 text-accent-cyan-text"
						aria-hidden="true"
					>
						<Headphones size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureVoicesTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureVoicesBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-magenta/15 text-accent-magenta-text"
						aria-hidden="true"
					>
						<ClipboardList size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureVerbsTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureVerbsBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-lime/15 text-accent-lime-text"
						aria-hidden="true"
					>
						<Library size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureCefrTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureCefrBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-cyan/15 text-accent-cyan-text"
						aria-hidden="true"
					>
						<WifiOff size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureOfflineTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureOfflineBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-orange/15 text-accent-orange-text"
						aria-hidden="true"
					>
						<KeyRound size={24} strokeWidth={2.25} aria-hidden="true" />
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureSyncTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureSyncBody')}
					</p>
				</div>
			</div>
		</section>

		<!-- FAQ -->
		<section class="mx-auto mt-24 max-w-3xl">
			<h2 class="text-center text-3xl font-black tracking-tight sm:text-4xl">
				{t(lang, 'faqTitle')}
			</h2>

			<dl class="mt-10 space-y-4">
				<div class="card-surface rounded-3xl p-6">
					<dt class="text-lg font-extrabold">{t(lang, 'faqNameQ')}</dt>
					<dd class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'faqNameA')}
					</dd>
				</div>
				<div class="card-surface rounded-3xl p-6">
					<dt class="text-lg font-extrabold">{t(lang, 'faqTurkeyQ')}</dt>
					<dd class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'faqTurkeyA')}
					</dd>
				</div>
				<div class="card-surface rounded-3xl p-6">
					<dt class="text-lg font-extrabold">{t(lang, 'faqDiffQ')}</dt>
					<dd class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'faqDiffA')}
					</dd>
				</div>
				<div class="card-surface rounded-3xl p-6">
					<dt class="text-lg font-extrabold">{t(lang, 'faqAccountQ')}</dt>
					<dd class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'faqAccountA')}
					</dd>
				</div>
				<div class="card-surface rounded-3xl p-6">
					<dt class="text-lg font-extrabold">{t(lang, 'faqFreeQ')}</dt>
					<dd class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'faqFreeA')}
					</dd>
				</div>
			</dl>
		</section>

		<!-- Bottom CTA -->
		<section class="mx-auto mt-24 max-w-3xl">
			<div class="card-surface flex flex-col items-center rounded-3xl p-8 text-center sm:p-12">
				<img
					src="/indutch-turkey-mark.svg"
					alt=""
					class="mb-4 h-16 w-16 rounded-2xl bg-[var(--bg-subtle)] p-1.5"
				/>
				<h2 class="text-2xl font-black tracking-tight sm:text-3xl">
					{t(lang, 'ctaTitle')}
				</h2>
				<p class="mt-2 max-w-md text-sm text-[var(--text-secondary)] sm:text-base">
					{t(lang, 'ctaBody')}
				</p>
				<div class="mt-6 flex flex-wrap items-center justify-center gap-3">
					<a
						href="/sign-up"
						class="glow-orange inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-accent-orange to-accent-magenta px-7 py-3.5 text-base font-extrabold text-on-accent transition hover:brightness-110"
					>
						{t(lang, 'startLearning')}
						<ArrowRight size={18} strokeWidth={2.75} class="ml-2" aria-hidden="true" />
					</a>
					<a
						href="/sign-in"
						class="inline-flex items-center justify-center rounded-2xl border border-[var(--border-strong)] px-6 py-3.5 text-base font-bold transition hover:border-accent-orange"
					>
						{t(lang, 'signIn')}
					</a>
				</div>
			</div>
		</section>
		</div>
	</main>

	<footer class="border-t border-[var(--border-subtle)] py-8 text-center text-sm text-[var(--text-muted)]">
		<p class="flex items-center justify-center gap-3">
			<span>© {new Date().getFullYear()} InDutch · indutch.app</span>
			<span aria-hidden="true">·</span>
			<a href="/privacy" class="underline hover:text-[var(--text-primary)]">
				{lang === 'zh-Hant' ? '隱私權政策' : 'Privacy'}
			</a>
		</p>
	</footer>
</div>
