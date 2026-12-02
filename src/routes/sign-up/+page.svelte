<script lang="ts">
	import { goto } from '$app/navigation';
	import { api } from '$lib/api/client';
	import { registerPasskeyToCookie, webauthnSupported, type PasskeyStep } from '$lib/api/webauthn';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { onMount } from 'svelte';
	import { ArrowLeft } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let username = $state('');
	let working = $state(false);
	let step = $state<PasskeyStep | null>(null);
	let error = $state<string | null>(null);
	let usernameEl = $state<HTMLInputElement | null>(null);

	const isDev = import.meta.env.DEV;

	// Known after mount (prerendered pages can't ask the browser). Some browsers, Epiphany
	// (WebKitGTK) among them, have no WebAuthn: say so up front instead of offering a
	// button that can only fail.
	let supported = $state(true);
	onMount(() => {
		supported = webauthnSupported();
	});
	const USERNAME_RE = /^[a-zA-Z0-9_-]{2,31}$/;
	let usernameInvalid = $state(false);

	let stepMessage = $derived(
		working && step === 'prompt'
			? lang === 'zh-Hant'
				? '建立通行密鑰中…'
				: 'Create passkey on device…'
			: working && step === 'verify'
				? lang === 'zh-Hant'
					? '完成設定中…'
					: 'Finishing setup…'
				: ''
	);

	async function handleSignUp(e: Event) {
		e.preventDefault();
		error = null;
		usernameInvalid = false;
		const trimmed = username.trim();
		if (trimmed.length > 0 && !USERNAME_RE.test(trimmed)) {
			error = t(lang, 'invalidUsername');
			usernameInvalid = true;
			usernameEl?.focus();
			return;
		}
		if (!webauthnSupported()) {
			error = t(lang, 'passkeyUnsupported');
			return;
		}
		working = true;
		try {
			const res = await api.signup(trimmed);
			await registerPasskeyToCookie(res.username, (s) => (step = s));
			await goto('/app');
		} catch (err) {
			error = err instanceof Error ? err.message : t(lang, 'signUpFailed');
		} finally {
			working = false;
			step = null;
		}
	}

	async function handleDevSignUp() {
		error = null;
		const trimmed = username.trim() || 'dev';
		working = true;
		try {
			await api.devSessionCookie(trimmed);
			await goto('/app');
		} catch (err) {
			error = err instanceof Error ? err.message : t(lang, 'devSignInFailed');
		} finally {
			working = false;
		}
	}
</script>

<svelte:head>
	<title>{t(lang, 'signUp')} · InDutch</title>
</svelte:head>

<main id="main" class="rave-backdrop flex min-h-screen flex-col items-center justify-center px-5 py-12">
	<a href="/" class="mb-8 flex items-center gap-3">
		<img
			src="/indutch-turkey-mark.svg"
			alt=""
			class="h-12 w-12 rounded-2xl bg-[var(--bg-subtle)] p-1.5"
		/>
		<span
			class="brand-wordmark text-3xl font-black"
		>
			InDutch
		</span>
	</a>

	<div class="card-surface w-full max-w-md rounded-3xl p-7 sm:p-8">
		<div class="text-center">
			<h1 class="text-2xl font-black">{t(lang, 'signUp')}</h1>
			<p class="mt-2 text-sm text-[var(--text-secondary)]">
				{lang === 'zh-Hant'
					? '直接用裝置通行密鑰註冊，無需密碼；使用者名稱可留空。'
					: 'Create an account with a passkey — no password needed, and username is optional.'}
			</p>
		</div>

		{#if !supported}
			<p class="mt-5 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-sm text-[var(--text-secondary)]">
				{t(lang, 'passkeyUnsupportedHelp')}
			</p>
		{/if}

		<!-- Persistent live regions: errors are alerts, passkey progress is a status -->
		<div role="alert" class="empty:hidden mt-5">{#if error}<p
				id="form-error"
				class="rounded-2xl border border-accent-magenta bg-accent-magenta/10 px-4 py-3 text-sm font-medium text-accent-magenta-text"
			>
				{error}
			</p>{/if}</div>
		<p class="sr-only" role="status" aria-live="polite">{stepMessage}</p>

		<form onsubmit={handleSignUp} class="mt-6 space-y-4">
			<div>
				<label for="username" class="mb-1.5 block text-sm font-bold">
					{t(lang, 'username')}
					<span class="font-normal text-[var(--text-secondary)]">
						({lang === 'zh-Hant' ? '選填' : 'optional'})
					</span>
				</label>
				<input
					bind:this={usernameEl}
					id="username"
					type="text"
					bind:value={username}
					aria-invalid={usernameInvalid}
					aria-describedby={usernameInvalid ? 'username-hint form-error' : 'username-hint'}
					autocomplete="username"
					autocapitalize="off"
					spellcheck="false"
					placeholder={lang === 'zh-Hant' ? '留空將自動產生' : 'Leave blank for a random handle'}
					class="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-base transition focus:border-accent-orange"
				/>
				<p id="username-hint" class="mt-1.5 text-xs text-[var(--text-muted)]">{t(lang, 'usernameHint')}</p>
			</div>

			<button
				type="submit"
				disabled={working || !supported}
				aria-busy={working}
				class="w-full rounded-2xl px-5 py-3.5 text-base font-extrabold transition {supported
					? 'glow-orange cursor-pointer bg-gradient-to-r from-accent-orange to-accent-magenta text-on-accent hover:brightness-110 disabled:opacity-70'
					: 'cursor-not-allowed border border-dashed border-[var(--border-strong)] text-[var(--text-muted)]'}"
			>
				{#if stepMessage}
					{stepMessage}
				{:else}
					{t(lang, 'continueBtn')}
				{/if}
			</button>
		</form>

		<div class="mt-4">
			<a
				href="/sign-in"
				class="block w-full rounded-2xl bg-[var(--bg-subtle)] px-5 py-3 text-center text-sm font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-card-hover)]"
			>
				{t(lang, 'alreadyHaveAccount')}
			</a>
		</div>

		{#if isDev}
			<div class="mt-6 border-t border-[var(--border-subtle)] pt-4 text-center">
				<button
					type="button"
					disabled={working}
					onclick={handleDevSignUp}
					class="rounded-xl bg-accent-cyan px-4 py-2 text-xs font-extrabold text-on-accent transition hover:brightness-110 disabled:opacity-70 cursor-pointer"
				>
					{t(lang, 'devQuickSignIn')}
				</button>
			</div>
		{/if}
	</div>

	<a
		href="/"
		class="mt-6 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
	>
		<ArrowLeft size={16} strokeWidth={2.25} aria-hidden="true" />
		{t(lang, 'backToHomePage')}
	</a>
</main>
