import { createHash, randomBytes, randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import type { BrowserContext, Locator } from "@playwright/test";
import { Pool } from "pg";
import sharp from "sharp";
import { locales } from "../../i18n/locales";
import {
  FORM_SURFACE_COLORS,
  expectFocusRing,
  expectInvalidRing,
  expectRingDelta,
  readBoxShadow,
} from "../helpers/form-surface-assertions";
import { acceptFixtureDocuments } from "../helpers/legal-evidence";
import { stubBasemap } from "../helpers/map";
import { cleanupTrackOwners } from "../helpers/track-fixture-cleanup";
import {
  expect,
  expectColor,
  expectTheme,
  selectTheme,
  test,
} from "./fixtures";

loadEnvConfig(process.cwd(), true);

const { light, dark, transparent } = FORM_SURFACE_COLORS;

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
  try {
    await cleanupTrackOwners(pool, createdUsers);
  } finally {
    createdUsers.clear();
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
      locator.evaluate((element) => {
        const button = getComputedStyle(element, "::file-selector-button");
        return {
          borderRightWidth: button.borderRightWidth,
          borderRightStyle: button.borderRightStyle,
        };
      }),
    )
    .toEqual({
      borderRightWidth: "1px",
      borderRightStyle: "solid",
    });
  await expectColor(
    locator,
    "border-right-color",
    expectedBorderColor,
    "::file-selector-button",
  );
  await expectColor(
    locator,
    "background-color",
    transparent,
    "::file-selector-button",
  );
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

  await expectColor(firstName, "background-color", light.card);
  await expectColor(passwordGroup, "background-color", light.card);
  await expectColor(passwordInput, "background-color", transparent);
  await expectColor(passwordAddon, "background-color", transparent);
  await expectColor(footerSelect, "background-color", light.card);

  // Focus-visible ring on Input
  await expectFocusRing(firstName);

  // Focus-visible ring on InputGroup when inner control receives keyboard focus
  const dobInput = page.locator('main input[name="dateOfBirth"]');
  await expectFocusRing(passwordGroup, {
    focusTarget: passwordInput,
    trigger: async () => {
      await dobInput.focus();
      await page.keyboard.press("Tab");
    },
  });

  // Hover state on SelectTrigger in light mode
  await footerSelect.hover();
  await expectColor(footerSelect, "background-color", light.hover);
  await page.mouse.move(0, 0);
  await expectColor(footerSelect, "background-color", light.card);

  // Switch to dark mode and verify dark:bg-input/30 and dark:hover:bg-input/50 are preserved
  await selectTheme(page, "dark");
  await expectColor(firstName, "background-color", dark.inputSurface);
  await expectColor(passwordGroup, "background-color", dark.inputSurface);
  await expectColor(passwordInput, "background-color", transparent);
  await expectColor(passwordAddon, "background-color", transparent);
  await expectColor(footerSelect, "background-color", dark.inputSurface);

  await footerSelect.hover();
  await expectColor(footerSelect, "background-color", dark.hover);
  await page.mouse.move(0, 0);
  await expectColor(footerSelect, "background-color", dark.inputSurface);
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

  await expectColor(firstName, "background-color", light.card);
  await expectColor(dobInput, "background-color", light.card);
  await expect(dobInput).toBeDisabled();
  await expect(dobInput).toHaveCSS("opacity", "0.5");
  await expect(dobInput).toHaveCSS("cursor", "not-allowed");
  await expect(dobInput).toHaveCSS("pointer-events", "none");

  await expectColor(emailGroup, "background-color", light.card);
  await expectColor(emailInput, "background-color", transparent);
  await expect(emailInput).toBeDisabled();
  await expect(emailInput).toHaveCSS("opacity", "0.5");
  await expect(emailInput).toHaveCSS("cursor", "not-allowed");

  await expectColor(avatarInput, "background-color", light.card);
  await expect(avatarInput).toHaveCSS("cursor", "pointer");
  await expectFileButtonDivider(avatarInput, light.inputBorder);

  await expectColor(preferenceSelect, "background-color", light.card);
  await preferenceSelect.hover();
  await expectColor(preferenceSelect, "background-color", light.hover);
  await page.mouse.move(0, 0);
  await expectColor(preferenceSelect, "background-color", light.card);

  // Keyboard focus-visible on SelectTrigger
  const discussionSwitch = page.locator('main [data-slot="switch"]').first();
  await expectFocusRing(preferenceSelect, {
    trigger: async () => {
      await discussionSwitch.focus();
      await page.keyboard.press("Tab");
    },
  });

  // Dark mode retains dark:bg-input/30 and dark:hover:bg-input/50
  await selectTheme(page, "dark");
  await expectColor(firstName, "background-color", dark.inputSurface);
  await expectColor(dobInput, "background-color", dark.inputSurface);
  await expectColor(emailGroup, "background-color", dark.inputSurface);
  await expectColor(emailInput, "background-color", transparent);
  await expectColor(avatarInput, "background-color", dark.inputSurface);
  await expectFileButtonDivider(avatarInput, dark.inputBorder);
  await expectColor(preferenceSelect, "background-color", dark.inputSurface);

  await preferenceSelect.hover();
  await expectColor(preferenceSelect, "background-color", dark.hover);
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
  await expectColor(nameInput, "background-color", light.card);
  await expectColor(descriptionTextarea, "background-color", light.card);
  await expectColor(fileInput, "background-color", light.card);
  await expectFileButtonDivider(fileInput, light.inputBorder);

  // RadioGroupItem light mode unchecked (#ffffff) vs checked (primary)
  await expect(privateRadio).toHaveAttribute("data-checked", "");
  await expect(publicRadio).not.toHaveAttribute("data-checked", "");
  await expectColor(privateRadio, "background-color", light.primary);
  await expectColor(publicRadio, "background-color", light.card);

  await expectColor(difficultyOne, "background-color", light.card);
  await expectColor(difficultyTwo, "background-color", light.card);

  // Focus-visible on Textarea
  await expectFocusRing(descriptionTextarea, { blurAfter: true });

  // Trigger aria-invalid on Input (#track-tags), Textarea (#track-description), and unchecked RadioGroupItem
  const tagInput = page.locator("#track-tags");
  await expectInvalidRing(tagInput, async () => {
    await tagInput.locator("..").getByRole("button").click();
    await expect(tagInput).toHaveAttribute("aria-invalid", "true");
    await page.locator("h1").click();
  });
  await expectColor(tagInput, "background-color", light.card);

  const difficultyTwoRestingShadow = await readBoxShadow(difficultyTwo);
  await expectInvalidRing(descriptionTextarea, async () => {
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
  });
  await expectColor(descriptionTextarea, "background-color", light.card);
  await expectColor(difficultyTwo, "background-color", light.card);
  await expectRingDelta(
    difficultyTwo,
    difficultyTwoRestingShadow,
    light.destructive,
  );

  // Checking a RadioGroupItem transitions it from bg-card to data-checked:bg-primary
  await difficultyOne.click();
  await expect(difficultyOne).toHaveAttribute("data-checked", "");
  await expectColor(difficultyOne, "background-color", light.primary);
  await expectColor(difficultyTwo, "background-color", light.card);

  // Reload in dark mode and verify all dark surfaces and checked/unchecked RadioGroupItem
  await selectTheme(page, "dark");
  await page.reload();
  await expectTheme(page, "dark");
  await expect(nameInput).toBeEnabled();

  await expectColor(nameInput, "background-color", dark.inputSurface);
  await expectColor(descriptionTextarea, "background-color", dark.inputSurface);
  await expectColor(fileInput, "background-color", dark.inputSurface);
  await expectFileButtonDivider(fileInput, dark.inputBorder);

  await expect(privateRadio).toHaveAttribute("data-checked", "");
  await expectColor(privateRadio, "background-color", dark.primary);
  await expectColor(publicRadio, "background-color", dark.inputSurface);

  await expectColor(difficultyOne, "background-color", dark.inputSurface);
  await difficultyOne.click();
  await expectColor(difficultyOne, "background-color", dark.primary);
  await expectColor(difficultyTwo, "background-color", dark.inputSurface);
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

    await expectColor(firstName, "background-color", light.card);
    await expectColor(firstName, "border-top-color", light.inputBorder);
    await expectColor(passwordGroup, "background-color", light.card);
    await expectColor(passwordInput, "background-color", transparent);
    await expectColor(footerSelect, "background-color", light.card);
    await expectColor(footerSelect, "border-top-color", light.inputBorder);

    await selectTheme(page, "dark");
    await expectColor(firstName, "background-color", dark.inputSurface);
    await expectColor(firstName, "border-top-color", dark.inputBorder);
    await expectColor(passwordGroup, "background-color", dark.inputSurface);
    await expectColor(passwordInput, "background-color", transparent);
    await expectColor(footerSelect, "background-color", dark.inputSurface);
    await expectColor(footerSelect, "border-top-color", dark.inputBorder);

    await selectTheme(page, "light");
  }

  // Homepage footer uses bg-card (#ffffff); LanguageSelect stays clearly bounded
  await page.goto("/en");
  await expectTheme(page, "light");
  const homeFooter = page.getByRole("contentinfo");
  const homeSelect = homeFooter.locator('[data-slot="select-trigger"]');
  await expectColor(homeFooter, "background-color", light.card);
  await expectColor(homeSelect, "background-color", light.card);
  await expect(homeSelect).toHaveCSS("border-top-width", "1px");
  await expectColor(homeSelect, "border-top-color", light.inputBorder);
  await expect(homeSelect).not.toHaveCSS("box-shadow", "none");

  await selectTheme(page, "dark");
  await expectColor(homeSelect, "background-color", dark.inputSurface);
  await expectColor(homeSelect, "border-top-color", dark.inputBorder);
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

  await expectColor(stagedCard, "background-color", light.card);
  await expectColor(captionInput, "background-color", light.card);
  await expect(captionInput).toHaveCSS("border-top-width", "1px");
  await expect(captionInput).toHaveCSS("border-top-style", "solid");
  await expectColor(captionInput, "border-top-color", light.inputBorder);
  await expect(captionInput).not.toHaveCSS("box-shadow", "none");

  await expectFocusRing(captionInput, { blurAfter: true });

  await selectTheme(page, "dark");
  await expectColor(stagedCard, "background-color", dark.card);
  await expectColor(captionInput, "background-color", dark.inputSurface);
  await expectColor(captionInput, "border-top-color", dark.inputBorder);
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

  await expectColor(searchInput, "background-color", light.card);
  await expect(searchInput).toHaveCSS("border-top-width", "1px");
  await expectColor(searchInput, "border-top-color", light.inputBorder);
  await expect(searchInput).not.toHaveCSS("box-shadow", "none");

  await expectColor(activityTrigger, "background-color", light.card);
  await expect(activityTrigger).toHaveCSS("border-top-width", "1px");
  await expectColor(activityTrigger, "border-top-color", light.inputBorder);
  await expect(activityTrigger).not.toHaveCSS("box-shadow", "none");

  // Hover state on activity SelectTrigger
  await activityTrigger.hover();
  await expectColor(activityTrigger, "background-color", light.hover);
  await page.mouse.move(0, 0);
  await expectColor(activityTrigger, "background-color", light.card);

  // Focus-visible on search Input and keyboard Tab to activity SelectTrigger
  await expectFocusRing(searchInput);
  await expectFocusRing(activityTrigger, {
    trigger: () => page.keyboard.press("Tab"),
    blurAfter: true,
  });

  // Dark mode via system color scheme (explorer hides PageFooter)
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "dark");
  await expectColor(searchInput, "background-color", dark.inputSurface);
  await expectColor(searchInput, "border-top-color", dark.inputBorder);
  await expectColor(activityTrigger, "background-color", dark.inputSurface);
  await expectColor(activityTrigger, "border-top-color", dark.inputBorder);

  await activityTrigger.hover();
  await expectColor(activityTrigger, "background-color", dark.hover);
});
