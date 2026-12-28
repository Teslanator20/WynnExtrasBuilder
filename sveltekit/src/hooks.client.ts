import * as Sentry from '@sentry/sveltekit';
import { dev } from '$app/environment';
import { PUBLIC_SENTRY_DSN } from '$env/static/public';

// Initialize Sentry only if a DSN is configured — no-op otherwise.
if (PUBLIC_SENTRY_DSN) {
	Sentry.init({
		dsn: PUBLIC_SENTRY_DSN,
		environment: dev ? 'development' : 'production',
		// Sample 10% of sessions for performance monitoring; adjust as needed.
		tracesSampleRate: 0.1,
		// Only send events in production by default.
		enabled: !dev
	});
}

export const handleError = Sentry.handleErrorWithSentry();
