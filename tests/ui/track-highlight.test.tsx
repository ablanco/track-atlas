import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createTrackHighlightStore,
  TrackHighlightProvider,
  useActiveTrackSampleIndex,
  useTrackHighlightStore,
} from "@/components/track-highlight-context";

test("createTrackHighlightStore manages active sample index, validates bounds, and deduplicates notifications", () => {
  const store = createTrackHighlightStore();
  assert.equal(store.getSnapshot(), null);

  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });

  // Setting null when already null is a no-op.
  store.setActiveSampleIndex(null);
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 0);

  // Invalid inputs normalize to null and do not fire while already null.
  for (const invalid of [
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    -Infinity,
  ]) {
    store.setActiveSampleIndex(invalid);
    assert.equal(store.getSnapshot(), null);
    assert.equal(notifications, 0);
  }

  // Valid non-negative integer updates snapshot and notifies once.
  store.setActiveSampleIndex(0);
  assert.equal(store.getSnapshot(), 0);
  assert.equal(notifications, 1);

  // Repeating the same value (including -0) is a no-op.
  store.setActiveSampleIndex(0);
  store.setActiveSampleIndex(-0);
  assert.equal(store.getSnapshot(), 0);
  assert.equal(notifications, 1);

  // Moving to another sample index notifies once.
  store.setActiveSampleIndex(42);
  assert.equal(store.getSnapshot(), 42);
  assert.equal(notifications, 2);

  // Invalid input from an active state resets to null and notifies once.
  store.setActiveSampleIndex(-3);
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 3);

  // Unsubscribed listeners are no longer notified.
  unsubscribe();
  store.setActiveSampleIndex(7);
  assert.equal(store.getSnapshot(), 7);
  assert.equal(notifications, 3);
});

test("highlight hooks fall back safely to null outside TrackHighlightProvider", () => {
  function StandaloneProbe() {
    const store = useTrackHighlightStore();
    const index = useActiveTrackSampleIndex();
    return (
      <output>
        {store === null ? "no-store" : "has-store"}:{String(index)}
      </output>
    );
  }

  const html = renderToStaticMarkup(<StandaloneProbe />);
  assert.equal(html, "<output>no-store:null</output>");
});

test("TrackHighlightProvider supplies a shared store with null initial snapshot without extra DOM", () => {
  const seenStores: unknown[] = [];

  function Consumer({ label }: { label: string }) {
    const store = useTrackHighlightStore();
    const index = useActiveTrackSampleIndex();
    seenStores.push(store);
    return (
      <span>
        {label}:{String(index)}
      </span>
    );
  }

  const html = renderToStaticMarkup(
    <TrackHighlightProvider>
      <Consumer label="chart" />
      <Consumer label="map" />
    </TrackHighlightProvider>,
  );

  assert.equal(html, "<span>chart:null</span><span>map:null</span>");
  assert.equal(seenStores.length, 2);
  assert.notEqual(seenStores[0], null);
  assert.equal(seenStores[0], seenStores[1]);
});
