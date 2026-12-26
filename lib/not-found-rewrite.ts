export const NOT_FOUND_REWRITE_HEADER = "x-track-atlas-not-found";

/**
 * Matches BCP-47 language-like first path segments such as `nl`, `NL`, `pt-BR`,
 * `zh-Hans`, and `es-419` (non-capturing groups so it is also valid inside
 * Next.js `rewrites()` `path-to-regexp` parameters).
 */
export const LOCALE_PREFIX_PATTERN =
  "[a-zA-Z]{2}(?:-[a-zA-Z]{4})?(?:-(?:[a-zA-Z]{2}|\\d{3}))?";

export const localePrefixRegex = new RegExp(`^${LOCALE_PREFIX_PATTERN}$`);
