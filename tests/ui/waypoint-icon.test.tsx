import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BinocularsIcon } from "@phosphor-icons/react/dist/csr/Binoculars";
import { DropIcon } from "@phosphor-icons/react/dist/csr/Drop";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import { MountainsIcon } from "@phosphor-icons/react/dist/csr/Mountains";
import { WaypointIcon } from "@/components/waypoint-icon";
import type { WaypointCategory } from "@/tracks/geometry";

const ALL_CATEGORIES: WaypointCategory[] = [
  "generic",
  "drinkingWater",
  "shelter",
  "viewpoint",
  "parking",
  "food",
  "accommodation",
  "campsite",
  "summit",
  "toilets",
  "shower",
  "picnicArea",
  "information",
  "warning",
  "restrictedArea",
  "waterSource",
  "pharmacy",
  "supplies",
  "fuel",
  "vehicleRepair",
  "forest",
  "park",
  "beach",
  "bridge",
  "cyclingTrail",
  "telephone",
  "anchorage",
  "bank",
  "building",
  "car",
  "crossing",
  "exit",
  "transport",
  "house",
  "road",
  "tunnel",
];

test("WaypointIcon renders regular-weight aria-hidden SVGs with accurate data-poi-category for all categories", () => {
  for (const category of ALL_CATEGORIES) {
    const html = renderToStaticMarkup(
      <WaypointIcon category={category} size={20} />,
    );
    assert.match(html, /^<svg\b/);
    assert.match(html, /\baria-hidden="true"/);
    assert.match(html, new RegExp(`\\bdata-poi-category="${category}"`));
    assert.match(html, /\bwidth="20"/);
    assert.match(html, /\bheight="20"/);
    assert.match(html, /\bclass="[^"]*\bshrink-0\b[^"]*"/);
  }
});

test("WaypointIcon uses regular-weight category icons matching the Phosphor CSR icon set", () => {
  assert.equal(
    renderToStaticMarkup(<WaypointIcon category="drinkingWater" size={24} />),
    renderToStaticMarkup(
      <DropIcon
        size={24}
        weight="regular"
        aria-hidden="true"
        data-poi-category="drinkingWater"
        className="shrink-0"
      />,
    ),
  );

  assert.equal(
    renderToStaticMarkup(<WaypointIcon category="viewpoint" size={16} />),
    renderToStaticMarkup(
      <BinocularsIcon
        size={16}
        weight="regular"
        aria-hidden="true"
        data-poi-category="viewpoint"
        className="shrink-0"
      />,
    ),
  );

  assert.equal(
    renderToStaticMarkup(<WaypointIcon category="summit" size={18} />),
    renderToStaticMarkup(
      <MountainsIcon
        size={18}
        weight="regular"
        aria-hidden="true"
        data-poi-category="summit"
        className="shrink-0"
      />,
    ),
  );
});

test("WaypointIcon falls back to regular-weight generic MapPinIcon for unknown or inherited keys", () => {
  const expectedGeneric = renderToStaticMarkup(
    <MapPinIcon
      size={20}
      weight="regular"
      aria-hidden="true"
      data-poi-category="generic"
      className="shrink-0"
    />,
  );

  for (const invalid of ["unknownCategory", "toString", "constructor"]) {
    const html = renderToStaticMarkup(
      <WaypointIcon
        category={invalid as unknown as WaypointCategory}
        size={20}
      />,
    );
    assert.equal(html, expectedGeneric);
  }
});

test("WaypointIcon merges custom className with default shrink-0", () => {
  const html = renderToStaticMarkup(
    <WaypointIcon
      category="generic"
      size={16}
      className="text-primary opacity-80"
    />,
  );
  const classMatch = html.match(/\bclass="([^"]*)"/);
  assert.ok(classMatch);
  const tokens = new Set(classMatch[1].split(/\s+/).filter(Boolean));
  assert.equal(tokens.has("shrink-0"), true);
  assert.equal(tokens.has("text-primary"), true);
  assert.equal(tokens.has("opacity-80"), true);
});
