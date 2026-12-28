import { browser } from '$app/environment';

const KEY = 'wynnextras_linked_player';

export function getLinkedPlayer(): string | null {
	if (!browser) return null;
	return localStorage.getItem(KEY);
}

export function setLinkedPlayer(name: string): void {
	localStorage.setItem(KEY, name);
}

export function clearLinkedPlayer(): void {
	localStorage.removeItem(KEY);
}

class LinkedPlayerStore {
	linked = $state<string | null>(getLinkedPlayer());

	link(name: string) {
		setLinkedPlayer(name);
		this.linked = name;
	}

	unlink() {
		clearLinkedPlayer();
		this.linked = null;
	}
}

export const linkedPlayerStore = new LinkedPlayerStore();
