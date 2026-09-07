// Svelte context replacement for the React DataSourceContext.
// Set once in the root +layout.svelte via `setDataSourceContext(...)`,
// read anywhere below it in the tree via `getDataSource()`.

import { getContext, setContext } from 'svelte';
import type { DataSource } from './dataStore.svelte';

const KEY = Symbol('dataSource');

export function setDataSourceContext(source: DataSource) {
	setContext(KEY, source);
}

export function getDataSource(): DataSource {
	return getContext<DataSource>(KEY) ?? 'production';
}
