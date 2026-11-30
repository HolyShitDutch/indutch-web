<script lang="ts">
	import { settings } from '$lib/stores/settings.svelte';
	import { ArrowLeft } from 'lucide-svelte';

	let isZh = $derived(settings.appLang === 'zh-Hant');
</script>

<svelte:head>
	<title>{isZh ? '隱私權政策 · InDutch' : 'Privacy Policy · InDutch'}</title>
	<meta
		name="description"
		content="Privacy policy for InDutch (iOS, Android, and Web at indutch.app)."
	/>
</svelte:head>

<div class="rave-backdrop min-h-screen">
	<header
		class="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md"
	>
		<div class="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
			<a href="/" class="flex items-center gap-2.5">
				<img
					src="/indutch-turkey-mark.svg"
					alt=""
					class="h-8 w-8 rounded-xl bg-[var(--bg-subtle)] p-1"
				/>
				<span class="brand-wordmark text-lg font-black">InDutch</span>
			</a>
			<a
				href="/"
				class="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
			>
				<ArrowLeft size={16} strokeWidth={2.25} aria-hidden="true" />
				{isZh ? '返回首頁' : 'Home'}
			</a>
		</div>
	</header>

	<main id="main" tabindex="-1" class="mx-auto max-w-3xl px-4 py-10 outline-none sm:px-6 sm:py-14">
		<article class="card-surface space-y-6 rounded-3xl p-6 sm:p-10">
			{#if isZh}
				<header class="space-y-2 border-b border-[var(--border-subtle)] pb-6">
					<h1 class="text-3xl font-black tracking-tight">隱私權政策</h1>
					<p class="text-sm text-[var(--text-secondary)]">最後更新：2026 年 11 月 30 日 · InDutch（iOS、Android 與網頁版）</p>
				</header>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">我們收集哪些資料</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						InDutch 僅收集提供跨裝置學習同步所需的最低限度資料：
					</p>
					<ul class="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
						<li><strong>帳號與 Passkey：</strong>你的使用者名稱（在伺服器端以加密形式儲存）、WebAuthn Passkey 公鑰與你自行設定的 Passkey 名稱、以及最後使用時間。我們不收集電子郵件、電話號碼或密碼。</li>
						<li><strong>學習進度：</strong>FSRS 複習紀錄、每日 XP、學習時間、錯題、收藏單字與目前學習單元，用於在你的 iOS、Android 與網頁版之間同步進度。</li>
						<li><strong>訪客模式：</strong>在 iOS 與 Android 上不登入也能使用訪客模式。所有學習資料僅儲存在你的裝置本機，不會傳送至伺服器。</li>
					</ul>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">我們不做的事</h2>
					<ul class="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
						<li>沒有廣告、沒有第三方廣告追蹤 SDK、沒有行銷分析工具。</li>
						<li>不出售、不出租、也不向第三方分享你的個人資料。</li>
					</ul>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">語音與圖片檔案</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						單字語音與插圖透過 Amazon CloudFront CDN 提供，並可下載至本機離線使用。
					</p>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">資料刪除與聯絡方式</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						你可以隨時在網頁版設定中管理或移除 Passkey。若需刪除整個帳號及所有同步的學習紀錄，請來信至
						<a href="mailto:privacy@indutch.app" class="font-bold text-accent-orange-text underline">privacy@indutch.app</a>。
					</p>
				</section>
			{:else}
				<header class="space-y-2 border-b border-[var(--border-subtle)] pb-6">
					<h1 class="text-3xl font-black tracking-tight">Privacy Policy</h1>
					<p class="text-sm text-[var(--text-secondary)]">Last updated: November 30, 2026 · InDutch (iOS, Android, and Web)</p>
				</header>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">What we collect</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						InDutch collects only the minimum data needed to sync your learning progress across devices:
					</p>
					<ul class="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
						<li><strong>Account &amp; passkeys:</strong> your chosen username (encrypted at rest on our server), WebAuthn passkey public keys, optional passkey labels you set, and passkey last-used timestamps. We do not collect email addresses, phone numbers, or passwords.</li>
						<li><strong>Learning progress:</strong> FSRS review history, daily XP, study time, mistakes, favorites, and your active unit, used solely to keep your iOS, Android, and web apps in sync.</li>
						<li><strong>Guest mode:</strong> on iOS and Android you can study without signing in. All progress stays locally on your device and is never sent to our servers.</li>
					</ul>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">What we don&apos;t do</h2>
					<ul class="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
						<li>No ads, no third-party ad networks, and no behavioral analytics or tracking SDKs.</li>
						<li>We never sell, rent, or share your data with third parties.</li>
					</ul>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">Media delivery</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						Pronunciation audio and card illustrations are delivered over Amazon CloudFront and may be cached locally on your device for offline study.
					</p>
				</section>

				<section class="space-y-2">
					<h2 class="text-lg font-extrabold">Data deletion &amp; contact</h2>
					<p class="text-sm leading-relaxed text-[var(--text-secondary)]">
						You can manage or remove passkeys at any time from Settings on the web app. To request permanent deletion of your account and all synced study records, email
						<a href="mailto:privacy@indutch.app" class="font-bold text-accent-orange-text underline">privacy@indutch.app</a>.
					</p>
				</section>
			{/if}
		</article>
	</main>
</div>
