# InDutch Web (`indutch.app`)

Standalone SvelteKit 2 + Svelte 5 + Tailwind CSS v4 web application for **InDutch** — featuring deterministic FSRS-6 spaced repetition, native Dutch audio, passkey cookie sessions, and full 3-platform sync with the InDutch Go API.

## Development

From the workspace root (`../`), start both the Go API (`:8080`) and SvelteKit (`:5173`) together with the root `Procfile`:

```bash
OVERMIND_NO_PORT=1 overmind start
```

Or run the frontend standalone:

```bash
pnpm install
pnpm dev
```

Vite proxies `/api/*` to `http://localhost:8080`. In development (`import.meta.env.DEV`), `/sign-in` and `/sign-up` include a local dev quick sign-in button backed by `POST /api/dev/session?username=...&session=cookie`.

## Verification

```bash
pnpm test       # Vitest domain test suite (FSRS-6, Grader, SentenceTiles, ExampleHighlight, LessonBuilder, Selection, Progress, Speaker)
pnpm run check  # svelte-check + TypeScript strict typecheck
pnpm run build  # Static prerendered landing + SPA build in build/
```

## Production Deployment (Caddyfile)

Serve `indutch-web/build/` alongside the Go API on `indutch.app` so same-origin `HttpOnly` cookie sessions (`__Host-session`) work cleanly without CORS:

```caddyfile
indutch.app {
	encode zstd gzip

	# Go API, mobile passkey helper, and admin panel
	handle /api/* {
		reverse_proxy 127.0.0.1:8080
	}
	handle /health {
		reverse_proxy 127.0.0.1:8080
	}
	handle /auth* {
		reverse_proxy 127.0.0.1:8080
	}
	handle /admin* {
		reverse_proxy 127.0.0.1:8080
	}
	handle /.well-known/* {
		reverse_proxy 127.0.0.1:8080
	}

	# Static InDutch Web App (prerendered / in index.html + SPA fallback in 200.html for /app/*, /sign-in, /sign-up)
	handle {
		root * /srv/indutch-web/build
		try_files {path} {path}/index.html /200.html
		file_server
	}
}
```
