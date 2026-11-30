import { locales } from "../../i18n/locales";
import sharp from "sharp";
import { test, expect, selectTheme } from "./fixtures";
import { loadEnvConfig } from "@next/env";
import { Pool } from "pg";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import type en from "../../messages/en.json";
import { acceptFixtureDocuments } from "../helpers/legal-evidence";
import { cleanupTrackOwners } from "../helpers/track-fixture-cleanup";
import { stubBasemap } from "../helpers/map";
import { solveCaptcha } from "./captcha-helpers";
test("enabled shared controls advertise actions with a pointer", async ({
  page,
}) => {
  await page.goto("/en");
  await selectTheme(page, "light");
  await expect(page.getByRole("contentinfo").getByRole("switch")).toHaveCSS(
    "cursor",
    "pointer",
  );
});

test("portal options retain pointer cursors on their text and icons", async ({
  page,
}) => {
  await page.goto("/en");
  await selectTheme(page, "light");
  await page.getByRole("contentinfo").getByRole("combobox").click();
  const option = page.getByRole("option", { name: "Español", exact: true });
  await expect(option).toHaveCSS("cursor", "pointer");
  await expect(option.locator("*").first()).toHaveCSS("cursor", "pointer");
  await option.evaluate((element) => element.setAttribute("data-disabled", ""));
  await expect(option).not.toHaveCSS("cursor", "pointer");
  await expect(option.locator("*").first()).not.toHaveCSS("cursor", "pointer");
  await option.evaluate((element) =>
    element.setAttribute("data-disabled", "false"),
  );
  await expect(option).toHaveCSS("cursor", "pointer");
});

test("unavailable controls and descendants do not advertise actions and recover on enable", async ({
  page,
}) => {
  await page.goto("/en");
  await selectTheme(page, "light");
  const trigger = page.getByRole("contentinfo").getByRole("combobox");
  // Exercise the DOM state contracts, even when pointer-events suppress hover.
  for (const [attribute, value] of [
    ["aria-disabled", "true"],
    ["data-disabled", ""],
    ["disabled", ""],
  ]) {
    await trigger.evaluate(
      (element, [attribute, value]) => element.setAttribute(attribute, value),
      [attribute, value],
    );
    await expect(trigger).not.toHaveCSS("cursor", "pointer");
    await expect(trigger.locator("svg").first()).not.toHaveCSS(
      "cursor",
      "pointer",
    );
    await trigger.evaluate(
      (element, attribute) => element.removeAttribute(attribute),
      attribute,
    );
    await expect(trigger).toHaveCSS("cursor", "pointer");
  }
});

loadEnvConfig(process.cwd(), true);
const database = new URL(process.env.DATABASE_URL!);
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) ||
  !database.pathname.startsWith("/track_atlas_cursor_")
)
  throw Error(
    "Cursor tests require a task-owned loopback track_atlas_cursor_* database",
  );
test.use({ actionTimeout: 10_000 });
const pool = new Pool({ connectionString: database.href });
test.afterAll(() => pool.end());

// Observe rendered targets, including nested content and portal descendants.
// Native text entry, map canvases, drag handles and resize rails are exceptions.
async function auditCursors(scope: Locator) {
  await expect
    .poll(
      () =>
        scope.evaluate((root) => {
          const targets =
            "a[href],button,summary,select,option,input[type=checkbox],input[type=radio],[role=button],[role=menuitem],[role=option],[role=tab],[role=switch],[role=radio],[role=slider],label";
          const disabled =
            ":disabled,[aria-disabled=true],[data-disabled]:not([data-disabled=false])";
          const failures: string[] = [];
          for (const element of root.querySelectorAll<HTMLElement>(targets)) {
            if (!element.getClientRects().length || element.closest("[inert]"))
              continue;
            if (
              element.matches(
                '[data-slot="sidebar-rail"],[data-slot="drawer-handle"]',
              )
            )
              continue;
            const labelControl =
              element instanceof HTMLLabelElement
                ? (element.control ??
                  document.getElementById(element.htmlFor) ??
                  element.querySelector("input,select,textarea,[role=radio]"))
                : null;
            if (element instanceof HTMLLabelElement && !labelControl) continue;
            const unavailable =
              element.matches(":disabled") ||
              !!element.closest(
                "[aria-disabled=true],[data-disabled]:not([data-disabled=false])",
              ) ||
              !!labelControl?.matches(disabled);
            const cursor = getComputedStyle(element).cursor;
            const name = `${element.tagName} ${element.getAttribute("data-slot") ?? ""} ${element.textContent?.trim().slice(0, 45)}`;
            if (unavailable ? cursor === "pointer" : cursor !== "pointer")
              failures.push(`${name}: ${cursor}`);
            for (const child of element.querySelectorAll<HTMLElement>(
              "svg,span,img,picture",
            )) {
              if (
                child.closest(targets) !== element ||
                !child.getClientRects().length
              )
                continue;
              const nested = getComputedStyle(child).cursor;
              if (unavailable ? nested === "pointer" : nested !== "pointer")
                failures.push(`${name} / ${child.tagName}: ${nested}`);
            }
          }
          return failures;
        }),
      {
        message:
          "Rendered click targets and nested content follow cursor availability",
      },
    )
    .toEqual([]);
}

async function openPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main h1").first()).toBeVisible();
}

for (const locale of locales)
  for (const theme of ["light", "dark"] as const)
    test(`${locale} ${theme} signed-in and administrator cursor audit`, async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const m = JSON.parse(
        await readFile(`messages/${locale}.json`, "utf8"),
      ) as typeof en;
      const origin =
        process.env.E2E_SERVER_MODE === "production"
          ? baseURL!.replace("http:", "https:")
          : baseURL!;
      const id = randomUUID();
      const uploader = randomUUID();
      try {
        await pool.query(
          "INSERT INTO users(id,first_name,last_name,email,password_hash,date_of_birth,email_confirmed) VALUES($1,'Cursor','Tester',$2,'synthetic','1990-01-01',true)",
          [id, `${id}@example.test`],
        );
        await pool.query(
          "INSERT INTO users(id,first_name,last_name,email,password_hash,date_of_birth,email_confirmed) VALUES($1,'Other','Uploader',$2,'synthetic','1990-01-01',true)",
          [uploader, `${uploader}@example.test`],
        );
        await pool.query(
          "INSERT INTO uploader_follows(follower_id,uploader_id) VALUES($1,$2)",
          [id, uploader],
        );
        await acceptFixtureDocuments(pool, id);
        const token = randomBytes(32).toString("base64url");
        await pool.query(
          "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,clock_timestamp()+interval '1 hour')",
          [id, createHash("sha256").update(token).digest("hex")],
        );
        await context.addCookies([
          { name: "track_atlas_session", value: token, url: baseURL! },
        ]);
        const image = await sharp({
          create: { width: 40, height: 30, channels: 3, background: "red" },
        })
          .png()
          .toBuffer();
        const uploaded = await context.request.post(
          "/api/files?purpose=photo",
          {
            data: image,
            headers: { origin, "content-type": "image/png" },
          },
        );
        expect(uploaded.status()).toBe(201);
        const photo = await uploaded.json();
        const created = await context.request.post("/api/tracks", {
          headers: { origin },
          multipart: {
            name: "Cursor ridge",
            description: "A cursor regression Track",
            activity: "hiking",
            difficulty: "3",
            tags: "[]",
            photos: JSON.stringify([{ id: photo.id, caption: "Cursor photo" }]),
            visibility: "public",
            requestId: randomUUID(),
            file: {
              name: "cursor.gpx",
              mimeType: "application/gpx+xml",
              buffer: Buffer.from(
                '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="cursor"><trk><trkseg><trkpt lat="40" lon="-3"><ele>100</ele></trkpt><trkpt lat="40.001" lon="-3.001"><ele>110</ele></trkpt></trkseg></trk></gpx>',
              ),
            },
          },
        });
        expect(created.status(), await created.text()).toBe(201);
        const trackId = (await created.json()).id as string;
        const list = await context.request.post("/api/lists", {
          headers: { origin },
          data: { name: "Cursor list", trackId },
        });
        expect(list.status(), await list.text()).toBe(201);
        const listId = (await list.json()).list.id as string;
        await stubBasemap(page);
        await page.goto(`/${locale}`);
        await selectTheme(page, theme);
        await page
          .getByRole("button", { name: "Cursor T.", exact: true })
          .click();
        await expect(
          page.getByRole("menuitem", { name: m.Auth.settings, exact: true }),
        ).toHaveCSS("cursor", "pointer");
        await auditCursors(page.locator("body"));
        await page.keyboard.press("Escape");
        await openPage(page, `/${locale}/tracks/upload`);
        await auditCursors(page.locator("body"));
        const file = page.locator("input[type=file]").first();
        await expect(file).toHaveCSS("cursor", "pointer");
        expect(
          await file.evaluate(
            (element) =>
              getComputedStyle(element, "::file-selector-button").cursor,
          ),
        ).toBe("pointer");
        await openPage(page, `/${locale}/settings`);
        await expect(
          page
            .locator('[data-slot="input-group-addon"]')
            .filter({ has: page.locator("button") })
            .first(),
        ).toHaveCSS("cursor", "pointer");
        await auditCursors(page.locator("body"));
        const digest = page.getByRole("form", {
          name: m.DigestPreferences.title,
          exact: true,
        });
        await expect(digest.getByRole("switch")).toBeEnabled();
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        await page.route("**/api/digest-preferences", async (route) => {
          if (route.request().method() !== "PUT") return route.continue();
          await gate;
          await route.fulfill({ status: 503, json: { error: "unavailable" } });
        });
        try {
          await digest.getByRole("switch").click();
          await digest
            .getByRole("button", {
              name: m.DigestPreferences.submit,
              exact: true,
            })
            .click();
          await expect(digest.getByRole("switch")).toBeDisabled();
          await auditCursors(digest);
        } finally {
          release();
        }
        await expect(digest.getByRole("switch")).toBeEnabled();
        await auditCursors(digest);
        await openPage(page, `/${locale}/tracks`);
        const row = page.getByRole("listitem").filter({
          has: page.getByRole("link", { name: "Cursor ridge", exact: true }),
        });
        await expect(row).toBeVisible();
        await expect(row).toHaveCSS("cursor", "pointer");
        await expect(row.locator("span").last()).toHaveCSS("cursor", "pointer");
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/users/${id}/tracks`);
        await expect(
          page.getByRole("link", { name: "Cursor ridge", exact: true }),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/lists`);
        await expect(
          page.getByRole("link", { name: "Cursor list", exact: true }),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/lists/${listId}`);
        await expect(
          page.getByRole("link", { name: "Cursor ridge", exact: true }),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/following`);
        await expect(
          page.getByRole("button", { name: m.Following.unfollow, exact: true }),
        ).toBeEnabled();
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/tracks/${trackId}`);
        const gallery = page.getByRole("region", {
          name: m.Photos.title,
          exact: true,
        });
        await expect(gallery.locator("button")).toBeVisible();
        await expect(gallery.locator("img")).toHaveCSS("cursor", "pointer");
        await gallery.locator("button").click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await auditCursors(page.getByRole("dialog"));
        await expect(page.getByRole("dialog").locator("img")).not.toHaveCSS(
          "cursor",
          "pointer",
        );
        await page.keyboard.press("Escape");
        const canvas = page.locator("canvas.maplibregl-canvas:visible");
        await expect(canvas).toBeVisible();
        await expect(canvas).toHaveCSS("cursor", "grab");
        await canvas.scrollIntoViewIfNeeded();
        const box = (await canvas.boundingBox())!;
        await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
        await page.mouse.down();
        await expect(canvas).toHaveCSS("cursor", "grabbing");
        await page.mouse.up();
        await expect(canvas).toHaveCSS("cursor", "grab");
        await auditCursors(page.locator("body"));
        const weather = page.getByRole("region", {
          name: m.Tracks.weather.title,
          exact: true,
        });
        await expect(weather.locator("button").first()).toBeVisible();
        await weather.locator("button").first().click();
        await auditCursors(page.getByRole("dialog"));
        await page.keyboard.press("Escape");
        await page
          .getByRole("button", { name: m.Tracks.edit.start, exact: true })
          .click();
        await auditCursors(page.locator("body"));
        await page
          .getByRole("button", { name: m.Tracks.edit.cancel, exact: true })
          .click();
        await pool.query("UPDATE users SET admin=true WHERE id=$1", [id]);
        await openPage(page, `/${locale}/admin`);
        await expect(
          page.getByRole("heading", { name: m.Admin.overview, exact: true }),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await openPage(page, `/${locale}/admin/tracks`);
        await expect(page.locator("tbody tr").first()).toBeVisible();
        await auditCursors(page.locator("body"));
        await page
          .getByRole("combobox", { name: m.Admin.pageSize, exact: true })
          .click();
        await expect(
          page.locator('[data-slot="select-item"]').first(),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await page.keyboard.press("Escape");
        await openPage(
          page,
          `/${locale}/admin/tracks/${encodeURIComponent(JSON.stringify([trackId]))}`,
        );
        await expect(
          page.getByRole("heading", { name: m.Admin.edit, exact: true }),
        ).toBeVisible();
        await auditCursors(page.locator("body"));
        await page
          .getByRole("button", { name: m.Admin.save, exact: true })
          .click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await auditCursors(page.getByRole("dialog"));
      } finally {
        await cleanupTrackOwners(pool, [id, uploader]);
      }
    });

for (const locale of locales)
  for (const theme of ["light", "dark"] as const)
    test(`${locale} ${theme} public, authentication, labels and text entry cursors`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const m = JSON.parse(
        await readFile(`messages/${locale}.json`, "utf8"),
      ) as typeof en;
      if (theme === "dark")
        await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/${locale}`);
      await selectTheme(page, theme);
      await auditCursors(page.locator("body"));
      const tab = page.getByRole("tab").first();
      await tab.focus();
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("tab").nth(1)).toBeFocused();
      await expect(page.getByRole("tab").nth(1)).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.getByRole("contentinfo").getByRole("combobox").click();
      await expect(
        page.locator('[data-slot="select-item"]').first(),
      ).toBeVisible();
      await auditCursors(page.locator("body"));
      await page.keyboard.press("Escape");
      await page
        .getByRole("banner")
        .getByRole("button", { name: m.Auth.login, exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await auditCursors(dialog);
      await expect(dialog.locator("input[type=email]")).toHaveCSS(
        "cursor",
        "text",
      );
      await page.keyboard.press("Escape");
      await openPage(page, `/${locale}/signup`);
      await expect(
        page.locator("altcha-widget input[type=checkbox]"),
      ).toBeVisible();
      await auditCursors(page.locator("body"));
      // Wrap the real form to exercise native inherited disabling independently
      // of React's per-control pending implementation.
      await page.locator("main form").evaluate((form) => {
        const fieldset = document.createElement("fieldset");
        fieldset.dataset.cursorFixture = "";
        form.before(fieldset);
        const legend = document.createElement("legend");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Enabled first-legend action";
        legend.append(button);
        fieldset.append(legend, form);
        fieldset.disabled = true;
      });
      const fieldset = page.locator("fieldset[data-cursor-fixture]");
      await auditCursors(page.locator("body"));
      await fieldset.evaluate((element) => element.removeAttribute("disabled"));
      await auditCursors(page.locator("body"));
      await solveCaptcha(page, page.locator("main"));
      await auditCursors(page.locator("body"));
      await expect(page.locator("main p").first()).not.toHaveCSS(
        "cursor",
        "pointer",
      );
    });
