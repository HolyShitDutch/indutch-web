<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { settings } from '$lib/stores/settings.svelte';

	let { children } = $props();

	// Keep <html lang> in sync with the UI language. The landing page ("/") manages
	// its own language toggle and sets the document language itself.
	$effect(() => {
		if (page.url.pathname !== '/') settings.applyDocumentLang(settings.appLang);
	});
</script>

{@render children()}
