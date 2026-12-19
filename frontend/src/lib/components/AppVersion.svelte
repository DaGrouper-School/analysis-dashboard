<script lang="ts">
	import { isMockDataSource } from '#lib/services/index.ts';

	/**
	 * The running app's version (semver, from package.json; each release is tagged v<version>),
	 * with a note when the build reads mock data. Shown in the public footer, on the sign-in pages
	 * and in Settings, so a tester can always say which release they are on.
	 */
	let { class: extra = '' }: { class?: string } = $props();
</script>

<p class="text-xs text-muted {extra}">
	Version {__APP_VERSION__}{isMockDataSource ? ' · mock data' : ''}
</p>
