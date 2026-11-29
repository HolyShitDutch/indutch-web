import {
	BookOpen,
	Briefcase,
	Building2,
	Clock,
	Footprints,
	Globe,
	Hand,
	House,
	Leaf,
	MessageSquareText,
	MessagesSquare,
	Palette,
	Shirt,
	Users,
	Utensils
} from 'lucide-svelte';

export type LucideIcon = typeof BookOpen;

/**
 * The server sends each `Category` an SF-Symbol-style `symbol` (iOS renders it with
 * `Image(systemName:)`; Android maps it to Material Symbols). The web maps the same
 * names to Lucide. Keep in step with the server's category symbols.
 */
const sfSymbolToLucide: Record<string, LucideIcon> = {
	briefcase: Briefcase,
	'bubble.left.and.bubble.right': MessagesSquare,
	'building.2': Building2,
	clock: Clock,
	'figure.walk': Footprints,
	'fork.knife': Utensils,
	globe: Globe,
	'hand.wave': Hand,
	house: House,
	leaf: Leaf,
	paintpalette: Palette,
	'person.2': Users,
	'text.bubble': MessageSquareText,
	tshirt: Shirt
};

/** Unknown (or missing) category symbols fall back to an open book, as on iOS/Android. */
export const CategoryIconFallback: LucideIcon = BookOpen;

export function categoryIcon(symbol: string | null | undefined): LucideIcon {
	return (symbol && sfSymbolToLucide[symbol]) || CategoryIconFallback;
}
