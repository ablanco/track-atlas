import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { locales } from "../../i18n/locales";
import { expect, expectTheme, test } from "./fixtures";

type HeaderMessages = {
  Navigation: { home: string; explore: string };
  Auth: { login: string; title: string };
};

const mobileWidths = [320, 360, 375, 390, 430] as const;
const desktopWidths = [640, 1280] as const;

async function readMessages(locale: string): Promise<HeaderMessages> {
  return JSON.parse(await readFile(`messages/${locale}.json`, "utf8"));
}

async function boxOf(locator: Locator, label: string) {
  await expect(locator, `${label} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box, `${label} should have a bounding box`).not.toBeNull();
  return box!;
}

async function assertSingleRowHeader(
  page: Page,
  locale: string,
  messages: HeaderMessages,
  width: number,
  mode: "mobile" | "desktop",
) {
  await page.setViewportSize({ width, height: 800 });

  const header = page.getByRole("banner");
  const brand = header.getByRole("link", {
    name: messages.Navigation.home,
    exact: true,
  });
  const explore = header.getByRole("link", {
    name: messages.Navigation.explore,
    exact: true,
  });
  const login = header.getByRole("button", {
    name: messages.Auth.login,
    exact: true,
  });

  await expect(login).toBeEnabled();
  await expect(explore).toHaveAttribute("href", `/${locale}/tracks`);
  expect(await explore.getAttribute("title")).toBeNull();
  expect(await login.getAttribute("title")).toBeNull();

  const headerBox = await boxOf(header, "header");
  const brandBox = await boxOf(brand, "brand link");
  const exploreBox = await boxOf(explore, "explore link");
  const loginBox = await boxOf(login, "login button");

  // No horizontal overflow and all header items stay within viewport bounds.
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `document should not overflow horizontally at ${width}px`,
  ).toBeLessThanOrEqual(overflow.innerWidth);

  for (const [name, box] of [
    ["brand", brandBox],
    ["explore", exploreBox],
    ["login", loginBox],
  ] as const) {
    expect(box.x, `${name} left edge at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(
      box.x + box.width,
      `${name} right edge at ${width}px`,
    ).toBeLessThanOrEqual(width + 0.5);
  }

  // Strict single-row alignment: brand on the left, explore and login on the right.
  const centerY = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(
    Math.abs(centerY(exploreBox) - centerY(brandBox)),
    `explore link should share the brand row at ${width}px`,
  ).toBeLessThanOrEqual(8);
  expect(
    Math.abs(centerY(loginBox) - centerY(brandBox)),
    `login button should share the brand row at ${width}px`,
  ).toBeLessThanOrEqual(8);
  expect(
    exploreBox.y,
    `explore link should not wrap below brand at ${width}px`,
  ).toBeLessThan(brandBox.y + brandBox.height);
  expect(
    loginBox.y,
    `login button should not wrap below brand at ${width}px`,
  ).toBeLessThan(brandBox.y + brandBox.height);

  // Left-to-right order without overlap.
  expect(brandBox.x + brandBox.width).toBeLessThanOrEqual(exploreBox.x + 0.5);
  expect(exploreBox.x + exploreBox.width).toBeLessThanOrEqual(loginBox.x + 0.5);

  // Brand text stays single-line and header stays single-row height.
  expect(brandBox.height).toBeLessThanOrEqual(56);
  expect(headerBox.height).toBeLessThanOrEqual(mode === "mobile" ? 80 : 104);

  // Touch targets remain at least 44px.
  expect(exploreBox.width).toBeGreaterThanOrEqual(44);
  expect(exploreBox.height).toBeGreaterThanOrEqual(44);
  expect(loginBox.width).toBeGreaterThanOrEqual(44);
  expect(loginBox.height).toBeGreaterThanOrEqual(44);

  const exploreLabel = explore.locator("span");
  const exploreIcon = explore.locator("svg");
  const loginIcon = login.locator("svg");

  await expect(exploreIcon).toBeVisible();
  if (mode === "mobile") {
    const exploreLabelBox = await exploreLabel.boundingBox();
    expect(exploreLabelBox?.width ?? 0).toBeLessThanOrEqual(1);
    await expect(loginIcon).toBeVisible();
    const loginLabel = login.locator("span");
    const loginLabelBox = await loginLabel.boundingBox();
    expect(loginLabelBox?.width ?? 0).toBeLessThanOrEqual(1);
  } else {
    const exploreLabelBox = await boxOf(exploreLabel, "desktop explore label");
    expect(exploreLabelBox.width).toBeGreaterThan(20);
    // Desktop login trigger stays visually unchanged (text label, no icon).
    await expect(loginIcon).toBeHidden();
    const loginLabel = login.locator("span");
    const loginLabelBox = await boxOf(loginLabel, "desktop login label");
    expect(loginLabelBox.width).toBeGreaterThan(20);
  }
}

async function assertLoginDialogOpens(page: Page, messages: HeaderMessages) {
  const login = page.getByRole("banner").getByRole("button", {
    name: messages.Auth.login,
    exact: true,
  });
  await login.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: messages.Auth.title }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(login).toBeFocused();
}

for (const locale of locales) {
  for (const theme of ["light", "dark"] as const) {
    test(`${locale} ${theme}: guest header stays single-row on mobile and unchanged on desktop`, async ({
      page,
    }) => {
      const messages = await readMessages(locale);
      await page.emulateMedia({ colorScheme: theme });

      // Homepage (navy header)
      await page.setViewportSize({ width: 390, height: 800 });
      await page.goto(`/${locale}`);
      await expectTheme(page, theme);

      for (const width of mobileWidths) {
        await assertSingleRowHeader(page, locale, messages, width, "mobile");
      }
      await page.setViewportSize({ width: 320, height: 800 });
      await assertLoginDialogOpens(page, messages);

      for (const width of desktopWidths) {
        await assertSingleRowHeader(page, locale, messages, width, "desktop");
      }
      await assertLoginDialogOpens(page, messages);

      // Interior route (standard surface header)
      await page.setViewportSize({ width: 390, height: 800 });
      await page.goto(`/${locale}/signup`);
      await expectTheme(page, theme);

      for (const width of mobileWidths) {
        await assertSingleRowHeader(page, locale, messages, width, "mobile");
      }
      await page.setViewportSize({ width: 320, height: 800 });
      await assertLoginDialogOpens(page, messages);

      for (const width of desktopWidths) {
        await assertSingleRowHeader(page, locale, messages, width, "desktop");
      }
    });
  }
}
