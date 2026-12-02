<script lang="ts">
	import { goto } from '$app/navigation';
	import { api } from '$lib/api/client';
	import { loginPasskeyToCookie, webauthnSupported, type PasskeyStep } from '$lib/api/webauthn';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { onMount } from 'svelte';
	import { ArrowLeft } from 'lucide-svelte';

	let lang = $derived(settings.appLang);
	let working = $state(false);
	let step = $state<PasskeyStep | null>(null);
	let error = $state<string | null>(null);
	let devUsername = $state('dev');

	const isDev = import.meta.env.DEV;

	// Known after mount (prerendered pages can't ask the browser). Some browsers, Epiphany
	// (WebKitGTK) among them, have no WebAuthn: say so up front instead of offering a
	// button that can only fail.
	let supported = $state(true);
	onMount(() => {
		supported = webauthnSupported();
	});

	let stepMessage = $derived(
		working && step === 'prompt'
			? t(lang, 'passkeyWaiting')
			: working && step === 'verify'
				? t(lang, 'passkeyVerifying')
				: ''
	);

	async function handlePasskeySignIn() {
		error = null;
		if (!webauthnSupported()) {
			error = t(lang, 'passkeyUnsupported');
			return;
		}
		working = true;
		try {
			await loginPasskeyToCookie((s) => (step = s));
			await goto('/app');
		} catch (err) {
			error = err instanceof Error ? err.message : t(lang, 'signInFailed');
		} finally {
			working = false;
			step = null;
		}
	}

	async function handleDevSignIn(e: Event) {
		e.preventDefault();
		error = null;
		const name = devUsername.trim();
		if (!name) return;
		working = true;
		try {
			await api.devSessionCookie(name);
			await goto('/app');
		} catch (err) {
			error = err instanceof Error ? err.message : t(lang, 'devSignInFailed');
		} finally {
			working = false;
		}
	}
</script>

<svelte:head>
	<title>{t(lang, 'signIn')} · InDutch</title>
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
			<h1 class="text-2xl font-black">{t(lang, 'signIn')}</h1>
			<p class="mt-2 text-sm text-[var(--text-secondary)]">
				{lang === 'zh-Hant'
					? '免記密碼，使用裝置的通行密鑰即可安全登入並同步進度。'
					: 'No passwords to remember — use your passkey to sign in and sync across devices.'}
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

		<div class="mt-6 space-y-3">
			<button
				type="button"
				disabled={working || !supported}
				onclick={handlePasskeySignIn}
				aria-busy={working}
				class="w-full rounded-2xl px-5 py-3.5 text-base font-extrabold transition {supported
					? 'glow-orange cursor-pointer bg-gradient-to-r from-accent-orange to-accent-magenta text-on-accent hover:brightness-110 disabled:opacity-70'
					: 'cursor-not-allowed border border-dashed border-[var(--border-strong)] text-[var(--text-muted)]'}"
			>
				{#if stepMessage}
					{stepMessage}
				{:else}
					{t(lang, 'passkeySignIn')}
				{/if}
			</button>

			<a
				href="/sign-up"
				class="block w-full rounded-2xl bg-[var(--bg-subtle)] px-5 py-3 text-center text-sm font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-card-hover)]"
			>
				{t(lang, 'signUp')}
			</a>
		</div>

		{#if isDev}
			<div class="mt-7 border-t border-[var(--border-subtle)] pt-5">
				<p class="mb-2 text-xs font-bold tracking-wider text-accent-cyan-text uppercase">
					<label for="dev-username">
					{t(lang, 'devQuickSignIn')}</label>
				</p>
				<form onsubmit={handleDevSignIn} class="flex gap-2">
					<input
						id="dev-username"
						type="text"
						bind:value={devUsername}
						autocomplete="username"
						autocapitalize="off"
						spellcheck="false"
						placeholder="username"
						class="min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-sm focus:border-accent-cyan"
					/>
					<button
						type="submit"
						disabled={working}
						class="rounded-xl bg-accent-cyan px-4 py-2 text-sm font-extrabold text-on-accent transition hover:brightness-110 disabled:opacity-70 cursor-pointer"
					>
						Dev Login
					</button>
				</form>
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
