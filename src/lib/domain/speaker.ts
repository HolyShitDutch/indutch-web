import type { AudioClip, Card } from './types';

export type VoiceSlot = 1 | 2;

export const VOICE_SLOTS: Record<VoiceSlot, readonly string[]> = {
	1: ['nl-NL-FennaNeural', 'nl-NL-ColetteNeural'],
	2: ['nl-NL-MaartenNeural']
};

/**
 * Deterministically picks a voice for a card in the given slot:
 * last 8 hex chars of card.id (without dashes) parsed as unsigned int % available.length.
 */
export function pickVoice(card: Pick<Card, 'id' | 'audioClips'>, slot: VoiceSlot): string | null {
	const slotVoices = VOICE_SLOTS[slot];
	const wordClips = (card.audioClips ?? []).filter((c) => c.kind === 'word');
	const available =
		wordClips.length > 0
			? slotVoices.filter((v) => wordClips.some((c) => c.voice === v))
			: [...slotVoices];

	if (available.length === 0) return null;

	const hex = card.id.replace(/-/g, '');
	if (hex.length < 8) return null;
	const tail = hex.slice(-8);
	if (!/^[0-9a-fA-F]{8}$/.test(tail)) return null;

	const value = parseInt(tail, 16) >>> 0;
	return available[value % available.length];
}

export function pickWordClip(card: Card, preferredSlot: VoiceSlot): AudioClip | null {
	const wordClips = (card.audioClips ?? []).filter((c) => c.kind === 'word');
	if (wordClips.length === 0) return null;

	const slots: VoiceSlot[] = preferredSlot === 1 ? [1, 2] : [2, 1];
	for (const slot of slots) {
		const voice = pickVoice(card, slot);
		if (voice) {
			const clip = wordClips.find((c) => c.voice === voice);
			if (clip) return clip;
		}
	}
	return wordClips[0] ?? null;
}

export function pickExampleClip(card: Card, preferredSlot: VoiceSlot): AudioClip | null {
	const exampleClips = (card.audioClips ?? []).filter((c) => c.kind === 'example');
	if (exampleClips.length === 0) return null;

	const preferredVoice = pickVoice(card, preferredSlot);
	if (preferredVoice) {
		const exact = exampleClips.find((c) => c.voice === preferredVoice);
		if (exact) return exact;
	}

	// Same gender (slot)
	for (const v of VOICE_SLOTS[preferredSlot]) {
		const sameSlot = exampleClips.find((c) => c.voice === v);
		if (sameSlot) return sameSlot;
	}

	return exampleClips[0] ?? null;
}

export function estimateSpeechMs(text: string, slow: boolean): number {
	const perChar = slow ? 160 : 90;
	return 500 + text.length * perChar;
}

/**
 * Browser Speaker + Web Audio chimes controller.
 * Safe to import in SSR / Node tests (guards browser globals).
 */
export class WebSpeaker {
	private audio: HTMLAudioElement | null = null;
	private audioCtx: AudioContext | null = null;
	private generation = 0;
	public preferredSlot: VoiceSlot = 1;
	public chimesMuted = false;

	private getAudio(): HTMLAudioElement | null {
		if (typeof Audio === 'undefined') return null;
		if (!this.audio) {
			const el = new Audio();
			el.preload = 'auto';
			(el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
			this.audio = el;
		}
		return this.audio;
	}

	stop(): void {
		this.generation += 1;
		if (this.audio) {
			this.audio.onloadedmetadata = null;
			this.audio.onplay = null;
			this.audio.onerror = null;
			try {
				this.audio.pause();
			} catch {
				// ignore
			}
			// Safari / iPadOS WebKit throws InvalidStateError if currentTime is set while readyState === 0.
			if (this.audio.readyState > 0) {
				try {
					this.audio.currentTime = 0;
				} catch {
					// ignore
				}
			}
		}
		if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
			try {
				window.speechSynthesis.cancel();
			} catch {
				// ignore
			}
		}
	}

	async speakWord(
		card: Card,
		opts?: { slot?: VoiceSlot; slow?: boolean; onDuration?: (ms: number) => void }
	): Promise<number> {
		const slow = opts?.slow ?? false;
		const slot = opts?.slot ?? this.preferredSlot;
		if (opts?.slot && !slow) {
			this.preferredSlot = opts.slot;
		}

		this.stop();
		const gen = this.generation;
		const clip = pickWordClip(card, slot);

		if (clip && typeof Audio !== 'undefined') {
			const ms = await this.playUrl(clip.url, slow, gen, opts?.onDuration);
			if (ms !== null) return ms;
		}

		if (gen !== this.generation) return 0;
		return this.speakTts(card.dutch, slow, gen, opts?.onDuration);
	}

	async speakExample(card: Card, slow = false): Promise<number> {
		if (!card.example) return 0;
		this.stop();
		const gen = this.generation;
		const clip = pickExampleClip(card, this.preferredSlot);

		if (clip && typeof Audio !== 'undefined') {
			const ms = await this.playUrl(clip.url, slow, gen);
			if (ms !== null) return ms;
		}

		if (gen !== this.generation) return 0;
		return this.speakTts(card.example.dutch, slow, gen);
	}

	async speakClip(url: string, fallbackText: string, slow = false): Promise<number> {
		this.stop();
		const gen = this.generation;
		if (typeof Audio !== 'undefined') {
			const ms = await this.playUrl(url, slow, gen);
			if (ms !== null) return ms;
		}
		if (gen !== this.generation) return 0;
		return this.speakTts(fallbackText, slow, gen);
	}

	speakTextFallback(text: string, slow = false): Promise<number> {
		this.stop();
		const gen = this.generation;
		return this.speakTts(text, slow, gen);
	}

	private playUrl(
		url: string,
		slow: boolean,
		gen: number,
		onDuration?: (ms: number) => void
	): Promise<number | null> {
		return new Promise((resolve) => {
			try {
				const audio = this.getAudio();
				if (!audio) {
					resolve(null);
					return;
				}
				const rate = slow ? 0.6 : 1.0;
				const applyRate = () => {
					audio.defaultPlaybackRate = rate;
					audio.playbackRate = rate;
					const a = audio as HTMLAudioElement & {
						preservesPitch?: boolean;
						webkitPreservesPitch?: boolean;
					};
					a.preservesPitch = true;
					a.webkitPreservesPitch = true;
				};

				let settled = false;
				const finish = (value: number | null) => {
					if (settled) return;
					settled = true;
					clearTimeout(timeout);
					resolve(value);
				};

				const timeout = setTimeout(() => {
					if (gen === this.generation) {
						try {
							audio.pause();
						} catch {
							// ignore
						}
						finish(null);
					} else {
						finish(0);
					}
				}, 5000);

				audio.onloadedmetadata = () => {
					if (gen !== this.generation) return;
					applyRate();
					if (Number.isFinite(audio.duration) && audio.duration > 0) {
						const ms = (audio.duration / rate) * 1000;
						onDuration?.(ms);
					}
				};

				audio.onplay = () => {
					if (gen !== this.generation) return;
					applyRate();
				};

				audio.onerror = () => {
					finish(null);
				};

				const sameUrl =
					(audio.currentSrc === url || audio.src === url) && audio.readyState >= 2;
				if (sameUrl) {
					try {
						audio.currentTime = 0;
					} catch {
						// ignore
					}
				} else {
					audio.src = url;
					audio.load();
				}
				applyRate();

				const playPromise = audio.play();
				if (playPromise && typeof playPromise.then === 'function') {
					playPromise
						.then(() => {
							if (gen !== this.generation) {
								try {
									audio.pause();
								} catch {
									// ignore
								}
								finish(0);
								return;
							}
							applyRate();
							const ms =
								Number.isFinite(audio.duration) && audio.duration > 0
									? (audio.duration / rate) * 1000
									: 1200 / rate;
							onDuration?.(ms);
							finish(ms);
						})
						.catch(() => {
							finish(null);
						});
				} else {
					finish(1200 / rate);
				}
			} catch {
				resolve(null);
			}
		});
	}

	private speakTts(
		text: string,
		slow: boolean,
		gen: number,
		onDuration?: (ms: number) => void
	): Promise<number> {
		const est = estimateSpeechMs(text, slow);
		if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
			return Promise.resolve(est);
		}
		try {
			if (gen !== this.generation) return Promise.resolve(0);
			const utter = new SpeechSynthesisUtterance(text);
			utter.lang = 'nl-NL';
			utter.rate = slow ? 0.55 : 0.92;
			onDuration?.(est);
			window.speechSynthesis.speak(utter);
		} catch {
			// ignore
		}
		return Promise.resolve(est);
	}

	playChime(kind: 'correct' | 'wrong' | 'complete'): void {
		if (this.chimesMuted || typeof window === 'undefined') return;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return;

		try {
			if (!this.audioCtx) {
				this.audioCtx = new AudioCtx();
			}
			const ctx = this.audioCtx;
			if (ctx.state === 'suspended') {
				void ctx.resume();
			}

			const now = ctx.currentTime;
			const playTone = (
				freq: number,
				startOffset: number,
				duration: number,
				type: OscillatorType = 'sine',
				gainPeak = 0.14
			) => {
				const osc = ctx.createOscillator();
				const gain = ctx.createGain();
				osc.type = type;
				osc.frequency.setValueAtTime(freq, now + startOffset);
				gain.gain.setValueAtTime(0.0001, now + startOffset);
				gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
				gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now + startOffset);
				osc.stop(now + startOffset + duration + 0.02);
			};

			if (kind === 'correct') {
				playTone(587.33, 0, 0.14, 'triangle', 0.15); // D5
				playTone(880.0, 0.09, 0.22, 'triangle', 0.15); // A5
			} else if (kind === 'wrong') {
				playTone(220.0, 0, 0.14, 'sawtooth', 0.08);
				playTone(185.0, 0.1, 0.2, 'sawtooth', 0.08);
			} else if (kind === 'complete') {
				playTone(523.25, 0, 0.16, 'triangle', 0.15); // C5
				playTone(659.25, 0.1, 0.16, 'triangle', 0.15); // E5
				playTone(783.99, 0.2, 0.18, 'triangle', 0.15); // G5
				playTone(1046.5, 0.3, 0.34, 'triangle', 0.18); // C6
			}
		} catch {
			// ignore Web Audio failures
		}
	}
}

export const speaker = new WebSpeaker();
