import { test, expect } from "@playwright/test";
import { stubBasemap } from "../helpers/map";

const geometry = {
  geometry: {
    type: "MultiLineString",
    coordinates: [
      [
        [-3, 40],
        [-2.99, 40.01],
      ],
    ],
  },
};

for (const locale of ["en", "es"]) {
  for (const initialTheme of ["light", "dark"] as const) {
    test(`${locale} ${initialTheme}: automatic defaults and shared manual overrides survive theme changes and reloads`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (
          /hydration|did not match|maximum update depth/i.test(message.text())
        )
          errors.push(message.text());
      });
      await page.emulateMedia({ colorScheme: initialTheme });
      await stubBasemap(page);
      await page.route("**/api/tracks/*/explore-geometry", (route) =>
        route.fulfill({ json: geometry }),
      );
      await page.route("**/api/tracks/*/data", (route) =>
        route.fulfill({ json: geometry }),
      );
      await page.goto("/");
      if (locale === "es")
        await page
          .getByRole("button", { name: "Language", exact: true })
          .click();
      const selector = page.getByRole("combobox", {
        name: locale === "en" ? "Basemap" : "Mapa base",
        exact: true,
      });
      const displayed = selector.locator('[data-slot="select-value"]');
      const street = locale === "en" ? "Street" : "Callejero";
      const outdoor = locale === "en" ? "Outdoors" : "Aire libre";
      const dark = locale === "en" ? "Dark" : "Oscuro";
      await expect(displayed).toHaveText(
        initialTheme === "dark" ? dark : outdoor,
      );
      await expect(page.getByLabel("Camera bounds")).not.toHaveText("null");
      const bounds = await page.getByLabel("Camera bounds").textContent();
      // No stored choice: changes to the system theme also change the map.
      await page.emulateMedia({
        colorScheme: initialTheme === "dark" ? "light" : "dark",
      });
      await expect(displayed).toHaveText(
        initialTheme === "dark" ? outdoor : dark,
      );
      await expect(page.getByLabel("Camera bounds")).toHaveText(bounds!);
      expect(
        await page.evaluate(() => localStorage.getItem("track-atlas-basemap")),
      ).toBeNull();
      await page
        .getByRole("button", { name: "Toggle details", exact: true })
        .click();
      await expect(displayed).toHaveText(
        initialTheme === "dark" ? outdoor : dark,
      );
      await expect(selector).toBeEnabled();
      await selector.click();
      await page.getByRole("option", { name: street, exact: true }).click();
      await page.getByRole("button", { name: "Dark", exact: true }).click();
      await expect(displayed).toHaveText(street);
      await page
        .getByRole("button", { name: "Toggle details", exact: true })
        .click();
      await expect(displayed).toHaveText(street);
      await selector.click();
      await page.getByRole("option", { name: dark, exact: true }).click();
      await page.getByRole("button", { name: "Light", exact: true }).click();
      await expect(displayed).toHaveText(dark);
      await page.reload();
      // The harness resets its locale on reload, but the basemap persists.
      const reloaded = page.getByRole("combobox", {
        name: "Basemap",
        exact: true,
      });
      await expect(reloaded).toContainText("Dark");
      await page
        .getByRole("button", { name: "Toggle details", exact: true })
        .click();
      await expect(reloaded.locator('[data-slot="select-value"]')).toHaveText(
        "Dark",
      );
      await expect(page.locator('[aria-busy="false"]')).toBeVisible();
      expect(
        await page.evaluate(() => localStorage.getItem("track-atlas-basemap")),
      ).toBe("dark");
      expect(errors).toEqual([]);
    });
  }
}

test("invalid stored choices fall back to theme defaults; valid selections synchronize between tabs", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await stubBasemap(page);
  await page.route("**/api/tracks/*/explore-geometry", (route) =>
    route.fulfill({ json: geometry }),
  );
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("track-atlas-basemap", "invalid"),
  );
  await page.reload();
  const selector = page.getByRole("combobox", { name: "Basemap", exact: true });
  await expect(selector).toContainText("Dark");
  const other = await context.newPage();
  await stubBasemap(other);
  await other.route("**/api/tracks/*/explore-geometry", (route) =>
    route.fulfill({ json: geometry }),
  );
  await other.goto("/");
  await expect(
    other.getByRole("combobox", { name: "Basemap", exact: true }),
  ).toBeVisible();
  await selector.click();
  await page.getByRole("option", { name: "Street", exact: true }).click();
  await expect(
    other.getByRole("combobox", { name: "Basemap", exact: true }),
  ).toContainText("Street");
  await other.close();
});

for (const blocked of ["all", "writes"] as const) {
  test(`manual choices still work when storage blocks ${blocked}`, async ({
    page,
  }) => {
    await page.addInitScript((blocked) => {
      Storage.prototype.setItem = () => {
        throw Error("Blocked storage");
      };
      if (blocked === "all")
        Storage.prototype.getItem = () => {
          throw Error("Blocked storage");
        };
    }, blocked);
    await stubBasemap(page);
    await page.route("**/api/tracks/*/explore-geometry", (route) =>
      route.fulfill({ json: geometry }),
    );
    await page.goto("/");
    const selector = page.getByRole("combobox", {
      name: "Basemap",
      exact: true,
    });
    await selector.click();
    await page.getByRole("option", { name: "Dark", exact: true }).click();
    await expect(selector).toContainText("Dark");
    await page
      .getByRole("button", { name: "Toggle activity", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Toggle activity", exact: true })
      .click();
    await expect(selector).toContainText("Dark");
  });
}

async function expectColor(
  locator: ReturnType<import("@playwright/test").Page["locator"]>,
  property: string,
  expected: string,
) {
  await expect
    .poll(
      () =>
        locator.evaluate(
          (element, { property, expected }) => {
            const context = document.createElement("canvas").getContext("2d")!;
            const colors = [
              getComputedStyle(element).getPropertyValue(property),
              expected,
            ].map((color) => {
              context.clearRect(0, 0, 1, 1);
              context.fillStyle = color;
              context.fillRect(0, 0, 1, 1);
              return Array.from(context.getImageData(0, 0, 1, 1).data).join(
                ",",
              );
            });
            return colors[0] === colors[1] ? "match" : colors[0];
          },
          { property, expected },
        ),
      { message: `${property} should render as ${expected}` },
    )
    .toBe("match");
}

test("basemap SelectTrigger uses white light surface, visible border, hover/focus states, and dark surface in explore and track maps", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydration|did not match|maximum update depth/i.test(message.text())
    ) {
      errors.push(message.text());
    }
  });

  await page.emulateMedia({ colorScheme: "light" });
  await stubBasemap(page);
  await page.route("**/api/tracks/*/explore-geometry", (route) =>
    route.fulfill({ json: geometry }),
  );
  await page.route("**/api/tracks/*/data", (route) =>
    route.fulfill({ json: geometry }),
  );
  await page.goto("/");

  const verifyBasemapTrigger = async () => {
    const selector = page.getByRole("combobox", {
      name: "Basemap",
      exact: true,
    });
    await expect(selector).toBeVisible();
    await expect(selector).toBeEnabled();

    await page.getByRole("button", { name: "Light", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await expectColor(selector, "background-color", "#ffffff");
    await expect(selector).toHaveCSS("border-top-width", "1px");
    await expect(selector).toHaveCSS("border-top-style", "solid");
    await expectColor(selector, "border-top-color", "#779294");
    await expect(selector).not.toHaveCSS("box-shadow", "none");

    await selector.hover();
    await expectColor(
      selector,
      "background-color",
      "color-mix(in oklab, #e7efea 50%, transparent)",
    );
    await page.mouse.move(0, 0);
    await expectColor(selector, "background-color", "#ffffff");

    const restingShadow = await selector.evaluate(
      (element) => getComputedStyle(element).boxShadow,
    );
    await page.keyboard.press("Tab");
    await selector.focus();
    await expect(selector).toBeFocused();
    await expectColor(selector, "border-top-color", "#137b69");
    await expect
      .poll(() =>
        selector.evaluate((element) => getComputedStyle(element).boxShadow),
      )
      .not.toBe(restingShadow);
    await selector.blur();

    await page.getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await expectColor(
      selector,
      "background-color",
      "color-mix(in oklab, #5b858b 30%, transparent)",
    );
    await expectColor(selector, "border-top-color", "#5b858b");

    await selector.hover();
    await expectColor(
      selector,
      "background-color",
      "color-mix(in oklab, #5b858b 50%, transparent)",
    );
    await page.mouse.move(0, 0);
    await expectColor(
      selector,
      "background-color",
      "color-mix(in oklab, #5b858b 30%, transparent)",
    );
  };

  // ExploreMapRenderer basemap SelectTrigger
  await verifyBasemapTrigger();

  // TrackMapRenderer basemap SelectTrigger
  await page
    .getByRole("button", { name: "Toggle details", exact: true })
    .click();
  await verifyBasemapTrigger();

  expect(errors).toEqual([]);
});
