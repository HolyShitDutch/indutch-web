/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `indutch-static-${version}`;
const ASSETS = [...build, ...files];
const ASSET_SET = new Set(ASSETS);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(ASSETS))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;

	const url = new URL(req.url);
	// Never intercept cross-origin requests, API calls, or .well-known endpoints.
	if (url.origin !== sw.location.origin) return;
	if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.well-known/')) return;

	// Serve pre-cached static build/public assets cache-first.
	if (ASSET_SET.has(url.pathname)) {
		event.respondWith(
			caches.match(req).then((cached) => cached ?? fetch(req))
		);
		return;
	}

	// For navigations, prefer network and fall back to the SPA shell if cached.
	if (req.mode === 'navigate') {
		event.respondWith(
			fetch(req).catch(async () => {
				const cached = await caches.match('/200.html');
				return cached ?? Response.error();
			})
		);
	}
});
