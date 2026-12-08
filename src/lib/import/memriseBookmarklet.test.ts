import { describe, expect, it } from 'vitest';
import { MEMRISE_BOOKMARKLET_URL, parseCatalogImportJson } from './memriseBookmarklet';

describe('parseCatalogImportJson', () => {
	it('parses a valid Memrise bookmarklet export', () => {
		const raw = JSON.stringify({
			slug: 'a1-a2-vanzelfsprekend',
			name: { pl: 'A1-A2 Vanzelfsprekend' },
			decks: [
				{
					slug: 'level-21-2-6-cz-1-2',
					name: { pl: '2.6. cz. 1/2' },
					cards: [
						{ dutch: ' de badkamer ', translation: { pl: ' łazienka ' } },
						{ dutch: 'het bed', translation: { pl: 'łóżko' }, level: 'A2' }
					]
				}
			]
		});

		const parsed = parseCatalogImportJson(raw);
		expect(parsed.slug).toBe('a1-a2-vanzelfsprekend');
		expect(parsed.decks).toHaveLength(1);
		expect(parsed.decks[0].cards[0]).toEqual({
			dutch: 'de badkamer',
			translation: { pl: 'łazienka' }
		});
		expect(parsed.decks[0].cards[1].level).toBe('A2');
	});

	it('rejects invalid JSON and missing required fields', () => {
		expect(() => parseCatalogImportJson('not json')).toThrow(/valid JSON/i);
		expect(() => parseCatalogImportJson('{}')).toThrow(/slug/i);
		expect(() =>
			parseCatalogImportJson(JSON.stringify({ slug: 'x', name: { pl: 'X' }, decks: [] }))
		).toThrow(/at least one deck/i);
	});

	it('produces a javascript: bookmarklet URL', () => {
		expect(MEMRISE_BOOKMARKLET_URL.startsWith('javascript:')).toBe(true);
	});
});
