"use client";

import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";

const EMPTY_VALUE = "—";
const MPS_TO_KMH = 3.6;

export type ParsedTrackDataSample = {
  index: number | null;
  segmentIndex: number | null;
  latitude: number | null;
  longitude: number | null;
  distanceMeters: number | null;
  elevationMeters: number | null;
  speedMps: number | null;
};

export type FormattedTrackDataSample = {
  index: string;
  segmentIndex: string;
  latitude: string;
  longitude: string;
  distance: string;
  elevation: string;
  speed: string;
};

type TrackDataFormatters = {
  integer: Intl.NumberFormat;
  coordinate: Intl.NumberFormat;
  speed: Intl.NumberFormat;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Object.is(value, -0) ? 0 : value;
}

function createTrackDataFormatters(locale: string): TrackDataFormatters {
  return {
    integer: new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
    coordinate: new Intl.NumberFormat(locale, {
      minimumFractionDigits: 6,
      maximumFractionDigits: 6,
    }),
    speed: new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "kilometer-per-hour",
      maximumFractionDigits: 1,
    }),
  };
}

export function parseTrackDataSampleRow(raw: unknown): ParsedTrackDataSample {
  if (!isRecord(raw)) {
    return {
      index: null,
      segmentIndex: null,
      latitude: null,
      longitude: null,
      distanceMeters: null,
      elevationMeters: null,
      speedMps: null,
    };
  }

  const point = isRecord(raw.point) ? raw.point : null;
  const coordinates =
    point && Array.isArray(point.coordinates) && point.coordinates.length >= 2
      ? point.coordinates
      : null;
  const sample = isRecord(raw.sample) ? raw.sample : null;

  return {
    index: finiteNumber(raw.index),
    segmentIndex: finiteNumber(raw.segment_index),
    latitude: coordinates ? finiteNumber(coordinates[1]) : null,
    longitude: coordinates ? finiteNumber(coordinates[0]) : null,
    distanceMeters: sample ? finiteNumber(sample.distanceMeters) : null,
    elevationMeters: sample ? finiteNumber(sample.elevationMeters) : null,
    speedMps: sample ? finiteNumber(sample.speedMps) : null,
  };
}

export function formatTrackDataSampleRow(
  raw: unknown,
  locale: string,
  formatters: TrackDataFormatters = createTrackDataFormatters(locale),
): FormattedTrackDataSample {
  const parsed = parseTrackDataSampleRow(raw);
  const speedKmh =
    parsed.speedMps === null
      ? null
      : finiteNumber(parsed.speedMps * MPS_TO_KMH);

  return {
    index:
      parsed.index === null
        ? EMPTY_VALUE
        : formatters.integer.format(parsed.index),
    segmentIndex:
      parsed.segmentIndex === null
        ? EMPTY_VALUE
        : formatters.integer.format(parsed.segmentIndex),
    latitude:
      parsed.latitude === null
        ? EMPTY_VALUE
        : formatters.coordinate.format(parsed.latitude),
    longitude:
      parsed.longitude === null
        ? EMPTY_VALUE
        : formatters.coordinate.format(parsed.longitude),
    distance:
      parsed.distanceMeters === null
        ? EMPTY_VALUE
        : formatTrackDistance(parsed.distanceMeters, locale),
    elevation:
      parsed.elevationMeters === null
        ? EMPTY_VALUE
        : formatTrackElevation(parsed.elevationMeters, locale),
    speed: speedKmh === null ? EMPTY_VALUE : formatters.speed.format(speedKmh),
  };
}

export function AdminTrackDataSamples({ data }: { data: unknown[] }) {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const headingId = useId();
  const formatters = createTrackDataFormatters(locale);

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2
        id={headingId}
        className="text-lg font-semibold tracking-tight text-balance"
      >
        {t("trackData.title")}
      </h2>
      <div className="overflow-x-auto rounded-xl border border-border/60 bg-card shadow-xs">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.index")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.segment")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.latitude")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.longitude")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.distance")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.elevation")}
              </th>
              <th scope="col" className="whitespace-nowrap p-3 font-medium">
                {t("trackData.columns.speed")}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((item, rowIndex) => {
              const row = formatTrackDataSampleRow(item, locale, formatters);
              return (
                <tr
                  key={`${row.index}-${rowIndex}`}
                  className="border-t border-border/60 transition-colors duration-150 hover:bg-muted/40"
                >
                  <td className="whitespace-nowrap p-3">{row.index}</td>
                  <td className="whitespace-nowrap p-3">{row.segmentIndex}</td>
                  <td className="whitespace-nowrap p-3">{row.latitude}</td>
                  <td className="whitespace-nowrap p-3">{row.longitude}</td>
                  <td className="whitespace-nowrap p-3">{row.distance}</td>
                  <td className="whitespace-nowrap p-3">{row.elevation}</td>
                  <td className="whitespace-nowrap p-3">{row.speed}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!data.length && (
          <div className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {t("trackData.empty")}
            </p>
          </div>
        )}
      </div>
      <details className="group rounded-xl border border-border/60 bg-card shadow-xs">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span>{t("trackData.rawJson")}</span>
          <CaretDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform duration-200 group-open:rotate-180"
          />
        </summary>
        <div className="border-t border-border/60 p-4">
          <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed tabular-nums">
            {JSON.stringify(data, null, 2)}
          </pre>
        </div>
      </details>
    </section>
  );
}
