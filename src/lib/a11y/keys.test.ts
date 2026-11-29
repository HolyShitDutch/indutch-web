import { describe, expect, it } from 'vitest';
import { hasModifier, isInteractiveTarget, isTextEntryTarget } from './keys';

interface FakeEl {
	tag: string;
	attrs?: Record<string, string>;
}

/** Split a selector list on top-level commas (ignoring commas inside `:not(...)`). */
function splitTopLevel(list: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let current = '';
	for (const ch of list) {
		if (ch === '(') depth++;
		if (ch === ')') depth--;
		if (ch === ',' && depth === 0) {
			parts.push(current.trim());
			current = '';
		} else {
			current += ch;
		}
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

function matchesAttr(el: FakeEl, attr: string): boolean {
	const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(attr);
	if (!m) throw new Error(`unsupported attribute selector: ${attr}`);
	const [, name, value] = m;
	const actual = el.attrs?.[name];
	return value === undefined ? actual !== undefined : actual === value;
}

/** Minimal matcher for compound selectors: `tag`, `[attr]`, `[attr="v"]`, `:not(list)`. */
function matchesCompound(el: FakeEl, selector: string): boolean {
	let rest = selector;
	const tag = /^[a-z]+/.exec(rest)?.[0];
	if (tag) {
		if (tag !== el.tag) return false;
		rest = rest.slice(tag.length);
	}
	while (rest.length > 0) {
		if (rest.startsWith(':not(')) {
			let depth = 0;
			let end = 0;
			for (let i = 4; i < rest.length; i++) {
				if (rest[i] === '(') depth++;
				if (rest[i] === ')' && --depth === 0) {
					end = i;
					break;
				}
			}
			const inner = rest.slice(5, end);
			if (splitTopLevel(inner).some((s) => matchesCompound(el, s))) return false;
			rest = rest.slice(end + 1);
		} else if (rest.startsWith('[')) {
			const end = rest.indexOf(']') + 1;
			if (!matchesAttr(el, rest.slice(0, end))) return false;
			rest = rest.slice(end);
		} else {
			throw new Error(`unsupported selector: ${selector}`);
		}
	}
	return true;
}

/** EventTarget stand-in whose `closest()` checks only the element itself. */
function fakeTarget(el: FakeEl): EventTarget {
	return {
		closest: (selector: string) =>
			splitTopLevel(selector).some((s) => matchesCompound(el, s)) ? {} : null
	} as unknown as EventTarget;
}

describe('a11y key guards', () => {
	it('treats buttons and links as interactive', () => {
		expect(isInteractiveTarget(fakeTarget({ tag: 'button' }))).toBe(true);
		expect(isInteractiveTarget(fakeTarget({ tag: 'a', attrs: { href: '/app' } }))).toBe(true);
		expect(isInteractiveTarget(fakeTarget({ tag: 'div', attrs: { role: 'button' } }))).toBe(true);
	});

	it('does not treat plain elements or null as interactive', () => {
		expect(isInteractiveTarget(fakeTarget({ tag: 'div' }))).toBe(false);
		expect(isInteractiveTarget(fakeTarget({ tag: 'a' }))).toBe(false);
		expect(isInteractiveTarget(null)).toBe(false);
		expect(isInteractiveTarget({} as EventTarget)).toBe(false);
	});

	it('detects text entry targets', () => {
		expect(isTextEntryTarget(fakeTarget({ tag: 'textarea' }))).toBe(true);
		expect(isTextEntryTarget(fakeTarget({ tag: 'input', attrs: { type: 'text' } }))).toBe(true);
		expect(isTextEntryTarget(fakeTarget({ tag: 'input' }))).toBe(true);
		expect(isTextEntryTarget(fakeTarget({ tag: 'select' }))).toBe(true);
		expect(isTextEntryTarget(fakeTarget({ tag: 'button' }))).toBe(false);
		expect(isTextEntryTarget(fakeTarget({ tag: 'input', attrs: { type: 'checkbox' } }))).toBe(false);
		expect(isTextEntryTarget(fakeTarget({ tag: 'input', attrs: { type: 'button' } }))).toBe(false);
	});

	it('detects modifier keys', () => {
		expect(hasModifier({ altKey: false, ctrlKey: false, metaKey: false })).toBe(false);
		expect(hasModifier({ altKey: false, ctrlKey: true, metaKey: false })).toBe(true);
		expect(hasModifier({ altKey: false, ctrlKey: false, metaKey: true })).toBe(true);
	});
});
