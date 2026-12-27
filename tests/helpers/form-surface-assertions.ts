import { expect, type Locator } from "@playwright/test";

export const FORM_SURFACE_COLORS = {
  light: {
    background: "#f7f8f4",
    card: "#ffffff",
    inputSurface: "#ffffff",
    hover: "color-mix(in oklab, #e7efea 50%, transparent)",
    primary: "#073b53",
    inputBorder: "#779294",
    ring: "#137b69",
    destructive: "oklch(0.577 0.245 27.325)",
  },
  dark: {
    background: "#071f2b",
    card: "#0d2e3b",
    inputSurface: "color-mix(in oklab, #5b858b 30%, transparent)",
    hover: "color-mix(in oklab, #5b858b 50%, transparent)",
    primary: "#a9e7d3",
    inputBorder: "#5b858b",
    ring: "#64c8a8",
    destructive: "oklch(0.704 0.191 22.216)",
  },
  transparent: "rgba(0, 0, 0, 0)",
} as const;

// Normalize CSS Color 4 values (lab/oklch/color-mix) through the browser's color engine.
export async function expectColor(
  locator: Locator,
  property: string,
  expected: string,
  pseudoElement?: string,
) {
  await expect
    .poll(
      () =>
        locator.evaluate(
          (element, { property, expected, pseudoElement }) => {
            const context = document.createElement("canvas").getContext("2d")!;
            const computedStyle = pseudoElement
              ? getComputedStyle(element, pseudoElement)
              : getComputedStyle(element);
            const colors = [
              computedStyle.getPropertyValue(property),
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
          { property, expected, pseudoElement },
        ),
      {
        message: `${pseudoElement ? `${pseudoElement} ` : ""}${property} should render as ${expected}`,
      },
    )
    .toBe("match");
}

export async function readBoxShadow(locator: Locator) {
  return locator.evaluate((element) => getComputedStyle(element).boxShadow);
}

export async function expectRingDelta(
  locator: Locator,
  restingShadow: string,
  expectedBorderColor: string,
) {
  await expectColor(locator, "border-top-color", expectedBorderColor);
  await expect
    .poll(
      async () => {
        const boxShadow = await readBoxShadow(locator);
        return boxShadow !== "none" && boxShadow !== restingShadow;
      },
      {
        message: `box-shadow should paint a ring distinct from resting shadow (${restingShadow})`,
      },
    )
    .toBe(true);
}

export async function expectFocusRing(
  locator: Locator,
  options: {
    focusTarget?: Locator;
    trigger?: () => Promise<void>;
    expectedBorderColor?: string;
    blurAfter?: boolean;
  } = {},
) {
  const {
    focusTarget = locator,
    trigger = () => focusTarget.focus(),
    expectedBorderColor = FORM_SURFACE_COLORS.light.ring,
    blurAfter = false,
  } = options;
  const restingShadow = await readBoxShadow(locator);
  await trigger();
  await expect(focusTarget).toBeFocused();
  await expectRingDelta(locator, restingShadow, expectedBorderColor);
  if (blurAfter) {
    await focusTarget.blur();
    await expect.poll(() => readBoxShadow(locator)).toBe(restingShadow);
  }
}

export async function expectInvalidRing(
  locator: Locator,
  trigger: () => Promise<void>,
  expectedBorderColor: string = FORM_SURFACE_COLORS.light.destructive,
) {
  const restingShadow = await readBoxShadow(locator);
  await trigger();
  await expect(locator).toHaveAttribute("aria-invalid", "true");
  await expectRingDelta(locator, restingShadow, expectedBorderColor);
}
