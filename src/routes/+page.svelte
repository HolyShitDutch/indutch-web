<script lang="ts">
	import LandingDemo from '$lib/components/LandingDemo.svelte';
	import type { Language } from '$lib/domain/types';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';

	let lang = $state<Language>('en');

	function setLang(next: Language) {
		lang = next;
		settings.uiLanguage = next;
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
	<header class="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
		<a href="/" class="flex items-center gap-3">
			<img
				src="/indutch-turkey.svg"
				alt=""
				class="h-11 w-11 rounded-2xl shadow-lg ring-2 ring-accent-orange/50"
			/>
			<span
				class="brand-wordmark text-2xl font-black tracking-tight"
			>
				InDutch
			</span>
		</a>

		<div class="flex items-center gap-3">
			<!-- Language Toggle -->
			<div
				class="flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] p-1 text-xs font-bold"
				role="group"
				aria-label="Language / 語言"
			>
				<button
					type="button"
					onclick={() => setLang('en')}
					aria-pressed={lang === 'en'}
					aria-label="English"
					lang="en"
					class="rounded-full px-3 py-1 transition cursor-pointer {lang === 'en'
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
				>
					EN
				</button>
				<button
					type="button"
					onclick={() => setLang('zh-Hant')}
					aria-pressed={lang === 'zh-Hant'}
					lang="zh-Hant"
					class="rounded-full px-3 py-1 transition cursor-pointer {lang === 'zh-Hant'
						? 'bg-accent-orange text-on-accent'
						: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
				>
					繁體中文
				</button>
			</div>

			<a
				href="/sign-in"
				class="hidden rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm font-semibold transition hover:border-accent-orange sm:inline-block"
			>
				{t(lang, 'signIn')}
			</a>
			<a
				href="/sign-up"
				class="rounded-full bg-accent-orange px-4 py-2 text-sm font-bold text-on-accent shadow-lg transition hover:brightness-110"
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
						{t(lang, 'startLearning')} <span aria-hidden="true">→</span>
					</a>
					<a
						href="/sign-in"
						class="inline-flex items-center justify-center rounded-2xl border border-white/30 bg-[#13092B]/70 px-6 py-4 text-base font-bold text-white backdrop-blur-sm transition hover:border-[#00E5FF]"
					>
						{t(lang, 'signIn')}
					</a>
				</div>

				<!-- App Store & Google Play badges -->
				<div class="mt-10 flex flex-col items-center">
					<p class="mb-2.5 text-xs font-bold tracking-wider text-[#C7BCE6] uppercase">
						{t(lang, 'getMobileApp')}
					</p>
					<div class="flex flex-wrap justify-center gap-3">
						<div
							class="inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-[#13092B]/75 px-4 py-2.5 text-left backdrop-blur-sm"
						>
							<span class="text-2xl" aria-hidden="true">🍎</span>
							<div class="leading-tight">
								<div class="text-[11px] text-[#C7BCE6]">{t(lang, 'comingSoon')}</div>
								<div class="text-sm font-bold text-white">{t(lang, 'appStore')}</div>
							</div>
						</div>
						<div
							class="inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-[#13092B]/75 px-4 py-2.5 text-left backdrop-blur-sm"
						>
							<span class="text-2xl" aria-hidden="true">🤖</span>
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

			<div class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-orange/15 text-2xl"
						aria-hidden="true"
					>
						🧠
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureFsrsTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureFsrsBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-cyan/15 text-2xl"
						aria-hidden="true"
					>
						🎧
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureVoicesTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureVoicesBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-magenta/15 text-2xl"
						aria-hidden="true"
					>
						📚
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureCefrTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureCefrBody')}
					</p>
				</div>

				<div class="card-surface rounded-3xl p-6">
					<div
						class="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-lime/15 text-2xl"
						aria-hidden="true"
					>
						🔑
					</div>
					<h3 class="text-lg font-extrabold">{t(lang, 'featureSyncTitle')}</h3>
					<p class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
						{t(lang, 'featureSyncBody')}
					</p>
				</div>
			</div>
		</section>
		</div>
	</main>

	<footer class="border-t border-[var(--border-subtle)] py-8 text-center text-sm text-[var(--text-muted)]">
		<p>© {new Date().getFullYear()} InDutch · indutch.app</p>
	</footer>
</div>
