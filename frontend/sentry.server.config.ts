// sentry.server.config.ts
// This file configures the Sentry SDK for the Node.js runtime (SSR / API routes).
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN,

  // Lower sample rate for server-side to reduce overhead
  tracesSampleRate: 0.1,

  // Print useful debug info in non-production environments
  debug: process.env.NODE_ENV === "development",
});
