import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { createTranslator } from "next-intl";

function leaves(value, prefix = "") {
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, message]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof message === "string"
        ? [[path, message]]
        : Object.entries(leaves(message, path));
    }),
  );
}
async function readCatalog(language) {
  return JSON.parse(
    await readFile(
      new URL(`../messages/${language}.json`, import.meta.url),
      "utf8",
    ),
  );
}

function nonLegalLeaves(messages) {
  return Object.entries(leaves(messages)).filter(
    ([key]) => !key.startsWith("Legal.documents."),
  );
}

function findMidSentenceCapitalized(text, pattern) {
  const cleaned = text
    .replaceAll("Track Atlas", "BRAND")
    .replaceAll("Track GPX", "GPXDOC");
  const violations = [];
  for (const match of cleaned.matchAll(pattern)) {
    const before = cleaned.slice(0, match.index);
    const isInitial =
      before.trim() === "" || /[.!?]\s+$/.test(before) || /·\s+$/.test(before);
    if (!isInitial) violations.push(match[0]);
  }
  return violations;
}

const parameters = (message) =>
  [...message.matchAll(/\{(\w+)(?:,|\})/g)].map((match) => match[1]).sort();
for (const locale of ["en", "es", "fr", "pt", "de", "it"]) {
  test(`${locale} catalog preserves every message, ICU argument, and rich link`, async () => {
    const source = leaves(await readCatalog("en"));
    const messages = await readCatalog(locale);
    const translated = leaves(messages);
    assert.deepEqual(Object.keys(translated), Object.keys(source));
    const t = createTranslator({
      locale,
      messages,
      onError(error) {
        throw error;
      },
    });
    for (const [key, message] of Object.entries(translated)) {
      assert.ok(message.trim(), key);
      assert.deepEqual(
        parameters(message),
        parameters(source[key]),
        `${locale} ${key}`,
      );
      for (const count of [0, 1, 2, 1.5]) {
        const values = Object.fromEntries(
          parameters(message).map((name) => [
            name,
            name === "date" ? "2026-11-03" : count,
          ]),
        );
        const text = t.rich(key, { ...values, document: (chunks) => chunks });
        assert.equal(typeof text, "string", `${locale} ${key}`);
        assert.ok(text.length, `${locale} ${key}`);
      }
      if (source[key].includes("<document>"))
        assert.match(message, /<document>[^<]+<\/document>/, key);
    }
  });
}

test('en catalog uses consistent "log in" / "log out" terminology outside Legal.documents', async () => {
  const en = await readCatalog("en");
  const violations = nonLegalLeaves(en)
    .filter(([, message]) =>
      /\bsign(?:s|ed|ing)?[\s-](?:in|out)\b/i.test(message),
    )
    .map(([key, message]) => `${key}: ${message}`);
  assert.deepEqual(violations, []);
});

test('en catalog uses sentence case for "track" outside Legal.documents', async () => {
  const en = await readCatalog("en");
  const violations = nonLegalLeaves(en)
    .filter(
      ([, message]) =>
        findMidSentenceCapitalized(message, /\bTracks?\b/g).length > 0,
    )
    .map(([key, message]) => `${key}: ${message}`);
  assert.deepEqual(violations, []);
});

for (const [locale, pattern] of [
  ["es", /\b(?:Tracks?|Recorridos?|Rutas?)\b/g],
  ["fr", /\b(?:Tracks?|Traces?)\b/g],
  ["pt", /\b(?:Tracks?|Percursos?|Trilhas?)\b/g],
  ["it", /\b(?:Tracks?|Traccia|Tracce)\b/g],
]) {
  test(`${locale} catalog uses sentence case for track nouns outside Legal.documents`, async () => {
    const messages = await readCatalog(locale);
    const violations = nonLegalLeaves(messages)
      .filter(
        ([, message]) =>
          findMidSentenceCapitalized(message, pattern).length > 0,
      )
      .map(([key, message]) => `${key}: ${message}`);
    assert.deepEqual(violations, []);
  });
}

test("pt catalog uses European Portuguese session, character, and tag terminology outside Legal.documents", async () => {
  const pt = await readCatalog("pt");
  const violations = nonLegalLeaves(pt)
    .filter(([, message]) =>
      /\b(?:login|logad\w*|desconectad\w*|conectad\w*)\b/i.test(message),
    )
    .map(([key, message]) => `${key}: ${message}`);
  assert.deepEqual(violations, []);
  assert.equal(pt.Auth.login, "Iniciar sessão");
  assert.equal(pt.Auth.logout, "Terminar sessão");
  assert.equal(pt.Auth.loggingOut, "A terminar sessão…");
  assert.equal(pt.Auth.pending, "A iniciar sessão…");
  assert.match(pt.InputCounter.characters.approaching, /carácter/);
  assert.doesNotMatch(pt.InputCounter.characters.approaching, /caráter/);
  assert.match(pt.InputCounter.characters.exceeded, /carácter/);
  assert.doesNotMatch(pt.InputCounter.characters.exceeded, /caráter/);
  assert.doesNotMatch(pt.Tracks.tagHint, /\btags?\b/i);
  assert.match(pt.Tracks.tagHint, /\betiquetas\b/i);
  assert.match(pt.Tracks.tagHint, /\betiqueta\b/i);
});

test("de catalog avoids lowercase standalone track nouns outside Legal.documents", async () => {
  const de = await readCatalog("de");
  const violations = nonLegalLeaves(de)
    .filter(([, message]) => /(?<!\{)\btracks?\b/.test(message))
    .map(([key, message]) => `${key}: ${message}`);
  assert.deepEqual(violations, []);
});

test('it catalog avoids "Effettua ... l\'accesso" outside Legal.documents', async () => {
  const it = await readCatalog("it");
  const violations = nonLegalLeaves(it)
    .filter(([, message]) => /\bEffettua\b[^.!?]*l['’]accesso\b/i.test(message))
    .map(([key, message]) => `${key}: ${message}`);
  assert.deepEqual(violations, []);
});

test("fr, de, and it catalogs keep harmonized auth and track copy outside Legal.documents", async () => {
  const [fr, de, it] = await Promise.all([
    readCatalog("fr"),
    readCatalog("de"),
    readCatalog("it"),
  ]);
  assert.equal(fr.AccountEmails.ui.backLogin, "Retour à la connexion");
  assert.match(de.Following.unauthorized, /^Melden Sie sich\b/);
  assert.doesNotMatch(de.Tracks.preview.titles, /Titeltitel/);
  assert.equal(de.Tracks.preview.titles, "Generierte Track-Titel");
  assert.equal(
    it.AccountEmails.ui.unauthorized,
    "Accedi di nuovo per continuare.",
  );
  assert.equal(it.Lists.errors.unauthorized, "Accedi di nuovo.");
  assert.doesNotMatch(it.Tracks.publicWarning, /utenti registrati/i);
});
