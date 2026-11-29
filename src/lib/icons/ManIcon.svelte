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
	<!-- Short swept hair crown -->
	<path d="M8 7.8C8 5.2 9.8 3.5 12.2 3.5C14.8 3.5 16.5 5 16.5 7.5C15.2 6.8 13.6 6.5 11.8 6.8C10.2 7 9 7.4 8 7.8Z" />
	<!-- Face outline -->
	<path d="M8.2 7.8V10.2C8.2 12.3 9.9 14 12 14C14.1 14 15.8 12.3 15.8 10.2V7.5" />
	<!-- Broad shoulders + V-neck collar -->
	<path d="M4.5 21C4.9 17.6 7.8 16 12 16C16.2 16 19.1 17.6 19.5 21" />
	<path d="M9.8 16.3L12 18.8L14.2 16.3" />
</svg>
