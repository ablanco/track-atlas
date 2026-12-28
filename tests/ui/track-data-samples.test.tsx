import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";
import {
  AdminTrackDataSamples,
  formatTrackDataSampleRow,
  parseTrackDataSampleRow,
} from "@/components/admin/track-data-samples";

test("parseTrackDataSampleRow extracts valid coordinates and metrics, including zero and negative values", () => {
  assert.deepEqual(
    parseTrackDataSampleRow({
      index: 0,
      segment_index: 0,
      point: { type: "Point", coordinates: [-3.70379, 40.416775] },
      sample: {
        distanceMeters: 0,
        elevationMeters: -12.5,
        speedMps: 0,
      },
    }),
    {
      index: 0,
      segmentIndex: 0,
      latitude: 40.416775,
      longitude: -3.70379,
      distanceMeters: 0,
      elevationMeters: -12.5,
      speedMps: 0,
    },
  );
});

test("parseTrackDataSampleRow handles empty, null, and malformed rows safely", () => {
  assert.deepEqual(
    parseTrackDataSampleRow({
      index: 2,
      segment_index: 1,
      point: { type: "Point", coordinates: [20, 10] },
      sample: {},
    }),
    {
      index: 2,
      segmentIndex: 1,
      latitude: 10,
      longitude: 20,
      distanceMeters: null,
      elevationMeters: null,
      speedMps: null,
    },
  );

  assert.deepEqual(
    parseTrackDataSampleRow({
      index: 3,
      segment_index: null,
      point: null,
      sample: null,
    }),
    {
      index: 3,
      segmentIndex: null,
      latitude: null,
      longitude: null,
      distanceMeters: null,
      elevationMeters: null,
      speedMps: null,
    },
  );

  assert.deepEqual(
    parseTrackDataSampleRow({
      index: Number.NaN,
      segment_index: "1",
      point: { type: "Point", coordinates: [Number.POSITIVE_INFINITY, "40"] },
      sample: {
        distanceMeters: "100",
        elevationMeters: Number.NaN,
        speedMps: Number.NEGATIVE_INFINITY,
      },
    }),
    {
      index: null,
      segmentIndex: null,
      latitude: null,
      longitude: null,
      distanceMeters: null,
      elevationMeters: null,
      speedMps: null,
    },
  );

  assert.deepEqual(parseTrackDataSampleRow(null), {
    index: null,
    segmentIndex: null,
    latitude: null,
    longitude: null,
    distanceMeters: null,
    elevationMeters: null,
    speedMps: null,
  });
});

test("formatTrackDataSampleRow formats valid rows with locale-aware units and fixed-precision coordinates", () => {
  const row = {
    index: 1250,
    segment_index: 2,
    point: { type: "Point", coordinates: [-3.7037904, 40.4167754] },
    sample: {
      distanceMeters: 1540,
      elevationMeters: 667.45,
      speedMps: 3.5,
    },
  };

  const en = formatTrackDataSampleRow(row, "en");
  assert.equal(en.index, new Intl.NumberFormat("en").format(1250));
  assert.equal(en.segmentIndex, "2");
  assert.equal(
    en.latitude,
    new Intl.NumberFormat("en", {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    }).format(40.4167754),
  );
  assert.equal(
    en.longitude,
    new Intl.NumberFormat("en", {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    }).format(-3.7037904),
  );
  assert.equal(en.distance, formatTrackDistance(1540, "en"));
  assert.equal(en.elevation, formatTrackElevation(667.45, "en"));
  assert.equal(
    en.speed,
    new Intl.NumberFormat("en", {
      style: "unit",
      unit: "kilometer-per-hour",
      maximumFractionDigits: 1,
    }).format(3.5 * 3.6),
  );

  const es = formatTrackDataSampleRow(row, "es");
  assert.equal(
    es.latitude,
    new Intl.NumberFormat("es", {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    }).format(40.4167754),
  );
  assert.equal(es.distance, formatTrackDistance(1540, "es"));
  assert.equal(es.elevation, formatTrackElevation(667.45, "es"));
  assert.equal(
    es.speed,
    new Intl.NumberFormat("es", {
      style: "unit",
      unit: "kilometer-per-hour",
      maximumFractionDigits: 1,
    }).format(3.5 * 3.6),
  );
});

test("formatTrackDataSampleRow renders em-dash placeholders for missing values and normalizes -0", () => {
  assert.deepEqual(
    formatTrackDataSampleRow(
      {
        index: 0,
        segment_index: 0,
        point: null,
        sample: {},
      },
      "en",
    ),
    {
      index: "0",
      segmentIndex: "0",
      latitude: "—",
      longitude: "—",
      distance: "—",
      elevation: "—",
      speed: "—",
    },
  );

  const zeroRow = formatTrackDataSampleRow(
    {
      index: -0,
      segment_index: -0,
      point: { type: "Point", coordinates: [-0, -0] },
      sample: { distanceMeters: -0, elevationMeters: -0, speedMps: -0 },
    },
    "en",
  );
  assert.equal(zeroRow.index, "0");
  assert.equal(zeroRow.segmentIndex, "0");
  assert.equal(zeroRow.latitude, "0.000000");
  assert.equal(zeroRow.longitude, "0.000000");
  assert.equal(zeroRow.distance, formatTrackDistance(0, "en"));
  assert.equal(zeroRow.elevation, formatTrackElevation(0, "en"));
  assert.equal(
    zeroRow.speed,
    new Intl.NumberFormat("en", {
      style: "unit",
      unit: "kilometer-per-hour",
      maximumFractionDigits: 1,
    }).format(0),
  );
});

test("AdminTrackDataSamples renders formatted tabular-nums sample table alongside raw JSON disclosure", () => {
  const payload = [
    {
      index: 0,
      segment_index: 0,
      point: { type: "Point", coordinates: [-3.70379, 40.416775] },
      sample: {
        distanceMeters: 250,
        elevationMeters: 650.2,
        speedMps: 2.5,
      },
    },
    {
      index: 1,
      segment_index: 0,
      point: null,
      sample: {},
    },
  ];

  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
      <AdminTrackDataSamples data={payload} />
    </NextIntlClientProvider>,
  );

  assert.match(html, /<section\b/);
  assert.match(html, /<table\b[^>]*class="[^"]*\btabular-nums\b[^"]*"/);
  assert.ok(html.includes(enMessages.Admin.trackData.title));
  for (const header of Object.values(enMessages.Admin.trackData.columns)) {
    assert.ok(
      html.includes(`>${header}</th>`),
      `Expected table header "${header}"`,
    );
  }
  assert.ok(html.includes("40.416775"));
  assert.ok(html.includes("-3.703790"));
  assert.ok(html.includes(formatTrackDistance(250, "en")));
  assert.ok(html.includes(formatTrackElevation(650.2, "en")));
  assert.ok(
    html.includes(
      new Intl.NumberFormat("en", {
        style: "unit",
        unit: "kilometer-per-hour",
        maximumFractionDigits: 1,
      }).format(9),
    ),
  );
  // Missing sample row renders em-dash cells cleanly.
  assert.ok(html.includes(">—</td>"));

  // Raw JSON inspection disclosure is present with pointer cursor and formatted <pre>.
  assert.match(html, /<details\b/);
  assert.match(html, /<summary\b[^>]*class="[^"]*\bcursor-pointer\b[^"]*"/);
  assert.ok(html.includes(enMessages.Admin.trackData.rawJson));
  assert.match(html, /<pre\b[^>]*class="[^"]*\btabular-nums\b[^"]*"/);
  assert.ok(html.includes("&quot;distanceMeters&quot;: 250"));
});

test("AdminTrackDataSamples localizes headers, empty state, and numeric formatting", () => {
  const emptyHtml = renderToStaticMarkup(
    <NextIntlClientProvider locale="es" timeZone="UTC" messages={esMessages}>
      <AdminTrackDataSamples data={[]} />
    </NextIntlClientProvider>,
  );

  assert.ok(emptyHtml.includes(esMessages.Admin.trackData.title));
  assert.ok(emptyHtml.includes(esMessages.Admin.trackData.empty));
  assert.ok(emptyHtml.includes(esMessages.Admin.trackData.rawJson));
  for (const header of Object.values(esMessages.Admin.trackData.columns)) {
    assert.ok(
      emptyHtml.includes(`>${header}</th>`),
      `Expected Spanish table header "${header}"`,
    );
  }
  assert.match(emptyHtml, /<pre\b[^>]*>\[\]<\/pre>/);
});
