/**
 * Helpers for page-level keyboard shortcuts that must not hijack native
 * keyboard behaviour of focused controls (WCAG 2.1.1 / 2.1.4).
 */

const INTERACTIVE_SELECTOR =
	'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [contenteditable=""], [contenteditable="true"]';

const TEXT_ENTRY_SELECTOR =
	'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"]), select, textarea, [contenteditable=""], [contenteditable="true"]';

interface ClosestCapable {
	closest(selector: string): unknown;
}

function asElement(target: EventTarget | null): ClosestCapable | null {
	if (!target || typeof (target as Partial<ClosestCapable>).closest !== 'function') return null;
	return target as unknown as ClosestCapable;
}

/** True when the event target is (inside) a control with its own Enter/Space behaviour. */
export function isInteractiveTarget(target: EventTarget | null): boolean {
	const el = asElement(target);
	return el ? el.closest(INTERACTIVE_SELECTOR) !== null : false;
}

/** True when the event target accepts typed characters. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
	const el = asElement(target);
	return el ? el.closest(TEXT_ENTRY_SELECTOR) !== null : false;
}

/** True when a modifier is held, so the key belongs to the browser / assistive tech. */
export function hasModifier(e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>): boolean {
	return e.altKey || e.ctrlKey || e.metaKey;
}
