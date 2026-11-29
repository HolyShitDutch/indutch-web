import { describe, expect, it } from 'vitest';
import { BookOpen, Utensils } from 'lucide-svelte';
import { CategoryIconFallback, categoryIcon } from './categoryIcon';

// Category symbols the server sends today (same list as holy-shit-android's catalog_symbols.txt).
const serverSymbols = [
	'briefcase',
	'bubble.left.and.bubble.right',
	'building.2',
	'clock',
	'figure.walk',
	'fork.knife',
	'globe',
	'hand.wave',
	'house',
	'leaf',
	'paintpalette',
	'person.2',
	'text.bubble',
	'tshirt'
];

describe('categoryIcon', () => {
	it('maps every known server symbol to its own icon', () => {
		for (const symbol of serverSymbols) {
			expect(categoryIcon(symbol), symbol).not.toBe(CategoryIconFallback);
		}
		expect(categoryIcon('fork.knife')).toBe(Utensils);
	});

	it('falls back to an open book for unknown or missing symbols', () => {
		expect(categoryIcon('sparkles.tv')).toBe(BookOpen);
		expect(categoryIcon('')).toBe(BookOpen);
		expect(categoryIcon(undefined)).toBe(BookOpen);
	});
});
