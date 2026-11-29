<script lang="ts">
	import { onMount } from 'svelte';
	import { api, ApiError, type PasskeyInfo } from '$lib/api/client';
	import { addPasskey, webauthnSupported, type PasskeyStep } from '$lib/api/webauthn';
	import { t } from '$lib/i18n/strings';
	import { settings } from '$lib/stores/settings.svelte';
	import { Check, Cloud, KeyRound, Pencil, Plus, Smartphone, Trash2, Usb, X } from 'lucide-svelte';

	let lang = $derived(settings.appLang);

	let passkeys = $state<PasskeyInfo[]>([]);
	let loading = $state(true);
	let loadError = $state('');

	let newLabel = $state('');
	let adding = $state(false);
	let addStep = $state<PasskeyStep | null>(null);

	let editingId = $state<string | null>(null);
	let editValue = $state('');
	let savingId = $state<string | null>(null);

	let confirmDeleteId = $state<string | null>(null);
	let deletingId = $state<string | null>(null);

	let statusMessage = $state('');
	let errorMessage = $state('');

	let canUseWebAuthn = $derived(webauthnSupported());

	function displayName(pk: PasskeyInfo): string {
		return pk.name.trim() || t(lang, 'passkeyDefaultName');
	}

	function formatDate(iso: string): string {
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) return iso;
		return new Intl.DateTimeFormat(lang === 'zh-Hant' ? 'zh-TW' : 'en', {
			dateStyle: 'medium'
		}).format(date);
	}

	function transportIcon(transports: string[]) {
		if (transports.includes('usb')) return Usb;
		if (transports.includes('hybrid')) return Smartphone;
		return KeyRound;
	}

	async function load() {
		loading = true;
		loadError = '';
		try {
			passkeys = await api.listPasskeys();
		} catch {
			loadError = t(lang, 'passkeysLoadError');
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void load();
	});

	async function handleAdd(e: SubmitEvent) {
		e.preventDefault();
		if (adding || !canUseWebAuthn) return;
		adding = true;
		addStep = 'prompt';
		errorMessage = '';
		statusMessage = '';
		try {
			const created = await addPasskey(newLabel, (step) => {
				addStep = step;
			});
			passkeys = [...passkeys, created];
			newLabel = '';
			statusMessage = t(lang, 'passkeyAdded');
		} catch (err) {
			if (err instanceof DOMException && err.name === 'NotAllowedError') {
				// User cancelled the browser passkey prompt; keep UI quiet.
			} else if (err instanceof DOMException && err.name === 'InvalidStateError') {
				errorMessage = t(lang, 'passkeyAlreadyRegistered');
			} else {
				errorMessage = t(lang, 'passkeyAddFailed');
			}
		} finally {
			adding = false;
			addStep = null;
		}
	}

	function startEdit(pk: PasskeyInfo) {
		confirmDeleteId = null;
		editingId = pk.id;
		editValue = pk.name;
		errorMessage = '';
		statusMessage = '';
	}

	function cancelEdit() {
		editingId = null;
		editValue = '';
	}

	async function saveEdit(id: string) {
		if (savingId) return;
		savingId = id;
		errorMessage = '';
		statusMessage = '';
		try {
			const updated = await api.renamePasskey(id, editValue);
			passkeys = passkeys.map((pk) => (pk.id === id ? updated : pk));
			editingId = null;
			editValue = '';
			statusMessage = t(lang, 'passkeyRenamed');
		} catch {
			errorMessage = t(lang, 'passkeyRenameFailed');
		} finally {
			savingId = null;
		}
	}

	function requestDelete(id: string) {
		editingId = null;
		confirmDeleteId = id;
		errorMessage = '';
		statusMessage = '';
	}

	async function confirmDelete(id: string) {
		if (deletingId) return;
		deletingId = id;
		errorMessage = '';
		statusMessage = '';
		try {
			await api.deletePasskey(id);
			passkeys = passkeys.filter((pk) => pk.id !== id);
			confirmDeleteId = null;
			statusMessage = t(lang, 'passkeyRemoved');
		} catch (err) {
			if (err instanceof ApiError && err.status === 409) {
				errorMessage = t(lang, 'passkeyLastHint');
			} else {
				errorMessage = t(lang, 'passkeyRemoveFailed');
			}
			confirmDeleteId = null;
		} finally {
			deletingId = null;
		}
	}
</script>

<section class="space-y-2" aria-labelledby="sec-passkeys">
	<h2 id="sec-passkeys" class="px-1 text-xs font-extrabold tracking-wider text-accent-orange-text uppercase">
		{t(lang, 'passkeysSection')}
	</h2>

	<div class="card-surface divide-y divide-[var(--border-subtle)] rounded-3xl">
		{#if loading}
			<p class="px-5 py-4 text-sm text-[var(--text-secondary)]" role="status" aria-live="polite">
				{t(lang, 'passkeysLoading')}
			</p>
		{:else if loadError}
			<div class="flex items-center justify-between gap-4 px-5 py-4" role="alert">
				<p class="text-sm font-semibold text-accent-magenta-text">{loadError}</p>
				<button
					type="button"
					onclick={load}
					class="shrink-0 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold hover:bg-accent-orange/20 cursor-pointer"
				>
					{t(lang, 'tryAgain')}
				</button>
			</div>
		{:else if passkeys.length === 0}
			<p class="px-5 py-4 text-sm text-[var(--text-secondary)]">{t(lang, 'passkeysEmpty')}</p>
		{:else}
			<ul class="divide-y divide-[var(--border-subtle)]">
				{#each passkeys as pk (pk.id)}
					{@const Icon = transportIcon(pk.transports)}
					{@const label = displayName(pk)}
					{@const isEditing = editingId === pk.id}
					{@const isConfirming = confirmDeleteId === pk.id}
					{@const isOnly = passkeys.length <= 1}
					<li class="px-5 py-4">
						{#if isEditing}
							<form
								onsubmit={(e) => {
									e.preventDefault();
									void saveEdit(pk.id);
								}}
								class="flex flex-wrap items-center gap-2"
							>
								<label for="rename-{pk.id}" class="sr-only">
									{t(lang, 'renamePasskeyLabel', { name: label })}
								</label>
								<input
									id="rename-{pk.id}"
									type="text"
									maxlength="64"
									bind:value={editValue}
									placeholder={t(lang, 'passkeyLabelPlaceholder')}
									onkeydown={(e) => {
										if (e.key === 'Escape') {
											e.preventDefault();
											cancelEdit();
										}
									}}
									class="min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-semibold"
								/>
								<div class="flex items-center gap-1.5">
									<button
										type="submit"
										disabled={savingId === pk.id}
										aria-busy={savingId === pk.id}
										class="inline-flex min-h-9 items-center gap-1 rounded-xl bg-accent-orange px-3 py-1.5 text-xs font-extrabold text-on-accent transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
									>
										<Check size={14} strokeWidth={2.75} aria-hidden="true" />
										{t(lang, 'save')}
									</button>
									<button
										type="button"
										onclick={cancelEdit}
										disabled={savingId === pk.id}
										class="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] cursor-pointer"
									>
										<X size={14} strokeWidth={2.5} aria-hidden="true" />
										{t(lang, 'cancel')}
									</button>
								</div>
							</form>
						{:else if isConfirming}
							<div class="flex flex-wrap items-center justify-between gap-3">
								<p class="text-sm font-bold text-accent-magenta-text">
									{t(lang, 'confirmRemovePasskey', { name: label })}
								</p>
								<div class="flex items-center gap-2">
									<button
										type="button"
										onclick={() => void confirmDelete(pk.id)}
										disabled={deletingId === pk.id}
										aria-busy={deletingId === pk.id}
										class="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent-magenta px-3 py-1.5 text-xs font-extrabold text-on-accent transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
									>
										<Trash2 size={14} strokeWidth={2.5} aria-hidden="true" />
										{t(lang, 'confirmRemove')}
									</button>
									<button
										type="button"
										onclick={() => (confirmDeleteId = null)}
										disabled={deletingId === pk.id}
										class="inline-flex min-h-9 items-center rounded-xl bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] cursor-pointer"
									>
										{t(lang, 'cancel')}
									</button>
								</div>
							</div>
						{:else}
							<div class="flex items-start justify-between gap-3">
								<div class="flex min-w-0 items-start gap-3">
									<span
										class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-cyan/15 text-accent-cyan-text"
										aria-hidden="true"
									>
										<Icon size={18} strokeWidth={2.25} />
									</span>
									<div class="min-w-0">
										<div class="flex flex-wrap items-center gap-2">
											<span class="truncate text-sm font-extrabold">{label}</span>
											{#if pk.backedUp}
												<span
													class="inline-flex items-center gap-1 rounded-full bg-accent-cyan/15 px-2 py-0.5 text-[11px] font-bold text-accent-cyan-text"
												>
													<Cloud size={11} strokeWidth={2.5} aria-hidden="true" />
													{t(lang, 'passkeySynced')}
												</span>
											{/if}
										</div>
										<p class="mt-0.5 text-xs text-[var(--text-muted)]">
											{t(lang, 'passkeyAddedOn', { date: formatDate(pk.createdAt) })}
											{#if pk.lastUsedAt}
												· {t(lang, 'passkeyLastUsed', { date: formatDate(pk.lastUsedAt) })}
											{/if}
										</p>
									</div>
								</div>
								<div class="flex shrink-0 items-center gap-1">
									<button
										type="button"
										onclick={() => startEdit(pk)}
										aria-label="{t(lang, 'renamePasskey')} {label}"
										class="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
									>
										<Pencil size={16} strokeWidth={2.25} aria-hidden="true" />
									</button>
									<button
										type="button"
										onclick={() => requestDelete(pk.id)}
										disabled={isOnly}
										aria-label="{t(lang, 'removePasskey')} {label}"
										aria-describedby={isOnly ? 'passkey-last-hint' : undefined}
										class="inline-flex h-9 w-9 items-center justify-center rounded-xl text-accent-magenta-text transition hover:bg-accent-magenta/10 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
									>
										<Trash2 size={16} strokeWidth={2.25} aria-hidden="true" />
									</button>
								</div>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<!-- Add passkey form -->
		<form onsubmit={handleAdd} class="space-y-3 px-5 py-4">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-end">
				<div class="min-w-0 flex-1 space-y-1">
					<label for="new-passkey-label" class="block text-xs font-bold text-[var(--text-secondary)]">
						{t(lang, 'passkeyLabelInput')}
					</label>
					<input
						id="new-passkey-label"
						type="text"
						maxlength="64"
						bind:value={newLabel}
						disabled={adding || !canUseWebAuthn}
						placeholder={t(lang, 'passkeyLabelPlaceholder')}
						class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm font-semibold disabled:opacity-60"
					/>
				</div>
				<button
					type="submit"
					disabled={adding || !canUseWebAuthn}
					aria-busy={adding}
					class="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent-orange px-4 py-2.5 text-sm font-extrabold text-on-accent transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
				>
					<Plus size={16} strokeWidth={2.75} aria-hidden="true" />
					{#if adding}
						{addStep === 'verify' ? t(lang, 'passkeyVerifying') : t(lang, 'passkeyWaiting')}
					{:else}
						{t(lang, 'addPasskey')}
					{/if}
				</button>
			</div>

			{#if !canUseWebAuthn}
				<p class="text-xs font-semibold text-accent-magenta-text" role="alert">
					{t(lang, 'passkeyUnsupported')}
				</p>
			{/if}
			{#if errorMessage}
				<p class="text-xs font-semibold text-accent-magenta-text" role="alert">
					{errorMessage}
				</p>
			{/if}
			<p
				class="text-xs font-semibold text-accent-cyan-text {statusMessage ? '' : 'sr-only'}"
				role="status"
				aria-live="polite"
			>
				{statusMessage}
			</p>
		</form>
	</div>

	{#if !loading && !loadError && passkeys.length === 1}
		<p id="passkey-last-hint" class="px-2 text-xs text-[var(--text-muted)]">
			{t(lang, 'passkeyLastHint')}
		</p>
	{/if}
</section>
