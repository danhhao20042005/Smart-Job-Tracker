// sentry.client.config.ts
// This file configures the Sentry SDK for the browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Enable performance tracing
  tracesSampleRate: 0.2,

  // Replay is great for debugging user-facing errors
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0.05,

  // Set this to false in development to avoid console noise
  debug: false,

  integrations: [
    Sentry.replayIntegration({
      maskAllText: true,
      blockAllMedia: true,
    }),
  ],
});
