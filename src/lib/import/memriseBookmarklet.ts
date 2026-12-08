import type { CatalogImport, CatalogImportCard, CatalogImportDeck, Level } from '$lib/domain/types';
import { LEVEL_ORDER } from '$lib/domain/types';

/**
 * Bookmarklet run on any https://community-courses.memrise.com/community/course/<id>/<slug>/...
 * page while signed into Memrise. Walks every level via `.level-nav-next` using the browser's
 * existing session cookies, parses `.thing` rows (`.col_a .text`, `.col_b .text`), and downloads
 * a `<slug>.json` file in the exact shape accepted by `POST /api/me/catalog/import`.
 */
export const MEMRISE_BOOKMARKLET_SOURCE = `(async () => {
  const m = location.pathname.match(/^\\/community\\/course\\/(\\d+)\\/([^/]+)/);
  if (!m) {
    alert('Open a Memrise community course page (community-courses.memrise.com/community/course/...) first.');
    return;
  }
  const [, courseId, rawSlug] = m;
  const lang = (prompt('Translation language code (e.g. en, pl, zh-Hant):', 'en') || 'en').trim();
  if (!lang) return;
  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'deck';
  const courseSlug = slugify(rawSlug);
  const titleEl = document.querySelector('.course-name, h1');
  const courseTitle = (titleEl && titleEl.textContent.trim()) || rawSlug;
  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed', top: '16px', right: '16px', zIndex: 999999,
    background: '#111', color: '#fff', padding: '12px 16px', borderRadius: '10px',
    font: '600 13px/1.4 system-ui, sans-serif', boxShadow: '0 8px 24px rgba(0,0,0,.35)'
  });
  document.body.appendChild(box);
  const decks = [];
  const seen = new Set();
  let nextUrl = '/community/course/' + courseId + '/' + rawSlug + '/1/';
  try {
    while (nextUrl && !seen.has(nextUrl)) {
      seen.add(nextUrl);
      box.textContent = 'Exporting Memrise course… level ' + (decks.length + 1);
      const res = await fetch(nextUrl, { credentials: 'include' });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' on ' + nextUrl);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const levelNum = (doc.querySelector('.level-number')?.textContent || '').trim();
      const levelTitle = (doc.querySelector('.progress-box-title')?.textContent || '').trim();
      const deckName = levelTitle || levelNum || ('Level ' + (decks.length + 1));
      const cards = [];
      for (const thing of doc.querySelectorAll('.thing')) {
        const dutch = (thing.querySelector('.col_a .text')?.textContent || '').trim();
        const trans = (thing.querySelector('.col_b .text')?.textContent || '').trim();
        if (dutch && trans) cards.push({ dutch, translation: { [lang]: trans } });
      }
      if (cards.length > 0) {
        decks.push({
          slug: slugify('level-' + (decks.length + 1) + '-' + deckName),
          name: { [lang]: deckName },
          cards
        });
      }
      const next = doc.querySelector('a.level-nav-next');
      nextUrl = next ? next.getAttribute('href') : null;
    }
    const payload = { slug: courseSlug, name: { [lang]: courseTitle }, decks };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = courseSlug + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    box.textContent = 'Exported ' + decks.length + ' levels!';
    setTimeout(() => box.remove(), 3000);
  } catch (err) {
    box.remove();
    alert('Memrise export failed: ' + (err && err.message ? err.message : err));
  }
})();`;

export const MEMRISE_BOOKMARKLET_URL =
	'javascript:' + encodeURIComponent(MEMRISE_BOOKMARKLET_SOURCE.replace(/\s*\n\s*/g, ' '));

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readLocalizedText(v: unknown, label: string): Record<string, string> {
	if (!isRecord(v)) throw new Error(`${label} must be an object mapping language code to text.`);
	const out: Record<string, string> = {};
	for (const [k, val] of Object.entries(v)) {
		if (typeof val !== 'string' || !val.trim()) {
			throw new Error(`${label}.${k} must be a non-empty string.`);
		}
		out[k.trim()] = val.trim();
	}
	if (Object.keys(out).length === 0) throw new Error(`${label} must not be empty.`);
	return out;
}

/**
 * Validates and normalizes a JSON string into a `CatalogImport` payload before uploading.
 */
export function parseCatalogImportJson(raw: string): CatalogImport {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new Error('File is not valid JSON.');
	}
	if (!isRecord(parsed)) throw new Error('JSON root must be an object.');
	if (typeof parsed.slug !== 'string' || !parsed.slug.trim()) {
		throw new Error('Missing category "slug".');
	}
	const name = readLocalizedText(parsed.name, 'category name');
	if (!Array.isArray(parsed.decks) || parsed.decks.length === 0) {
		throw new Error('Category must contain at least one deck.');
	}

	const decks: CatalogImportDeck[] = parsed.decks.map((d, i) => {
		if (!isRecord(d)) throw new Error(`Deck #${i + 1} must be an object.`);
		if (typeof d.slug !== 'string' || !d.slug.trim()) {
			throw new Error(`Deck #${i + 1} is missing "slug".`);
		}
		const deckName = readLocalizedText(d.name, `deck "${d.slug}" name`);
		if (!Array.isArray(d.cards)) {
			throw new Error(`Deck "${d.slug}" is missing "cards" array.`);
		}
		const cards: CatalogImportCard[] = d.cards.map((c, j) => {
			if (!isRecord(c)) throw new Error(`Card #${j + 1} in "${d.slug}" must be an object.`);
			if (typeof c.dutch !== 'string' || !c.dutch.trim()) {
				throw new Error(`Card #${j + 1} in "${d.slug}" is missing "dutch".`);
			}
			const translation = readLocalizedText(
				c.translation,
				`card "${c.dutch}" translation`
			);
			const card: CatalogImportCard = { dutch: c.dutch.trim(), translation };
			if (typeof c.ipa === 'string' && c.ipa.trim()) card.ipa = c.ipa.trim();
			if (typeof c.level === 'string' && c.level in LEVEL_ORDER) {
				card.level = c.level as Level;
			}
			if (isRecord(c.example) && typeof c.example.dutch === 'string' && c.example.dutch.trim()) {
				card.example = {
					dutch: c.example.dutch.trim(),
					translation: readLocalizedText(c.example.translation, `card "${c.dutch}" example`)
				};
			}
			return card;
		});
		return { slug: d.slug.trim(), name: deckName, cards };
	});

	const out: CatalogImport = {
		slug: parsed.slug.trim(),
		name,
		decks
	};
	if (typeof parsed.symbol === 'string' && parsed.symbol.trim()) {
		out.symbol = parsed.symbol.trim();
	}
	return out;
}
