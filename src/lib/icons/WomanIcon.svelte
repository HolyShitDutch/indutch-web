<script lang="ts">
	let {
		size = 20,
		strokeWidth = 2,
		class: className = ''
	}: {
		size?: number;
		strokeWidth?: number;
		class?: string;
	} = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
	class={className}
>
	<!-- Flowing shoulder-length hair framing the face -->
	<path d="M6.5 14.5C5.8 12.2 6 8.2 7.4 5.8C8.6 3.8 10.3 3 12 3C13.7 3 15.4 3.8 16.6 5.8C18 8.2 18.2 12.2 17.5 14.5" />
	<!-- Parted bangs + face outline -->
	<path d="M8.5 8.5C9.8 8.2 11 7.4 12 6.2C13 7.4 14.2 8.2 15.5 8.5" />
	<path d="M8.5 8.8V10.5C8.5 12.4 10.1 14 12 14C13.9 14 15.5 12.4 15.5 10.5V8.8" />
	<!-- Shoulders -->
	<path d="M5 21C5.4 17.8 8.2 16 12 16C15.8 16 18.6 17.8 19 21" />
</svg>
