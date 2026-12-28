import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import type { AdminFieldErrors, AdminRecord } from "@/admin/types";
import { AdminEditForm } from "@/components/admin/edit-form";

function renderForm({
  locale = "en",
  model,
  record,
  serverErrors,
}: {
  locale?: "en" | "es";
  model: string;
  record: AdminRecord;
  serverErrors?: AdminFieldErrors;
}) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={locale === "es" ? esMessages : enMessages}
    >
      <AdminEditForm
        model={model}
        record={record}
        serverErrors={serverErrors}
        onSave={() => {}}
      />
    </NextIntlClientProvider>,
  );
}

const userRecord: AdminRecord = {
  id: '["u-1"]',
  values: {
    first_name: "Ada",
    last_name: "Lovelace",
    display_name: "Ada",
    date_of_birth: "1990-01-01",
    email: "ada@example.test",
    active: true,
    admin: false,
  },
  related: [],
  selectable: false,
};

const trackRecord: AdminRecord = {
  id: '["t-1"]',
  values: {
    name: "Ridge loop",
    description: "Alpine trail",
    activity: "hiking",
    difficulty: 3,
    visibility: "public",
    tags: ["ridge"],
  },
  related: [],
  selectable: true,
};

test("AdminEditForm renders noValidate form without error attributes when valid", () => {
  const html = renderForm({ model: "users", record: userRecord });

  assert.match(html, /<form[^>]*novalidate=""/i);
  assert.match(html, /bg-card/);
  assert.doesNotMatch(html, /role="alert"/);
  assert.doesNotMatch(html, /aria-invalid=/);
  assert.doesNotMatch(html, /aria-describedby=/);
  assert.doesNotMatch(html, /data-slot="field-error"/);

  for (const name of [
    "first_name",
    "last_name",
    "display_name",
    "date_of_birth",
    "email",
    "active",
    "admin",
  ]) {
    assert.match(html, new RegExp(`name="${name}"`));
  }
});

test("AdminEditForm associates server fieldErrors via aria-invalid and aria-describedby", () => {
  const html = renderForm({
    model: "users",
    record: userRecord,
    serverErrors: {
      email: "duplicate",
      date_of_birth: "future",
    },
  });

  // Destructive summary alert with tabIndex=-1 for programmatic focus.
  assert.match(
    html,
    /<div[^>]*role="alert"[^>]*tabindex="-1"[^>]*>Please check the highlighted fields\.<\/div>/i,
  );

  // Email control has aria-invalid="true" and aria-describedby pointing to its FieldError.
  const emailTag = html.match(/<input[^>]*name="email"[^>]*>/i)?.[0] ?? "";
  assert.ok(emailTag, "Expected email input");
  assert.match(emailTag, /aria-invalid="true"/);
  const emailErrorId = emailTag.match(/aria-describedby="([^"]+)"/)?.[1];
  assert.ok(emailErrorId, "Expected aria-describedby on email input");
  assert.match(
    html,
    new RegExp(
      `<div[^>]*data-slot="field-error"[^>]*id="${emailErrorId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>This value is already in use\\.<\\/div>`,
    ),
  );

  // Date of birth control has aria-invalid="true" and aria-describedby pointing to its FieldError.
  const dobTag =
    html.match(/<input[^>]*name="date_of_birth"[^>]*>/i)?.[0] ?? "";
  assert.ok(dobTag, "Expected date_of_birth input");
  assert.match(dobTag, /aria-invalid="true"/);
  const dobErrorId = dobTag.match(/aria-describedby="([^"]+)"/)?.[1];
  assert.ok(dobErrorId, "Expected aria-describedby on date_of_birth input");
  assert.match(
    html,
    new RegExp(
      `<div[^>]*data-slot="field-error"[^>]*id="${dobErrorId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>Date of birth cannot be in the future\\.<\\/div>`,
    ),
  );

  // Valid sibling field does not have aria-invalid or aria-describedby.
  const firstNameTag =
    html.match(/<input[^>]*name="first_name"[^>]*>/i)?.[0] ?? "";
  assert.ok(firstNameTag, "Expected first_name input");
  assert.doesNotMatch(firstNameTag, /aria-invalid=/);
  assert.doesNotMatch(firstNameTag, /aria-describedby=/);
});

test("AdminEditForm renders localized inline field errors for tracks, comments, photos, and lists", () => {
  const trackHtml = renderForm({
    locale: "es",
    model: "tracks",
    record: trackRecord,
    serverErrors: {
      name: "required",
      tags: "tooLong",
      activity: "invalid",
    },
  });

  assert.match(trackHtml, /Revisa los campos resaltados\./);
  assert.match(trackHtml, /Este campo es obligatorio\./);
  assert.match(trackHtml, /Este valor es demasiado largo\./);
  assert.match(trackHtml, /Introduce un valor válido\./);

  const selectTag =
    trackHtml.match(/<select[^>]*name="activity"[^>]*>/i)?.[0] ?? "";
  assert.match(selectTag, /aria-invalid="true"/);
  assert.match(selectTag, /aria-describedby="[^"]+-error"/);

  const tagsTag =
    trackHtml.match(/<textarea[^>]*name="tags"[^>]*>/i)?.[0] ?? "";
  assert.match(tagsTag, /aria-invalid="true"/);
  assert.match(tagsTag, /aria-describedby="[^"]+-error"/);

  const commentHtml = renderForm({
    model: "track_comments",
    record: {
      id: '["c-1"]',
      values: { text: "Hello" },
      related: [],
      selectable: true,
    },
    serverErrors: { text: "required" },
  });
  const textTag =
    commentHtml.match(/<textarea[^>]*name="text"[^>]*>/i)?.[0] ?? "";
  assert.match(textTag, /aria-invalid="true"/);
  const textErrorId = textTag.match(/aria-describedby="([^"]+)"/)?.[1];
  assert.ok(textErrorId);
  assert.match(
    commentHtml,
    new RegExp(
      `<div[^>]*data-slot="field-error"[^>]*id="${textErrorId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>This field is required\\.<\\/div>`,
    ),
  );

  const photoHtml = renderForm({
    model: "track_photos",
    record: {
      id: '["p-1"]',
      values: { caption: "" },
      related: [],
      selectable: true,
    },
    serverErrors: { caption: "tooLong" },
  });
  const captionTag =
    photoHtml.match(/<input[^>]*name="caption"[^>]*>/i)?.[0] ?? "";
  assert.match(captionTag, /aria-invalid="true"/);
  assert.match(photoHtml, /This value is too long\./);

  const listHtml = renderForm({
    model: "track_lists",
    record: {
      id: '["l-1"]',
      values: { name: "Saved" },
      related: [],
      selectable: true,
    },
    serverErrors: { name: "duplicate" },
  });
  const listTag = listHtml.match(/<input[^>]*name="name"[^>]*>/i)?.[0] ?? "";
  assert.match(listTag, /aria-invalid="true"/);
  assert.match(listHtml, /This value is already in use\./);
});
