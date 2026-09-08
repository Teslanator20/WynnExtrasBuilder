// Toggle membership of an item in a Set, returning a new Set.
// Svelte 5's fine-grained reactivity needs a new Set instance on change, not a mutation.
export function toggleInSet<T>(set: Set<T>, item: T): Set<T> {
	const next = new Set(set);
	if (next.has(item)) next.delete(item);
	else next.add(item);
	return next;
}
