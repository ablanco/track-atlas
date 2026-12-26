import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import {
  LOCALE_PREFIX_PATTERN,
  NOT_FOUND_REWRITE_HEADER,
} from "./lib/not-found-rewrite";

const nextConfig: NextConfig = {
  distDir: process.env.EMAIL_TEST_METADATA ? ".next-e2e" : ".next",
  // Reserve the bottom-left corner for the explorer footer, including local previews.
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1", "local.mensab.com"],
  // Temporary GPX capabilities are bearer secrets, including in development.
  logging: {
    incomingRequests: {
      ignore: [
        /\/api\/tracks\/[^/]+\/gpx-studio\//,
        /\/digest-opt-out(?:[/?]|$)/,
      ],
    },
  },
  // Retain native Node worker assets as well as Turbopack's generated worker chunks.
  outputFileTracingIncludes: {
    "/*/tracks/*": ["./node_modules/geo-tz/data/**/*"],
    "/api/tracks": [
      "./tracks/gpx-*.cjs",
      "./node_modules/saxes/**/*",
      "./node_modules/xmlchars/**/*",
      "./node_modules/geographiclib-geodesic/**/*",
    ],
  },
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
    globalNotFound: true,
  },
  // Rewrite proxy-tagged unsupported locale prefixes (and /_not-found in dev)
  // internally via beforeFiles so Next.js never normalizes 127.0.0.1 to
  // localhost in x-middleware-rewrite and proxies externally over HTTPS behind
  // TLS termination.
  async rewrites() {
    const notFoundPath =
      process.env.NODE_ENV === "development" ? "/" : "/_not-found";
    const tagged = [
      {
        type: "header" as const,
        key: NOT_FOUND_REWRITE_HEADER,
        value: "1",
      },
    ];
    return {
      beforeFiles: [
        ...(process.env.NODE_ENV === "development"
          ? [{ source: "/_not-found", has: tagged, destination: "/" }]
          : []),
        {
          source: `/:locale(${LOCALE_PREFIX_PATTERN})`,
          has: tagged,
          destination: notFoundPath,
        },
        {
          source: `/:locale(${LOCALE_PREFIX_PATTERN})/:rest*`,
          has: tagged,
          destination: notFoundPath,
        },
      ],
    };
  },
  serverExternalPackages: ["geo-tz"],
  cacheComponents: true,
  partialPrefetching: true,
  // Keep production metadata in the initial head for every HTML consumer.
  // Next 16.4.6's dev shell validation fails with dynamic metadata when
  // streaming is disabled for all user agents; retain its default in dev.
  htmlLimitedBots: process.env.NODE_ENV === "development" ? undefined : /.*/,
  turbopack: {
    rules: {
      "*.css": {
        // Let Next handle CSS Modules natively; the Tailwind loader emits global CSS.
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
