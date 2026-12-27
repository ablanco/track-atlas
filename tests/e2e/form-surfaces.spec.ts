import { createHash, randomBytes, randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import type { BrowserContext, Locator } from "@playwright/test";
import { Pool } from "pg";
import sharp from "sharp";
import { locales } from "../../i18n/locales";
import { acceptFixtureDocuments } from "../helpers/legal-evidence";
import { stubBasemap } from "../helpers/map";
import {
  expect,
  expectColor,
  expectTheme,
  selectTheme,
  test,
} from "./fixtures";

loadEnvConfig(process.cwd(), true);

const LIGHT_CARD = "#ffffff";
const LIGHT_MUTED_HOVER = "color-mix(in oklab, #e7efea 50%, transparent)";
const LIGHT_PRIMARY = "#073b53";
const LIGHT_INPUT_BORDER = "#779294";
const LIGHT_RING = "#137b69";
const LIGHT_DESTRUCTIVE = "oklch(0.577 0.245 27.325)";

const DARK_CARD = "#0d2e3b";
const DARK_INPUT_SURFACE = "color-mix(in oklab, #5b858b 30%, transparent)";
const DARK_INPUT_HOVER = "color-mix(in oklab, #5b858b 50%, transparent)";
const DARK_PRIMARY = "#a9e7d3";
const DARK_INPUT_BORDER = "#5b858b";
const TRANSPARENT = "rgba(0, 0, 0, 0)";

let pool: Pool;
const createdUsers = new Set<string>();

test.beforeAll(() => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
});

test.afterAll(async () => {
  await pool.end();
});

test.afterEach(async () => {
  if (createdUsers.size === 0) return;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const id of createdUsers) {
      await client.query("DELETE FROM stored_files WHERE owner_id = $1", [id]);
      await client.query("DELETE FROM users WHERE id = $1", [id]);
    }
    await client.query("COMMIT");
    createdUsers.clear();
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

async function signInSyntheticUser(context: BrowserContext, baseURL: string) {
  const token = randomBytes(32).toString("base64url");
  const {
    rows: [user],
  } = await pool.query(
    "INSERT INTO users(first_name, last_name, email, password_hash, date_of_birth, email_confirmed) VALUES('Ada', 'Lovelace', $1, 'synthetic', '1990-05-15', true) RETURNING id",
    [`form-surfaces-${randomUUID()}@example.test`],
  );
  createdUsers.add(user.id);
  await acceptFixtureDocuments(pool, user.id);
  await pool.query(
    "INSERT INTO sessions(user_id, token_hash, expires_at) VALUES($1, $2, clock_timestamp() + interval '1 hour')",
    [user.id, createHash("sha256").update(token).digest("hex")],
  );
  await context.addCookies([
    {
      name: "track_atlas_session",
      value: token,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return user.id as string;
}

async function expectFileButtonDivider(
  locator: Locator,
  expectedBorderColor: string,
) {
  await expect
    .poll(() =>
      locator.evaluate((element, expected) => {
        const button = getComputedStyle(element, "::file-selector-button");
        const context = document.createElement("canvas").getContext("2d")!;
        const normalize = (color: string) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          return Array.from(context.getImageData(0, 0, 1, 1).data).join(",");
        };
        return {
          borderRightWidth: button.borderRightWidth,
          borderRightStyle: button.borderRightStyle,
          borderColorMatches:
            normalize(button.borderRightColor) === normalize(expected),
          backgroundMatchesTransparent:
            normalize(button.backgroundColor) === normalize("rgba(0, 0, 0, 0)"),
        };
      }, expectedBorderColor),
    )
    .toEqual({
      borderRightWidth: "1px",
      borderRightStyle: "solid",
      borderColorMatches: true,
      backgroundMatchesTransparent: true,
    });
}

test("signup and footer controls use white light surfaces, transparent InputGroup inputs, and preserved dark/hover/focus states", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en/signup");
  await expectTheme(page, "light");

  const firstName = page.locator('main input[name="firstName"]');
  const passwordInput = page.locator('main input[name="password"]');
  const passwordGroup = passwordInput.locator(
    'xpath=ancestor::*[@data-slot="input-group"][1]',
  );
  const passwordAddon = passwordGroup.locator(
    '[data-slot="input-group-addon"]',
  );
  const footerSelect = page
    .getByRole("contentinfo")
    .locator('[data-slot="select-trigger"]');

  await expectColor(firstName, "background-color", LIGHT_CARD);
  await expectColor(passwordGroup, "background-color", LIGHT_CARD);
  await expectColor(passwordInput, "background-color", TRANSPARENT);
  await expectColor(passwordAddon, "background-color", TRANSPARENT);
  await expectColor(footerSelect, "background-color", LIGHT_CARD);

  // Focus-visible ring on Input
  await firstName.focus();
  await expect(firstName).toBeFocused();
  await expectColor(firstName, "border-top-color", LIGHT_RING);
  await expect(firstName).not.toHaveCSS("box-shadow", "none");

  // Focus-visible ring on InputGroup when inner control receives keyboard focus
  const dobInput = page.locator('main input[name="dateOfBirth"]');
  await dobInput.focus();
  await page.keyboard.press("Tab");
  await expect(passwordInput).toBeFocused();
  await expectColor(passwordGroup, "border-top-color", LIGHT_RING);
  await expect(passwordGroup).not.toHaveCSS("box-shadow", "none");

  // Hover state on SelectTrigger in light mode
  await footerSelect.hover();
  await expectColor(footerSelect, "background-color", LIGHT_MUTED_HOVER);
  await page.mouse.move(0, 0);
  await expectColor(footerSelect, "background-color", LIGHT_CARD);

  // Switch to dark mode and verify dark:bg-input/30 and dark:hover:bg-input/50 are preserved
  await selectTheme(page, "dark");
  await expectColor(firstName, "background-color", DARK_INPUT_SURFACE);
  await expectColor(passwordGroup, "background-color", DARK_INPUT_SURFACE);
  await expectColor(passwordInput, "background-color", TRANSPARENT);
  await expectColor(passwordAddon, "background-color", TRANSPARENT);
  await expectColor(footerSelect, "background-color", DARK_INPUT_SURFACE);

  await footerSelect.hover();
  await expectColor(footerSelect, "background-color", DARK_INPUT_HOVER);
  await page.mouse.move(0, 0);
  await expectColor(footerSelect, "background-color", DARK_INPUT_SURFACE);
});

test("settings controls preserve white light surfaces, SelectTrigger hover/focus, disabled states, and file divider", async ({
  context,
  page,
  baseURL,
}) => {
  await signInSyntheticUser(context, baseURL!);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en/settings");
  await expectTheme(page, "light");

  const firstName = page.locator('main input[name="firstName"]');
  const dobInput = page.locator('main input[type="date"]');
  const emailInput = page.locator('main input[type="email"]');
  const emailGroup = emailInput.locator(
    'xpath=ancestor::*[@data-slot="input-group"][1]',
  );
  const avatarInput = page.locator('main input[type="file"]');
  const preferenceSelect = page
    .locator('main [data-slot="select-trigger"]')
    .first();

  await expect(preferenceSelect).toBeVisible();

  await expectColor(firstName, "background-color", LIGHT_CARD);
  await expectColor(dobInput, "background-color", LIGHT_CARD);
  await expect(dobInput).toBeDisabled();
  await expect(dobInput).toHaveCSS("opacity", "0.5");
  await expect(dobInput).toHaveCSS("cursor", "not-allowed");
  await expect(dobInput).toHaveCSS("pointer-events", "none");

  await expectColor(emailGroup, "background-color", LIGHT_CARD);
  await expectColor(emailInput, "background-color", TRANSPARENT);
  await expect(emailInput).toBeDisabled();
  await expect(emailInput).toHaveCSS("opacity", "0.5");
  await expect(emailInput).toHaveCSS("cursor", "not-allowed");

  await expectColor(avatarInput, "background-color", LIGHT_CARD);
  await expect(avatarInput).toHaveCSS("cursor", "pointer");
  await expectFileButtonDivider(avatarInput, LIGHT_INPUT_BORDER);

  await expectColor(preferenceSelect, "background-color", LIGHT_CARD);
  await preferenceSelect.hover();
  await expectColor(preferenceSelect, "background-color", LIGHT_MUTED_HOVER);
  await page.mouse.move(0, 0);
  await expectColor(preferenceSelect, "background-color", LIGHT_CARD);

  // Keyboard focus-visible on SelectTrigger
  const discussionSwitch = page.locator('main [data-slot="switch"]').first();
  await discussionSwitch.focus();
  await page.keyboard.press("Tab");
  await expect(preferenceSelect).toBeFocused();
  await expectColor(preferenceSelect, "border-top-color", LIGHT_RING);
  await expect(preferenceSelect).not.toHaveCSS("box-shadow", "none");

  // Dark mode retains dark:bg-input/30 and dark:hover:bg-input/50
  await selectTheme(page, "dark");
  await expectColor(firstName, "background-color", DARK_INPUT_SURFACE);
  await expectColor(dobInput, "background-color", DARK_INPUT_SURFACE);
  await expectColor(emailGroup, "background-color", DARK_INPUT_SURFACE);
  await expectColor(emailInput, "background-color", TRANSPARENT);
  await expectColor(avatarInput, "background-color", DARK_INPUT_SURFACE);
  await expectFileButtonDivider(avatarInput, DARK_INPUT_BORDER);
  await expectColor(preferenceSelect, "background-color", DARK_INPUT_SURFACE);

  await preferenceSelect.hover();
  await expectColor(preferenceSelect, "background-color", DARK_INPUT_HOVER);
});

test("upload form Input, Textarea, file input, and RadioGroupItem preserve light/dark surfaces, checked, focus, and aria-invalid states", async ({
  context,
  page,
  baseURL,
}) => {
  await signInSyntheticUser(context, baseURL!);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en/tracks/upload");
  await expectTheme(page, "light");

  const nameInput = page.locator("#track-name");
  const descriptionTextarea = page.locator("#track-description");
  const fileInput = page.locator("#track-file");
  const privateRadio = page.getByRole("radio", {
    name: "Private",
    exact: true,
  });
  const publicRadio = page.getByRole("radio", { name: "Public", exact: true });
  const difficultyOne = page.getByRole("radio", { name: "1", exact: true });
  const difficultyTwo = page.getByRole("radio", { name: "2", exact: true });

  await expect(nameInput).toBeEnabled();

  // Light mode resting surfaces
  await expectColor(nameInput, "background-color", LIGHT_CARD);
  await expectColor(descriptionTextarea, "background-color", LIGHT_CARD);
  await expectColor(fileInput, "background-color", LIGHT_CARD);
  await expectFileButtonDivider(fileInput, LIGHT_INPUT_BORDER);

  // RadioGroupItem light mode unchecked (#ffffff) vs checked (primary)
  await expect(privateRadio).toHaveAttribute("data-checked", "");
  await expect(publicRadio).not.toHaveAttribute("data-checked", "");
  await expectColor(privateRadio, "background-color", LIGHT_PRIMARY);
  await expectColor(publicRadio, "background-color", LIGHT_CARD);

  await expectColor(difficultyOne, "background-color", LIGHT_CARD);
  await expectColor(difficultyTwo, "background-color", LIGHT_CARD);

  // Focus-visible on Textarea
  await descriptionTextarea.focus();
  await expect(descriptionTextarea).toBeFocused();
  await expectColor(descriptionTextarea, "border-top-color", LIGHT_RING);
  await expect(descriptionTextarea).not.toHaveCSS("box-shadow", "none");

  // Trigger aria-invalid on Input (#track-tags), Textarea (#track-description), and unchecked RadioGroupItem
  const tagInput = page.locator("#track-tags");
  await tagInput.locator("..").getByRole("button").click();
  await expect(tagInput).toHaveAttribute("aria-invalid", "true");
  await page.locator("h1").click();
  await expectColor(tagInput, "background-color", LIGHT_CARD);
  await expectColor(tagInput, "border-top-color", LIGHT_DESTRUCTIVE);
  await expect(tagInput).not.toHaveCSS("box-shadow", "none");

  await nameInput.fill("Surface Check");
  await fileInput.setInputFiles({
    name: "surface-check.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(
      '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="test"><trk><trkseg><trkpt lat="40" lon="-3"/><trkpt lat="40.001" lon="-3.001"/></trkseg></trk></gpx>',
    ),
  });
  const submitButton = page.locator('main form button[type="submit"]');
  await expect(submitButton).toBeEnabled();
  await submitButton.click();
  await expect(descriptionTextarea).toHaveAttribute("aria-invalid", "true");
  await expect(difficultyTwo).toHaveAttribute("aria-invalid", "true");

  await page.locator("h1").click();
  await expectColor(descriptionTextarea, "background-color", LIGHT_CARD);
  await expectColor(descriptionTextarea, "border-top-color", LIGHT_DESTRUCTIVE);
  await expect(descriptionTextarea).not.toHaveCSS("box-shadow", "none");
  await expectColor(difficultyTwo, "background-color", LIGHT_CARD);
  await expectColor(difficultyTwo, "border-top-color", LIGHT_DESTRUCTIVE);

  // Checking a RadioGroupItem transitions it from bg-card to data-checked:bg-primary
  await difficultyOne.click();
  await expect(difficultyOne).toHaveAttribute("data-checked", "");
  await expectColor(difficultyOne, "background-color", LIGHT_PRIMARY);
  await expectColor(difficultyTwo, "background-color", LIGHT_CARD);

  // Reload in dark mode and verify all dark surfaces and checked/unchecked RadioGroupItem
  await selectTheme(page, "dark");
  await page.reload();
  await expectTheme(page, "dark");
  await expect(nameInput).toBeEnabled();

  await expectColor(nameInput, "background-color", DARK_INPUT_SURFACE);
  await expectColor(
    descriptionTextarea,
    "background-color",
    DARK_INPUT_SURFACE,
  );
  await expectColor(fileInput, "background-color", DARK_INPUT_SURFACE);
  await expectFileButtonDivider(fileInput, DARK_INPUT_BORDER);

  await expect(privateRadio).toHaveAttribute("data-checked", "");
  await expectColor(privateRadio, "background-color", DARK_PRIMARY);
  await expectColor(publicRadio, "background-color", DARK_INPUT_SURFACE);

  await expectColor(difficultyOne, "background-color", DARK_INPUT_SURFACE);
  await difficultyOne.click();
  await expectColor(difficultyOne, "background-color", DARK_PRIMARY);
  await expectColor(difficultyTwo, "background-color", DARK_INPUT_SURFACE);
});

test("all 6 locales render signup controls and footer LanguageSelect with light/dark surfaces and zero hydration errors", async ({
  page,
}) => {
  for (const locale of locales) {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`/${locale}/signup`);
    await expectTheme(page, "light");

    const firstName = page.locator('main input[name="firstName"]');
    const passwordInput = page.locator('main input[name="password"]');
    const passwordGroup = passwordInput.locator(
      'xpath=ancestor::*[@data-slot="input-group"][1]',
    );
    const footerSelect = page
      .getByRole("contentinfo")
      .locator('[data-slot="select-trigger"]');

    await expectColor(firstName, "background-color", LIGHT_CARD);
    await expectColor(firstName, "border-top-color", LIGHT_INPUT_BORDER);
    await expectColor(passwordGroup, "background-color", LIGHT_CARD);
    await expectColor(passwordInput, "background-color", TRANSPARENT);
    await expectColor(footerSelect, "background-color", LIGHT_CARD);
    await expectColor(footerSelect, "border-top-color", LIGHT_INPUT_BORDER);

    await selectTheme(page, "dark");
    await expectColor(firstName, "background-color", DARK_INPUT_SURFACE);
    await expectColor(firstName, "border-top-color", DARK_INPUT_BORDER);
    await expectColor(passwordGroup, "background-color", DARK_INPUT_SURFACE);
    await expectColor(passwordInput, "background-color", TRANSPARENT);
    await expectColor(footerSelect, "background-color", DARK_INPUT_SURFACE);
    await expectColor(footerSelect, "border-top-color", DARK_INPUT_BORDER);

    await selectTheme(page, "light");
  }

  // Homepage footer uses bg-card (#ffffff); LanguageSelect stays clearly bounded
  await page.goto("/en");
  await expectTheme(page, "light");
  const homeFooter = page.getByRole("contentinfo");
  const homeSelect = homeFooter.locator('[data-slot="select-trigger"]');
  await expectColor(homeFooter, "background-color", LIGHT_CARD);
  await expectColor(homeSelect, "background-color", LIGHT_CARD);
  await expect(homeSelect).toHaveCSS("border-top-width", "1px");
  await expectColor(homeSelect, "border-top-color", LIGHT_INPUT_BORDER);
  await expect(homeSelect).not.toHaveCSS("box-shadow", "none");

  await selectTheme(page, "dark");
  await expectColor(homeSelect, "background-color", DARK_INPUT_SURFACE);
  await expectColor(homeSelect, "border-top-color", DARK_INPUT_BORDER);
});

test("nested bg-card photo picker caption Input remains clearly bounded in light and dark modes", async ({
  context,
  page,
  baseURL,
}) => {
  await signInSyntheticUser(context, baseURL!);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en/tracks/upload");
  await expectTheme(page, "light");

  const image = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "#2e7d32" },
  })
    .jpeg()
    .toBuffer();

  const photoRegion = page.getByRole("region", { name: "Photos", exact: true });
  await photoRegion.locator('input[type="file"][multiple]').setInputFiles({
    name: "trail-view.jpg",
    mimeType: "image/jpeg",
    buffer: image,
  });

  const stagedCard = photoRegion.locator("ol > li").first();
  const captionInput = stagedCard.getByLabel("Caption", { exact: true });
  await expect(captionInput).toBeVisible();
  // Wait for background staging upload to settle so teardown sees a clean state.
  await expect(stagedCard.locator('[role="status"]')).toHaveCount(0);

  await expectColor(stagedCard, "background-color", LIGHT_CARD);
  await expectColor(captionInput, "background-color", LIGHT_CARD);
  await expect(captionInput).toHaveCSS("border-top-width", "1px");
  await expect(captionInput).toHaveCSS("border-top-style", "solid");
  await expectColor(captionInput, "border-top-color", LIGHT_INPUT_BORDER);
  await expect(captionInput).not.toHaveCSS("box-shadow", "none");

  const restingShadow = await captionInput.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  await captionInput.focus();
  await expect(captionInput).toBeFocused();
  await expectColor(captionInput, "border-top-color", LIGHT_RING);
  await expect
    .poll(() =>
      captionInput.evaluate((element) => getComputedStyle(element).boxShadow),
    )
    .not.toBe(restingShadow);
  await captionInput.blur();

  await selectTheme(page, "dark");
  await expectColor(stagedCard, "background-color", DARK_CARD);
  await expectColor(captionInput, "background-color", DARK_INPUT_SURFACE);
  await expectColor(captionInput, "border-top-color", DARK_INPUT_BORDER);
});

test("explorer search Input and activity SelectTrigger use white light surfaces and preserved dark/hover/focus states", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await stubBasemap(page);
  await page.goto("/en/tracks");
  await expectTheme(page, "light");

  const searchInput = page.locator('search input[type="search"]');
  const activityTrigger = page
    .locator('search [data-slot="select-trigger"]')
    .first();

  await expect(searchInput).toBeEnabled();
  await expect(activityTrigger).toBeVisible();

  await expectColor(searchInput, "background-color", LIGHT_CARD);
  await expect(searchInput).toHaveCSS("border-top-width", "1px");
  await expectColor(searchInput, "border-top-color", LIGHT_INPUT_BORDER);
  await expect(searchInput).not.toHaveCSS("box-shadow", "none");

  await expectColor(activityTrigger, "background-color", LIGHT_CARD);
  await expect(activityTrigger).toHaveCSS("border-top-width", "1px");
  await expectColor(activityTrigger, "border-top-color", LIGHT_INPUT_BORDER);
  await expect(activityTrigger).not.toHaveCSS("box-shadow", "none");

  // Hover state on activity SelectTrigger
  await activityTrigger.hover();
  await expectColor(activityTrigger, "background-color", LIGHT_MUTED_HOVER);
  await page.mouse.move(0, 0);
  await expectColor(activityTrigger, "background-color", LIGHT_CARD);

  // Focus-visible on search Input and keyboard Tab to activity SelectTrigger
  const searchRestingShadow = await searchInput.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  await searchInput.focus();
  await expect(searchInput).toBeFocused();
  await expectColor(searchInput, "border-top-color", LIGHT_RING);
  await expect
    .poll(() =>
      searchInput.evaluate((element) => getComputedStyle(element).boxShadow),
    )
    .not.toBe(searchRestingShadow);

  const selectRestingShadow = await activityTrigger.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  await page.keyboard.press("Tab");
  await expect(activityTrigger).toBeFocused();
  await expectColor(activityTrigger, "border-top-color", LIGHT_RING);
  await expect
    .poll(() =>
      activityTrigger.evaluate(
        (element) => getComputedStyle(element).boxShadow,
      ),
    )
    .not.toBe(selectRestingShadow);
  await activityTrigger.blur();

  // Dark mode via system color scheme (explorer hides PageFooter)
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "dark");
  await expectColor(searchInput, "background-color", DARK_INPUT_SURFACE);
  await expectColor(searchInput, "border-top-color", DARK_INPUT_BORDER);
  await expectColor(activityTrigger, "background-color", DARK_INPUT_SURFACE);
  await expectColor(activityTrigger, "border-top-color", DARK_INPUT_BORDER);

  await activityTrigger.hover();
  await expectColor(activityTrigger, "background-color", DARK_INPUT_HOVER);
});
