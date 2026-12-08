import type {
	Catalog,
	CatalogImport,
	CatalogImportResult,
	ProgressPayload,
	ReviewEvent,
	StudyDay
} from '$lib/domain/types';

export class ApiError extends Error {
	constructor(
		public readonly status: number,
		message: string
	) {
		super(message);
		this.name = 'ApiError';
	}
}

const CSRF_HEADER = { 'X-Requested-With': 'indutch-web' };

async function request<T>(
	path: string,
	init: RequestInit = {},
	isMutation = false
): Promise<T> {
	const headers = new Headers(init.headers);
	if (isMutation) {
		headers.set('X-Requested-With', CSRF_HEADER['X-Requested-With']);
	}
	if (init.body !== undefined && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const res = await fetch(path, {
		...init,
		headers,
		credentials: 'same-origin'
	});

	if (res.status === 204) {
		return undefined as T;
	}

	const text = await res.text();
	let data: unknown = undefined;
	if (text) {
		try {
			data = JSON.parse(text);
		} catch {
			data = { error: text };
		}
	}

	if (!res.ok) {
		const msg =
			typeof data === 'object' && data !== null && 'error' in data && typeof (data as { error: unknown }).error === 'string'
				? (data as { error: string }).error
				: `HTTP ${res.status}`;
		throw new ApiError(res.status, msg);
	}

	return data as T;
}

export interface MeResponse {
	username: string;
}

export interface ReviewPage {
	reviews: ReviewEvent[];
	nextCursor?: string;
	hasMore: boolean;
}

export interface ReviewBatchResult {
	accepted: number;
}

export interface StudyTimeResponse {
	days: StudyDay[];
}

export interface PasskeyInfo {
	id: string;
	name: string;
	createdAt: string;
	lastUsedAt?: string;
	backedUp: boolean;
	transports: string[];
}

export const api = {
	getMe(): Promise<MeResponse> {
		return request<MeResponse>('/api/me');
	},

	signOut(): Promise<void> {
		return request<void>('/api/me/session', { method: 'DELETE' }, true);
	},

	getCatalog(): Promise<Catalog> {
		return request<Catalog>('/api/catalog');
	},

	importCatalog(payload: CatalogImport): Promise<CatalogImportResult> {
		return request<CatalogImportResult>(
			'/api/me/catalog/import',
			{
				method: 'POST',
				body: JSON.stringify(payload)
			},
			true
		);
	},

	deleteUserCategory(categoryId: string): Promise<void> {
		return request<void>(
			`/api/me/catalog/categories/${encodeURIComponent(categoryId)}`,
			{ method: 'DELETE' },
			true
		);
	},

	getProgress(): Promise<ProgressPayload> {
		return request<ProgressPayload>('/api/me/progress');
	},

	putProgress(payload: ProgressPayload): Promise<ProgressPayload> {
		return request<ProgressPayload>(
			'/api/me/progress',
			{
				method: 'PUT',
				body: JSON.stringify(payload)
			},
			true
		);
	},

	getReviews(after?: string, limit = 1000): Promise<ReviewPage> {
		const params = new URLSearchParams({ limit: String(limit) });
		if (after) params.set('after', after);
		return request<ReviewPage>(`/api/me/reviews?${params.toString()}`);
	},

	async getAllReviews(): Promise<ReviewEvent[]> {
		const all: ReviewEvent[] = [];
		let cursor: string | undefined = undefined;
		for (let page = 0; page < 100; page++) {
			const res = await api.getReviews(cursor, 1000);
			all.push(...res.reviews);
			if (!res.hasMore || !res.nextCursor) break;
			cursor = res.nextCursor;
		}
		return all;
	},

	postReviews(reviews: ReviewEvent[]): Promise<ReviewBatchResult> {
		return request<ReviewBatchResult>(
			'/api/me/reviews',
			{
				method: 'POST',
				body: JSON.stringify({ reviews })
			},
			true
		);
	},

	getStudyTime(): Promise<StudyTimeResponse> {
		return request<StudyTimeResponse>('/api/me/time');
	},

	putStudyTime(date: string, seconds: number): Promise<void> {
		const params = new URLSearchParams({
			date,
			seconds: String(Math.max(0, Math.round(seconds)))
		});
		return request<void>(`/api/me/time?${params.toString()}`, { method: 'PUT' }, true);
	},

	signup(username: string): Promise<{ username: string }> {
		const q = new URLSearchParams({ username }).toString();
		return request<{ username: string }>(`/api/auth/signup?${q}`, { method: 'POST' }, true);
	},

	devSessionCookie(username: string): Promise<{ username: string }> {
		const q = new URLSearchParams({ username, session: 'cookie' }).toString();
		return request<{ username: string }>(`/api/dev/session?${q}`, { method: 'POST' }, true);
	},

	async listPasskeys(): Promise<PasskeyInfo[]> {
		const res = await request<{ passkeys: PasskeyInfo[] }>('/api/me/passkeys');
		return res.passkeys ?? [];
	},

	renamePasskey(id: string, name: string): Promise<PasskeyInfo> {
		return request<PasskeyInfo>(
			`/api/me/passkeys/${encodeURIComponent(id)}`,
			{
				method: 'PATCH',
				body: JSON.stringify({ name })
			},
			true
		);
	},

	deletePasskey(id: string): Promise<void> {
		return request<void>(`/api/me/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
	}
};
