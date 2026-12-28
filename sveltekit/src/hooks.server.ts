import * as Sentry from '@sentry/sveltekit';
import { dev } from '$app/environment';
import { PUBLIC_SENTRY_DSN } from '$env/static/public';

if (PUBLIC_SENTRY_DSN) {
	Sentry.init({
		dsn: PUBLIC_SENTRY_DSN,
		environment: dev ? 'development' : 'production',
		tracesSampleRate: 0.1,
		enabled: !dev
	});
}

export const handle = Sentry.sentryHandle();
export const handleError = Sentry.handleErrorWithSentry();
