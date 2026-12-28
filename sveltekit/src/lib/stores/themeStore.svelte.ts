import { browser } from '$app/environment';

type Theme = 'dark' | 'light';

function getStoredTheme(): Theme {
	if (!browser) return 'dark';
	try {
		const stored = localStorage.getItem('theme');
		if (stored === 'light' || stored === 'dark') return stored;
	} catch {
		// Ignore storage access issues (e.g. privacy mode).
	}
	return 'dark';
}

function applyTheme(theme: Theme) {
	document.documentElement.dataset.theme = theme;
	try {
		localStorage.setItem('theme', theme);
	} catch {
		// Ignore storage access issues (e.g. privacy mode).
	}
}

class ThemeStore {
	theme = $state<Theme>(getStoredTheme());

	constructor() {
		if (browser) applyTheme(this.theme);
	}

	toggle = () => {
		const next: Theme = this.theme === 'dark' ? 'light' : 'dark';

		if (!browser || !('startViewTransition' in document)) {
			applyTheme(next);
			this.theme = next;
			return;
		}

		(document as unknown as { startViewTransition: (cb: () => void) => void }).startViewTransition(
			() => {
				applyTheme(next);
				this.theme = next;
			}
		);
	};
}

export const themeStore = new ThemeStore();
