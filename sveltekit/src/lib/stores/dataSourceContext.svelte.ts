// Svelte context replacement for the React DataSourceContext.
// Set once in the root +layout.svelte via `setDataSourceContext(...)`,
// read anywhere below it in the tree via `getDataSource()`.
//
// Holds a reactive `$state` box (not a plain value) so client-side navigation
// between /legacy and non-legacy routes — which doesn't remount the root
// layout — still updates every consumer reactively.

import { getContext, setContext } from 'svelte';
import type { DataSource } from './dataStore.svelte';

const KEY = Symbol('dataSource');

class DataSourceBox {
	current = $state<DataSource>('production');
}

export function setDataSourceContext(initial: DataSource): DataSourceBox {
	const box = new DataSourceBox();
	box.current = initial;
	setContext(KEY, box);
	return box;
}

/** Call reactively (inside `$derived`/`$effect`/template) to track changes. */
export function getDataSource(): DataSource {
	return getContext<DataSourceBox | undefined>(KEY)?.current ?? 'production';
}
