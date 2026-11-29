// WebAuthn client for InDutch web cookie sessions.
// Ported from agents/api-docs/assets/src/lib/webauthn.ts, calling ?session=cookie
// on both register/finish and login/finish.

import type { PasskeyInfo } from './client';

export function base64UrlToBuffer(data: string): ArrayBuffer {
	const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
	const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
	return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)).buffer;
}

export function bufferToBase64Url(data: ArrayBuffer): string {
	let str = '';
	for (const byte of new Uint8Array(data)) str += String.fromCharCode(byte);
	return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function webauthnSupported(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.PublicKeyCredential === 'function' &&
		typeof navigator.credentials?.create === 'function'
	);
}

type Descriptor = {
	id: string;
	type: PublicKeyCredentialType;
	transports?: AuthenticatorTransport[];
};

async function postJSON(url: string, body?: unknown) {
	const res = await fetch(url, {
		method: 'POST',
		credentials: 'same-origin',
		headers: {
			'X-Requested-With': 'indutch-web',
			...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
		},
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	if (res.status === 204) return {};
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
	return data;
}

function serializeRegistration(credential: PublicKeyCredential) {
	const response = credential.response as AuthenticatorAttestationResponse;
	return {
		id: credential.id,
		rawId: bufferToBase64Url(credential.rawId),
		type: credential.type,
		authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
		response: {
			attestationObject: bufferToBase64Url(response.attestationObject),
			clientDataJSON: bufferToBase64Url(response.clientDataJSON),
			transports: response.getTransports?.()
		},
		clientExtensionResults: credential.getClientExtensionResults()
	};
}

function serializeAssertion(credential: PublicKeyCredential) {
	const response = credential.response as AuthenticatorAssertionResponse;
	return {
		id: credential.id,
		rawId: bufferToBase64Url(credential.rawId),
		type: credential.type,
		authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
		response: {
			authenticatorData: bufferToBase64Url(response.authenticatorData),
			clientDataJSON: bufferToBase64Url(response.clientDataJSON),
			signature: bufferToBase64Url(response.signature),
			userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : undefined
		},
		clientExtensionResults: credential.getClientExtensionResults()
	};
}

export type PasskeyStep = 'prompt' | 'verify';

export async function registerPasskeyToCookie(
	username: string,
	onStep: (step: PasskeyStep) => void
): Promise<void> {
	const q = 'username=' + encodeURIComponent(username);
	const begin = (await postJSON('/api/auth/register/begin?' + q)) as {
		sessionId: string;
		options: {
			publicKey: Omit<
				PublicKeyCredentialCreationOptions,
				'challenge' | 'user' | 'excludeCredentials'
			> & {
				challenge: string;
				user: { id: string; name: string; displayName: string };
				excludeCredentials?: Descriptor[];
			};
		};
	};
	const publicKey = begin.options.publicKey;
	onStep('prompt');
	const credential = (await navigator.credentials.create({
		publicKey: {
			...publicKey,
			challenge: base64UrlToBuffer(publicKey.challenge),
			user: { ...publicKey.user, id: base64UrlToBuffer(publicKey.user.id) },
			excludeCredentials: publicKey.excludeCredentials?.map((c) => ({
				...c,
				id: base64UrlToBuffer(c.id)
			}))
		}
	})) as PublicKeyCredential | null;
	if (!credential) throw new DOMException('No passkey was created', 'NotAllowedError');
	onStep('verify');
	await postJSON(
		`/api/auth/register/finish?${q}&sessionId=${encodeURIComponent(begin.sessionId)}&session=cookie`,
		serializeRegistration(credential)
	);
}

export async function loginPasskeyToCookie(onStep: (step: PasskeyStep) => void): Promise<void> {
	const begin = (await postJSON('/api/auth/login/begin')) as {
		sessionId: string;
		options: {
			publicKey: Omit<
				PublicKeyCredentialRequestOptions,
				'challenge' | 'allowCredentials'
			> & {
				challenge: string;
				allowCredentials?: Descriptor[];
			};
		};
	};
	const publicKey = begin.options.publicKey;
	onStep('prompt');
	const credential = (await navigator.credentials.get({
		publicKey: {
			...publicKey,
			challenge: base64UrlToBuffer(publicKey.challenge),
			userVerification: publicKey.userVerification ?? 'preferred',
			allowCredentials: (publicKey.allowCredentials ?? []).map((c) => ({
				...c,
				id: base64UrlToBuffer(c.id)
			}))
		}
	})) as PublicKeyCredential | null;
	if (!credential) throw new DOMException('No passkey was chosen', 'NotAllowedError');
	onStep('verify');
	await postJSON(
		`/api/auth/login/finish?sessionId=${encodeURIComponent(begin.sessionId)}&session=cookie`,
		serializeAssertion(credential)
	);
}

export async function addPasskey(
	name: string,
	onStep: (step: PasskeyStep) => void
): Promise<PasskeyInfo> {
	const begin = (await postJSON('/api/me/passkeys/begin')) as {
		sessionId: string;
		options: {
			publicKey: Omit<
				PublicKeyCredentialCreationOptions,
				'challenge' | 'user' | 'excludeCredentials'
			> & {
				challenge: string;
				user: { id: string; name: string; displayName: string };
				excludeCredentials?: Descriptor[];
			};
		};
	};
	const publicKey = begin.options.publicKey;
	onStep('prompt');
	const credential = (await navigator.credentials.create({
		publicKey: {
			...publicKey,
			challenge: base64UrlToBuffer(publicKey.challenge),
			user: { ...publicKey.user, id: base64UrlToBuffer(publicKey.user.id) },
			excludeCredentials: publicKey.excludeCredentials?.map((c) => ({
				...c,
				id: base64UrlToBuffer(c.id)
			}))
		}
	})) as PublicKeyCredential | null;
	if (!credential) throw new DOMException('No passkey was created', 'NotAllowedError');
	onStep('verify');
	const params = new URLSearchParams({ sessionId: begin.sessionId });
	const trimmed = name.trim();
	if (trimmed) params.set('name', trimmed);
	return (await postJSON(
		`/api/me/passkeys/finish?${params.toString()}`,
		serializeRegistration(credential)
	)) as PasskeyInfo;
}
