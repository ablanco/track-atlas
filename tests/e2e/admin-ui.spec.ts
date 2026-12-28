import { acceptFixtureDocuments } from "../helpers/legal-evidence";
import { test, expect } from "./fixtures";
import { activityTypes } from "@/tracks/validation";
for (const locale of ["en", "es"]) {
  test(`admin routes protect private UI (${locale})`, async ({ page }) => {
    for (const suffix of ["", "/users", "/tracks/%5B%22missing%22%5D"]) {
      const response = await page.goto(`/${locale}/admin${suffix}`);
      await expect(
        page.getByRole("heading", {
          name:
            locale === "en"
              ? "Administrator access required"
              : "Se requiere acceso de administrador",
        }),
      ).toBeVisible();
      expect(response?.headers()["cache-control"]).toContain("no-store");
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await expect(
        page.getByRole("menuitem", {
          name: locale === "en" ? "Admin panel" : "Panel de administración",
        }),
      ).toHaveCount(0);
    }
  });
}

import { loadEnvConfig } from "@next/env";
import { Pool } from "pg";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { selectTheme, expectTheme, expectColor } from "./fixtures";
import {
  FORM_SURFACE_COLORS,
  expectFocusRing,
} from "../helpers/form-surface-assertions";
import { cleanupTrackOwners } from "../helpers/track-fixture-cleanup";
loadEnvConfig(process.cwd(), true);
for (const locale of ["en", "es"]) {
  test(`current admin menu, browsing and revocation (${locale})`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const token = randomBytes(32).toString("base64url");
    let userId = "";
    try {
      userId = (
        await pool.query(
          "INSERT INTO users(first_name,last_name,email,password_hash,date_of_birth,admin) VALUES ('Admin','Browser',$1,'synthetic','1990-01-01',true) RETURNING id",
          [`admin-ui-${randomUUID()}@example.test`],
        )
      ).rows[0].id;
      await acceptFixtureDocuments(pool, userId);
      await pool.query(
        "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 hour')",
        [userId, createHash("sha256").update(token).digest("hex")],
      );
      await context.addCookies([
        {
          name: "track_atlas_session",
          value: token,
          url: baseURL!,
        },
      ]);
      await page.goto(`/${locale}`);
      await page.getByRole("button", { name: /Admin B/ }).click();
      const link = page.getByRole("menuitem", {
        name: locale === "en" ? "Admin panel" : "Panel de administración",
      });
      await expect(link).toHaveAttribute("href", `/${locale}/admin`);
      await link.click();
      await expect(
        page.getByRole("heading", {
          name: locale === "en" ? "Overview" : "Resumen",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByText(
          locale === "en"
            ? "Loading current records…"
            : "Cargando registros actuales…",
        ),
      ).toHaveCount(0);
      const stats =
        locale === "en"
          ? [
              "Total users",
              "Active users",
              "Total tracks",
              "Public tracks",
              "Storage files",
              "Storage size",
            ]
          : [
              "Usuarios totales",
              "Usuarios activos",
              "Rutas totales",
              "Rutas públicas",
              "Archivos almacenados",
              "Tamaño del almacenamiento",
            ];
      for (const label of stats)
        await expect(
          page
            .getByRole("link")
            .filter({ has: page.getByText(label, { exact: true }) }),
        ).toBeVisible();
      await expect(
        page
          .getByRole("link")
          .filter({ has: page.getByText(stats[5], { exact: true }) }),
      ).toContainText(/0\s*B/);
      for (const heading of locale === "en"
        ? ["Active users over time", "Public tracks over time"]
        : [
            "Usuarios activos a lo largo del tiempo",
            "Rutas públicas a lo largo del tiempo",
          ]) {
        const chart = page.getByRole("region", { name: heading, exact: true });
        await expect(chart).toBeVisible();
        await expect(chart.locator(".recharts-line-curve")).toHaveCount(1);
        await expect(chart.getByRole("application")).toBeVisible();
      }
      const sidebar = page.locator('[data-slot="sidebar"]').first();
      const toggleSidebar = page.getByRole("button", {
        name: locale === "en" ? "Toggle sidebar" : "Alternar barra lateral",
      });
      const navigationName =
        locale === "en" ? "Browse models" : "Explorar modelos";
      const navigation = page.getByRole("navigation", { name: navigationName });
      await expect(navigation.getByRole("link")).toHaveCount(15);
      const menuGroups = [
        {
          name: locale === "en" ? "Users" : "Usuarios",
          models: ["users", "sessions", "account_action_tokens"],
        },
        {
          name: locale === "en" ? "Tracks" : "Rutas",
          models: [
            "tracks",
            "track_data",
            "track_tags",
            "track_photos",
            "track_comments",
            "track_comment_replies",
            "track_photo_versions",
            "track_directional_representations",
          ],
        },
        {
          name: locale === "en" ? "Track lists" : "Listas de rutas",
          models: ["track_lists", "track_list_memberships"],
        },
      ];
      for (const group of menuGroups) {
        const submenu = navigation.getByRole("list", {
          name: group.name,
          exact: true,
        });
        await expect(submenu.getByRole("link")).toHaveCount(
          group.models.length,
        );
        await expect(submenu.getByRole("link").first()).toHaveText(
          locale === "en" ? "Models" : "Modelos",
        );
        for (const [index, model] of group.models.entries())
          await expect(submenu.getByRole("link").nth(index)).toHaveAttribute(
            "href",
            `/${locale}/admin/${model}`,
          );
      }
      await expect(navigation.locator('[aria-current="page"]')).toHaveAttribute(
        "href",
        `/${locale}/admin`,
      );
      await toggleSidebar.click();
      await expect(sidebar).toHaveAttribute("data-state", "collapsed");
      await expect(navigation).toBeHidden();
      await page.keyboard.press("Control+b");
      await expect(sidebar).toHaveAttribute("data-state", "expanded");
      await expect(navigation).toBeVisible();
      await selectTheme(page, "dark");
      await selectTheme(page, "light");
      for (const model of [
        "captcha_uses",
        "track_upload_attempts",
        "deleted_track_uploads",
        "email_send_limits",
      ])
        await expect(
          page.locator(`a[href="/${locale}/admin/${model}"]`),
        ).toHaveCount(0);
      const models = [
        "users",
        "sessions",
        "account_action_tokens",
        "stored_files",
        "tracks",
        "track_data",
        "track_tags",
        "track_photos",
        "track_photo_versions",
        "track_comments",
        "track_comment_replies",
        "track_directional_representations",
        "track_lists",
        "track_list_memberships",
      ];
      for (const model of models) {
        await page.goto(`/${locale}/admin/${model}`);
        await expect(page.getByRole("table")).toBeVisible();
        await expect(
          page.locator('select[name="sort"] option[value="created_at"]'),
        ).toHaveText(locale === "en" ? "Created at" : "Creación");
        if (
          [
            "track_data",
            "track_tags",
            "track_photo_versions",
            "track_directional_representations",
            "users",
          ].includes(model)
        )
          await expect(page.getByRole("checkbox")).toHaveCount(0);
      }
      await page.goto(`/${locale}/admin/tracks`);
      const trackFilters = {
        activity: [...activityTypes],
        difficulty: ["1", "2", "3", "4", "5"],
        visibility: ["public", "private"],
      };
      for (const [field, options] of Object.entries(trackFilters)) {
        const select = page.locator(`select[name="${field}"]`);
        await expect(select).toHaveValue("");
        expect(
          await select
            .locator("option")
            .evaluateAll((elements) =>
              elements.map((element) => (element as HTMLOptionElement).value),
            ),
        ).toEqual(["", ...options]);
        await expect(select.locator('option[value=""]')).toHaveText("");
      }
      await expect(page.locator('select[name="visibility"] option')).toHaveText(
        locale === "en"
          ? ["", "Public", "Private"]
          : ["", "Público", "Privado"],
      );
      for (const values of [
        { activity: "walking", difficulty: "1", visibility: "public" },
        { activity: "other", difficulty: "5", visibility: "private" },
        { activity: "", difficulty: "", visibility: "" },
      ]) {
        for (const [field, value] of Object.entries(values))
          await page.locator(`select[name="${field}"]`).selectOption(value);
        await page
          .getByRole("button", {
            name: locale === "en" ? "Apply filters" : "Aplicar filtros",
          })
          .click();
        await expect(page).toHaveURL((url) =>
          Object.entries(values).every(
            ([field, value]) => url.searchParams.get(field) === (value || null),
          ),
        );
        await expect(page.getByRole("table")).toBeVisible();
        for (const [field, value] of Object.entries(values))
          await expect(page.locator(`select[name="${field}"]`)).toHaveValue(
            value,
          );
      }
      await page.goto(`/${locale}/admin/account_action_tokens`);
      const purposeFilter = page.locator('select[name="purpose"]');
      await expect(purposeFilter).toHaveValue("");
      await expect(purposeFilter.locator("option")).toHaveText(
        locale === "en"
          ? ["", "Email confirmation", "Password reset"]
          : ["", "Confirmación de correo", "Restablecimiento de contraseña"],
      );
      for (const purpose of ["email-confirmation", "password-reset", ""]) {
        await purposeFilter.selectOption(purpose);
        await page
          .getByRole("button", {
            name: locale === "en" ? "Apply filters" : "Aplicar filtros",
          })
          .click();
        await expect(page).toHaveURL(
          (url) => url.searchParams.get("purpose") === (purpose || null),
        );
        await expect(page.getByRole("table")).toBeVisible();
        await expect(purposeFilter).toHaveValue(purpose);
      }
      await page.goto(`/${locale}/admin/users`);
      const booleanFilters = ["active", "admin", "email_confirmed"];
      for (const field of booleanFilters) {
        const select = page.locator(`select[name="${field}"]`);
        await expect(select).toHaveValue("");
        await expect(select.locator("option")).toHaveText(
          locale === "en" ? ["", "Yes", "No"] : ["", "Sí", "No"],
        );
      }
      for (const value of ["true", "false", ""]) {
        for (const field of booleanFilters)
          await page.locator(`select[name="${field}"]`).selectOption(value);
        await page
          .getByRole("button", {
            name: locale === "en" ? "Apply filters" : "Aplicar filtros",
          })
          .click();
        await expect(page).toHaveURL((url) =>
          booleanFilters.every(
            (field) => url.searchParams.get(field) === (value || null),
          ),
        );
        await expect(page.getByRole("table")).toBeVisible();
        for (const field of booleanFilters) {
          await expect(page.locator(`select[name="${field}"]`)).toHaveValue(
            value,
          );
          expect(new URL(page.url()).searchParams.get(field)).toBe(
            value || null,
          );
        }
      }
      // Exercise real server pagination, preserving filters and sort in both locales.
      const paginationIds = (
        await pool.query(
          "INSERT INTO track_lists(owner_id,name,normalized_name) SELECT $1, 'Pagination list ' || i, 'pagination list ' || i FROM generate_series(1,151) i RETURNING id",
          [userId],
        )
      ).rows.map((row) => row.id);
      await page.goto(
        `/${locale}/admin/track_lists?owner_id=${userId}&sort=name&direction=asc`,
      );
      const pagination = page.getByRole("navigation", {
        name: locale === "en" ? "Record pages" : "Páginas de registros",
      });
      const pageLabel = (number: number) =>
        `${locale === "en" ? "Page" : "Página"} ${number}`;
      await expect(
        pagination.getByRole("link", { name: pageLabel(1), exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        pagination.getByRole("link", {
          name: locale === "en" ? "Previous" : "Anterior",
        }),
      ).toHaveAttribute("aria-disabled", "true");
      await expect(
        pagination.locator('[data-slot="pagination-ellipsis"]'),
      ).toBeVisible();
      await pagination
        .getByRole("link", { name: locale === "en" ? "Next" : "Siguiente" })
        .click();
      await expect(
        pagination.getByRole("link", { name: pageLabel(2), exact: true }),
      ).toHaveAttribute("aria-current", "page");
      expect(new URL(page.url()).searchParams.get("owner_id")).toBe(userId);
      expect(new URL(page.url()).searchParams.get("sort")).toBe("name");
      expect(new URL(page.url()).searchParams.get("direction")).toBe("asc");
      await pagination
        .getByRole("link", { name: pageLabel(7), exact: true })
        .click();
      await expect(
        pagination.getByRole("link", { name: pageLabel(7), exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        pagination.getByRole("link", {
          name: locale === "en" ? "Next" : "Siguiente",
        }),
      ).toHaveAttribute("aria-disabled", "true");
      await expect(page.getByRole("row")).toHaveCount(2);
      const rowsPerPage = pagination.getByRole("combobox", {
        name: locale === "en" ? "Rows per page" : "Filas por página",
      });
      await expect(
        page.getByRole("combobox", {
          name: locale === "en" ? "Rows per page" : "Filas por página",
        }),
      ).toHaveCount(1);
      await rowsPerPage.click();
      await page.getByRole("option", { name: "50", exact: true }).click();
      await expect(
        pagination.getByRole("link", { name: pageLabel(1), exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("row")).toHaveCount(51);
      expect(new URL(page.url()).searchParams.get("pageSize")).toBe("50");
      expect(new URL(page.url()).searchParams.get("owner_id")).toBe(userId);
      expect(new URL(page.url()).searchParams.get("sort")).toBe("name");
      await page
        .getByRole("button", {
          name: locale === "en" ? "Apply filters" : "Aplicar filtros",
        })
        .click();
      await expect(rowsPerPage).toContainText("50");
      await expect(page.getByRole("row")).toHaveCount(51);

      await selectTheme(page, "dark");
      await expect(pagination).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(pagination).toBeVisible();
      expect(
        await pagination.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      const listUrl = page.url();
      await toggleSidebar.click();
      const drawer = page.getByRole("dialog", {
        name:
          locale === "en" ? "Admin navigation" : "Navegación de administración",
      });
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole("link")).toHaveCount(15);
      await expect(drawer.locator('[aria-current="page"]')).toHaveAttribute(
        "href",
        `/${locale}/admin/track_lists`,
      );
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(toggleSidebar).toBeFocused();
      await toggleSidebar.click();
      await drawer.locator(`a[href="/${locale}/admin/users"]`).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/admin/users$`));
      await expect(drawer).toBeHidden();
      await expect(page.getByRole("table")).toBeVisible();
      await page.goto(listUrl);
      await expect(page.getByRole("table")).toBeVisible();
      await toggleSidebar.click();
      await expect(drawer).toBeVisible();
      await drawer
        .getByRole("button", {
          name: locale === "en" ? "Close" : "Cerrar",
          exact: true,
        })
        .click();
      await expect(drawer).toBeHidden();
      await page.setViewportSize({ width: 1280, height: 720 });
      await selectTheme(page, "light");
      await pool.query("DELETE FROM track_lists WHERE id = ANY($1::uuid[])", [
        paginationIds,
      ]);
      const listId = (
        await pool.query(
          "INSERT INTO track_lists(owner_id,name,normalized_name) VALUES($1,'Admin browser list','admin browser list') RETURNING id",
          [userId],
        )
      ).rows[0].id;
      await page.goto(`/${locale}/admin/track_lists?owner_id=${userId}`);
      await page
        .getByRole("checkbox", {
          name:
            locale === "en"
              ? "Select current page"
              : "Seleccionar página actual",
        })
        .check();
      await expect(
        page.getByRole("button", {
          name: locale === "en" ? "Delete" : "Eliminar",
          exact: true,
        }),
      ).toBeEnabled();
      await page
        .getByRole("button", {
          name: locale === "en" ? "Apply filters" : "Aplicar filtros",
        })
        .click();
      await expect(
        page.getByRole("button", {
          name: locale === "en" ? "Delete" : "Eliminar",
          exact: true,
        }),
      ).toBeDisabled();
      await page
        .getByRole("checkbox", {
          name:
            locale === "en"
              ? "Select current page"
              : "Seleccionar página actual",
        })
        .check();
      await page
        .getByRole("button", {
          name: locale === "en" ? "Delete" : "Eliminar",
          exact: true,
        })
        .click();
      await expect(page.locator('[data-slot="dialog-content"]')).toContainText(
        "Admin browser list",
      );
      await page
        .getByRole("button", {
          name: locale === "en" ? "Cancel" : "Cancelar",
          exact: true,
        })
        .click();
      await page
        .getByRole("link", {
          name: locale === "en" ? "Details" : "Detalles",
          exact: true,
        })
        .click();
      await page
        .getByRole("textbox", {
          name: locale === "en" ? "Name" : "Nombre",
          exact: true,
        })
        .fill("Renamed admin list");
      await page
        .getByRole("button", {
          name: locale === "en" ? "Review changes" : "Revisar cambios",
        })
        .click();
      await expect(page.locator('[data-slot="dialog-content"]')).toContainText(
        "Renamed admin list",
      );
      const mutation = page.waitForRequest(
        (request) =>
          request.url().endsWith("/api/admin/mutations") &&
          request.method() === "POST",
      );
      await page
        .getByRole("button", {
          name: locale === "en" ? "Confirm changes" : "Confirmar cambios",
          exact: true,
        })
        .click();
      const mutationRequest = await mutation;
      expect(mutationRequest.headers()["x-admin-locale"]).toBe(locale);
      expect(mutationRequest.postDataJSON()).toEqual({
        model: "track_lists",
        operation: "update",
        ids: [JSON.stringify([listId])],
        values: { name: "Renamed admin list" },
      });
      await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
      await expect(
        page
          .getByRole("definition")
          .filter({ hasText: /^Renamed admin list$/ }),
      ).toHaveCount(1);
      await page.goto(`/${locale}/admin/track_lists?owner_id=${userId}`);
      await page
        .getByRole("checkbox", {
          name:
            locale === "en"
              ? "Select current page"
              : "Seleccionar página actual",
        })
        .check();
      await page
        .getByRole("button", {
          name: locale === "en" ? "Delete" : "Eliminar",
          exact: true,
        })
        .click();
      const deletion = page.waitForRequest(
        (request) =>
          request.url().endsWith("/api/admin/mutations") &&
          request.method() === "POST",
      );
      await page
        .getByRole("button", {
          name: locale === "en" ? "Confirm changes" : "Confirmar cambios",
          exact: true,
        })
        .click();
      expect((await deletion).postDataJSON()).toEqual({
        model: "track_lists",
        operation: "delete",
        ids: [JSON.stringify([listId])],
      });
      await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
      const deletionMessage =
        locale === "en"
          ? "Record deleted successfully."
          : "Registro eliminado correctamente.";
      const successToast = page
        .locator('[data-slot="toast"]')
        .filter({ hasText: deletionMessage });
      await expect(successToast).toBeVisible();
      // Use the keyboard while the toast overlays the footer controls.
      await page.getByRole("switch").focus();
      await page.getByRole("switch").press("Space");
      await expectTheme(page, "dark");
      await expect(successToast).toBeVisible();
      await page.getByRole("switch").press("Space");
      await expectTheme(page, "light");
      await expect(page).toHaveURL(
        new RegExp(`/${locale}/admin/track_lists\\?owner_id=${userId}$`),
      );
      await successToast.hover();
      await successToast
        .getByRole("button", {
          name: locale === "en" ? "Close notification" : "Cerrar notificación",
        })
        .click();
      await expect(successToast).toHaveCount(0);
      // A real detail-page deletion returns to the originating list and retains the toast.
      const detailListId = (
        await pool.query(
          "INSERT INTO track_lists(owner_id,name,normalized_name) VALUES($1,'Delete from details','delete from details') RETURNING id",
          [userId],
        )
      ).rows[0].id;
      const returnQuery = new URLSearchParams({
        owner_id: userId,
        sort: "name",
        direction: "asc",
        pageSize: "50",
      });
      await page.goto(
        `/${locale}/admin/track_lists/${encodeURIComponent(JSON.stringify([detailListId]))}?${new URLSearchParams({ back: returnQuery.toString() })}`,
      );
      await page
        .getByRole("button", {
          name: locale === "en" ? "Delete" : "Eliminar",
          exact: true,
        })
        .click();
      // Failed deletion keeps the detail URL and shows no success toast.
      await page.route(
        "**/api/admin/mutations",
        (route) =>
          route.fulfill({ status: 503, json: { error: "unavailable" } }),
        { times: 1 },
      );
      await page
        .getByRole("button", {
          name: locale === "en" ? "Confirm changes" : "Confirmar cambios",
          exact: true,
        })
        .click();
      await expect(
        page.locator('[data-slot="dialog-content"]').getByRole("alert"),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.pathname.endsWith(
          encodeURIComponent(JSON.stringify([detailListId])),
        ),
      );
      await expect(successToast).toHaveCount(0);
      await page
        .getByRole("button", {
          name: locale === "en" ? "Confirm changes" : "Confirmar cambios",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(
        `${baseURL}/${locale}/admin/track_lists?${returnQuery}`,
      );
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.locator('section [role="alert"]')).toHaveCount(0);
      await expect(successToast).toBeVisible();
      expect(
        (
          await pool.query("SELECT id FROM track_lists WHERE id=$1", [
            detailListId,
          ])
        ).rowCount,
      ).toBe(0);
      await page.goto(`/${locale}/admin/users?q=${encodeURIComponent(userId)}`);
      await page
        .getByRole("link", {
          name: locale === "en" ? "Details" : "Detalles",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("button", {
          name: locale === "en" ? "Review changes" : "Revisar cambios",
        }),
      ).toBeVisible();
      await page
        .getByRole("link", {
          name: locale === "en" ? "Back to results" : "Volver a resultados",
        })
        .click();
      await expect(page).toHaveURL(new RegExp("q=" + userId));
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(toggleSidebar).toBeVisible();
      await toggleSidebar.click();
      await expect(drawer).toBeVisible();
      await pool.query("UPDATE users SET admin=false WHERE id=$1", [userId]);
      await page.reload();
      await expect(
        page.getByRole("heading", {
          name:
            locale === "en"
              ? "Administrator access required"
              : "Se requiere acceso de administrador",
        }),
      ).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(0);
      await page.getByRole("button", { name: /Admin B/ }).click();
      await expect(
        page.getByRole("menuitem", {
          name: locale === "en" ? "Admin panel" : "Panel de administración",
        }),
      ).toHaveCount(0);
      await expect(page.getByRole("menu")).toBeVisible();
      await page.getByRole("menu").getByRole("menuitem").first().focus();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await pool.query("UPDATE users SET admin=true WHERE id=$1", [userId]);
      await page.goto(`/${locale}/admin/users?q=${userId}`);
      await expect(page.getByRole("table")).toBeVisible();
      await pool.query("DELETE FROM sessions WHERE user_id=$1", [userId]);
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(page.getByRole("table")).toHaveCount(0);
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: false,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(
        page.getByRole("heading", {
          name:
            locale === "en"
              ? "Administrator access required"
              : "Se requiere acceso de administrador",
        }),
      ).toBeVisible();
    } finally {
      if (userId) await pool.query("DELETE FROM users WHERE id=$1", [userId]);
      await pool.end();
    }
  });
}

test("admin filter and edit controls use white light surface and retain dark surface", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const token = randomBytes(32).toString("base64url");
  let userId = "";
  try {
    userId = (
      await pool.query(
        "INSERT INTO users(first_name,last_name,email,password_hash,date_of_birth,admin,email_confirmed) VALUES ('Admin','Surface',$1,'synthetic','1990-01-01',true,true) RETURNING id",
        [`admin-surface-${randomUUID()}@example.test`],
      )
    ).rows[0].id;
    await acceptFixtureDocuments(pool, userId);
    await pool.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [userId, createHash("sha256").update(token).digest("hex")],
    );
    await context.addCookies([
      {
        name: "track_atlas_session",
        value: token,
        url: baseURL!,
      },
    ]);
    const upload = await context.request.post("/api/tracks", {
      headers: { origin: baseURL! },
      multipart: {
        requestId: randomUUID(),
        name: "Admin surface check track",
        description: "Checking admin form surfaces",
        activity: "hiking",
        difficulty: "2",
        tags: '["ridge"]',
        visibility: "private",
        file: {
          name: "surface.gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(
            '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="test"><trk><trkseg><trkpt lat="40" lon="-3"/><trkpt lat="40.001" lon="-3.001"/></trkseg></trk></gpx>',
          ),
        },
      },
    });
    expect(upload.status()).toBe(201);
    const trackId = (await upload.json()).id as string;

    const assertControlSurface = async (
      controls: ReturnType<typeof page.locator>[],
      theme: "light" | "dark",
    ) => {
      const colors = FORM_SURFACE_COLORS[theme];
      for (const locator of controls) {
        await expect(locator).toBeVisible();
        await expectColor(locator, "background-color", colors.inputSurface);
        await expectColor(locator, "border-top-color", colors.inputBorder);
        await expect(locator).toHaveCSS("border-top-width", "1px");
        await expect(locator).not.toHaveCSS("box-shadow", "none");
      }
    };

    await page.goto("/en/admin/tracks");
    await expect(page.getByRole("table")).toBeVisible();
    await selectTheme(page, "light");

    const filterControls = [
      page.locator('input[name="q"]'),
      page.locator('select[name="activity"]'),
      page.locator('select[name="sort"]'),
    ];
    await assertControlSurface(filterControls, "light");
    await expectFocusRing(filterControls[0], { blurAfter: true });

    await selectTheme(page, "dark");
    await assertControlSurface(filterControls, "dark");

    await page.goto(
      `/en/admin/tracks/${encodeURIComponent(JSON.stringify([trackId]))}`,
    );
    const editForm = page.locator("form").filter({
      has: page.getByRole("heading", { name: "Edit record", exact: true }),
    });
    await expect(editForm).toBeVisible();

    await selectTheme(page, "light");
    await expectColor(
      editForm,
      "background-color",
      FORM_SURFACE_COLORS.light.card,
    );
    const editControls = [
      editForm.locator('input[name="name"]'),
      editForm.locator('select[name="activity"]'),
      editForm.locator('textarea[name="tags"]'),
    ];
    await assertControlSurface(editControls, "light");
    await expectFocusRing(editControls[0], { blurAfter: true });

    await selectTheme(page, "dark");
    await expectColor(
      editForm,
      "background-color",
      FORM_SURFACE_COLORS.dark.card,
    );
    await assertControlSurface(editControls, "dark");
  } finally {
    if (userId) await cleanupTrackOwners(pool, [userId]);
    await pool.end();
  }
});

test("admin edit form validates client and server field errors without focus stealing or stale notices", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const token = randomBytes(32).toString("base64url");
  const adminEmail = `admin-val-${randomUUID()}@example.test`;
  const targetEmail = `target-val-${randomUUID()}@example.test`;
  let adminId = "";
  let targetId = "";
  try {
    adminId = (
      await pool.query(
        "INSERT INTO users(first_name,last_name,email,password_hash,date_of_birth,admin,email_confirmed) VALUES ('Admin','Validator',$1,'synthetic','1990-01-01',true,true) RETURNING id",
        [adminEmail],
      )
    ).rows[0].id;
    targetId = (
      await pool.query(
        "INSERT INTO users(first_name,last_name,email,password_hash,date_of_birth,admin,email_confirmed) VALUES ('Target','User',$1,'synthetic','1992-05-10',false,true) RETURNING id",
        [targetEmail],
      )
    ).rows[0].id;
    await acceptFixtureDocuments(pool, adminId);
    await pool.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [adminId, createHash("sha256").update(token).digest("hex")],
    );
    await context.addCookies([
      {
        name: "track_atlas_session",
        value: token,
        url: baseURL!,
      },
    ]);

    await page.goto(
      `/en/admin/users/${encodeURIComponent(JSON.stringify([targetId]))}`,
    );
    const editForm = page.locator("form").filter({
      has: page.getByRole("heading", { name: "Edit record", exact: true }),
    });
    await expect(editForm).toBeVisible();

    const savedNotice = page
      .getByRole("status")
      .filter({ hasText: "Changes saved." });
    const reviewButton = editForm.getByRole("button", {
      name: "Review changes",
      exact: true,
    });

    // Save a valid edit first so the green saved notice is visible.
    await editForm.locator('input[name="display_name"]').fill("Target One");
    await reviewButton.click();
    await expect(page.locator('[data-slot="dialog-content"]')).toBeVisible();
    await page
      .getByRole("button", { name: "Confirm changes", exact: true })
      .click();
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(savedNotice).toBeVisible();

    // Client-side validation: empty required field blocks confirm dialog, clears saved notice, and focuses alert.
    const firstNameInput = editForm.locator('input[name="first_name"]');
    await firstNameInput.fill("");
    await reviewButton.click();

    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(savedNotice).toHaveCount(0);
    const formAlert = editForm.getByRole("alert");
    await expect(formAlert).toBeVisible();
    await expect(formAlert).toHaveText("Please check the highlighted fields.");
    await expect(formAlert).toBeFocused();
    await expect(firstNameInput).toHaveAttribute("aria-invalid", "true");
    const firstNameErrorId =
      await firstNameInput.getAttribute("aria-describedby");
    expect(firstNameErrorId).toBeTruthy();
    const firstNameError = page.locator(`[id="${firstNameErrorId}"]`);
    await expect(firstNameError).toBeVisible();
    await expect(firstNameError).toHaveText("This field is required.");

    // Typing clears the inline error and summary alert.
    await firstNameInput.fill("Target");
    await expect(firstNameInput).not.toHaveAttribute("aria-invalid", "true");
    await expect(firstNameInput).not.toHaveAttribute("aria-describedby", /.+/);
    await expect(firstNameError).toHaveCount(0);
    await expect(formAlert).toHaveCount(0);

    // Save again so the saved notice is visible before testing server-side fieldErrors.
    await editForm.locator('input[name="display_name"]').fill("Target Two");
    await reviewButton.click();
    await page
      .getByRole("button", { name: "Confirm changes", exact: true })
      .click();
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(savedNotice).toBeVisible();

    // Server-side fieldErrors: duplicate email closes confirm dialog, clears saved notice,
    // shows inline duplicate error, and retains focus on the destructive alert.
    const emailInput = editForm.locator('input[name="email"]');
    await emailInput.fill(adminEmail);
    await reviewButton.click();
    await expect(page.locator('[data-slot="dialog-content"]')).toBeVisible();
    const mutationResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/mutations") &&
        response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Confirm changes", exact: true })
      .click();
    expect((await mutationResponse).status()).toBe(400);

    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(savedNotice).toHaveCount(0);
    await expect(formAlert).toBeVisible();
    await expect(formAlert).toBeFocused();
    // Ensure focus is not stolen back to the submit trigger after Base UI microtasks flush.
    await page.evaluate(
      () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
    );
    await expect(formAlert).toBeFocused();
    await expect(reviewButton).not.toBeFocused();

    await expect(emailInput).toHaveAttribute("aria-invalid", "true");
    const emailErrorId = await emailInput.getAttribute("aria-describedby");
    expect(emailErrorId).toBeTruthy();
    const emailError = page.locator(`[id="${emailErrorId}"]`);
    await expect(emailError).toBeVisible();
    await expect(emailError).toHaveText("This value is already in use.");

    await emailInput.fill(targetEmail);
    await expect(emailInput).not.toHaveAttribute("aria-invalid", "true");
    await expect(emailError).toHaveCount(0);
    await expect(formAlert).toHaveCount(0);
  } finally {
    if (targetId) await pool.query("DELETE FROM users WHERE id=$1", [targetId]);
    if (adminId) await pool.query("DELETE FROM users WHERE id=$1", [adminId]);
    await pool.end();
  }
});

test("admin track_data detail renders formatted sample table and collapsible raw JSON", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const token = randomBytes(32).toString("base64url");
  let userId = "";
  try {
    userId = (
      await pool.query(
        "INSERT INTO users(first_name,last_name,email,password_hash,date_of_birth,admin,email_confirmed) VALUES ('Admin','Samples',$1,'synthetic','1990-01-01',true,true) RETURNING id",
        [`admin-samples-${randomUUID()}@example.test`],
      )
    ).rows[0].id;
    await acceptFixtureDocuments(pool, userId);
    await pool.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [userId, createHash("sha256").update(token).digest("hex")],
    );
    await context.addCookies([
      {
        name: "track_atlas_session",
        value: token,
        url: baseURL!,
      },
    ]);

    const upload = await context.request.post("/api/tracks", {
      headers: { origin: baseURL! },
      multipart: {
        requestId: randomUUID(),
        name: "Admin sample inspection track",
        description: "Checking formatted track_data sample table",
        activity: "hiking",
        difficulty: "2",
        tags: '["samples"]',
        visibility: "private",
        file: {
          name: "samples.gpx",
          mimeType: "application/gpx+xml",
          buffer: Buffer.from(
            '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="test"><trk><trkseg><trkpt lat="40.416775" lon="-3.70379"><ele>650</ele><time>2026-01-01T10:00:00Z</time></trkpt><trkpt lat="40.417775" lon="-3.70379"><ele>660</ele><time>2026-01-01T10:01:00Z</time></trkpt></trkseg></trk></gpx>',
          ),
        },
      },
    });
    expect(upload.status()).toBe(201);
    const trackId = (await upload.json()).id as string;

    await page.goto(
      `/en/admin/track_data/${encodeURIComponent(JSON.stringify([trackId]))}`,
    );

    const sampleSection = page.getByRole("region", {
      name: "Sample points",
      exact: true,
    });
    await expect(sampleSection).toBeVisible();

    const sampleTable = sampleSection.getByRole("table");
    await expect(sampleTable).toBeVisible();
    await expect(sampleTable).toHaveCSS("font-variant-numeric", "tabular-nums");
    await expect(sampleTable.locator("thead th")).toHaveText([
      "Index",
      "Segment",
      "Latitude",
      "Longitude",
      "Distance",
      "Elevation",
      "Speed",
    ]);
    await expect(sampleTable.locator("tbody tr")).toHaveCount(2);
    const firstRow = sampleTable.locator("tbody tr").first();
    await expect(firstRow).toContainText("40.416775");
    await expect(firstRow).toContainText("-3.703790");
    await expect(firstRow).toContainText("650 m");

    const disclosure = sampleSection.locator("details");
    const summary = disclosure.locator("summary");
    const rawPre = disclosure.locator("pre");
    await expect(summary).toHaveText("Raw JSON payload");
    await expect(disclosure).not.toHaveAttribute("open", "");
    await expect(rawPre).toBeHidden();

    await summary.click();
    await expect(disclosure).toHaveAttribute("open", "");
    await expect(rawPre).toBeVisible();
    await expect(rawPre).toContainText('"distanceMeters"');

    // Verify Spanish localization on the same track_data record.
    await page.goto(
      `/es/admin/track_data/${encodeURIComponent(JSON.stringify([trackId]))}`,
    );
    const esSection = page.getByRole("region", {
      name: "Puntos de muestra",
      exact: true,
    });
    await expect(esSection).toBeVisible();
    await expect(esSection.locator("thead th")).toHaveText([
      "Índice",
      "Segmento",
      "Latitud",
      "Longitud",
      "Distancia",
      "Altitud",
      "Velocidad",
    ]);
    await expect(esSection.locator("details summary")).toHaveText(
      "JSON sin formato",
    );
  } finally {
    if (userId) await cleanupTrackOwners(pool, [userId]);
    await pool.end();
  }
});
