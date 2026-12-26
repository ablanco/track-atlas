"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { useTranslations } from "next-intl";
import { ActivityIcon } from "@/components/activity-icon";
import { activityTypes } from "@/tracks/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import type { ExploreResult } from "@/tracks/explore-types";

type Props = {
  layout?: "toolbar" | "drawer";
  disabled?: boolean;
  query: string;
  bounds: ExploreResult["bounds"];
  isOwner: boolean;
  onChange(change: (params: URLSearchParams) => void): void;
};

type NumericFieldError = "invalidNumber" | "numberTooLarge";

type ParsedNumericDraft =
  | { ok: true; value: string | null; number: number | null }
  | { ok: false; error: NumericFieldError };

function parseNumericDraft(raw: string, badInput: boolean): ParsedNumericDraft {
  if (badInput) return { ok: false, error: "invalidNumber" };
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, value: null, number: null };
  if (!/^\d+(?:\.\d+)?$/.test(trimmed))
    return { ok: false, error: "invalidNumber" };
  const number = Number(trimmed);
  if (!Number.isFinite(number) || number > 1e9)
    return { ok: false, error: "numberTooLarge" };
  if (!/^\d+(?:\.\d+)?$/.test(String(number)))
    return { ok: false, error: "invalidNumber" };
  return { ok: true, value: trimmed, number };
}

function RangeFilter({
  label,
  inline,
  active,
  disabled,
  onOpenChange,
  children,
}: {
  label: string;
  inline?: boolean;
  active: boolean;
  disabled?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  if (inline)
    return (
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="mb-2 text-sm font-medium">{label}</legend>
        {children}
      </fieldset>
    );
  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant={active ? "secondary" : "outline"}
            disabled={disabled}
          />
        }
      >
        {label}
        {active && (
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-current"
          />
        )}
        <CaretDownIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8}>
        <PopoverTitle className="mb-3 text-sm font-semibold tracking-tight">
          {label}
        </PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function ExploreFilters({
  layout = "toolbar",
  query,
  bounds,
  isOwner,
  disabled,
  onChange,
}: Props) {
  const t = useTranslations("Explore");
  const tracks = useTranslations("Tracks");
  const isDrawer = layout === "drawer";
  const params = new URLSearchParams(query);
  const committedMinDistance = params.get("minDistance") ?? "";
  const committedMaxDistance = params.get("maxDistance") ?? "";
  const committedMaxElevation = params.get("maxElevationRange") ?? "";
  const maxDistance = Math.max(0.1, Math.ceil(bounds.maxDistanceKm * 10) / 10);
  const maxElevation = Math.max(1, Math.ceil(bounds.maxElevationRangeMeters));
  const distance = [
    Number(params.get("minDistance") ?? 0),
    Number(params.get("maxDistance") ?? maxDistance),
  ];
  const elevation = [Number(params.get("maxElevationRange") ?? maxElevation)];

  const minDistanceRef = useRef<HTMLInputElement>(null);
  const maxDistanceRef = useRef<HTMLInputElement>(null);
  const maxElevationRef = useRef<HTMLInputElement>(null);
  const pushedMinRef = useRef(new Set<string>());
  const pushedMaxRef = useRef(new Set<string>());
  const pushedElevationRef = useRef(new Set<string>());

  const minDistanceErrorId = useId();
  const maxDistanceErrorId = useId();
  const distanceRangeErrorId = useId();
  const elevationErrorId = useId();

  const [minError, setMinError] = useState<{
    allowed: readonly string[];
    error: NumericFieldError;
  } | null>(null);
  const [maxError, setMaxError] = useState<{
    allowed: readonly string[];
    error: NumericFieldError;
  } | null>(null);
  const [rangeError, setRangeError] = useState<{
    allowedMin: readonly string[];
    allowedMax: readonly string[];
  } | null>(null);
  const [elevationError, setElevationError] = useState<{
    allowed: readonly string[];
    error: NumericFieldError;
  } | null>(null);
  const [distanceResetCount, setDistanceResetCount] = useState(0);
  const [elevationResetCount, setElevationResetCount] = useState(0);

  // History navigation is always external and must sync inputs to the URL.
  useEffect(() => {
    const clearPushed = () => {
      pushedMinRef.current.clear();
      pushedMaxRef.current.clear();
      pushedElevationRef.current.clear();
    };
    window.addEventListener("popstate", clearPushed);
    return () => window.removeEventListener("popstate", clearPushed);
  }, []);

  // Sync only when a field's committed URL value changes externally (slider,
  // Clear filters, history navigation). Unrelated URL updates, scope bounds,
  // and this component's own in-flight pushState commits leave drafts intact.
  useEffect(() => {
    if (pushedMinRef.current.delete(committedMinDistance)) {
      const currentUrl =
        new URLSearchParams(window.location.search).get("minDistance") ?? "";
      if (currentUrl === committedMinDistance) pushedMinRef.current.clear();
      return;
    }
    pushedMinRef.current.clear();
    if (minDistanceRef.current) {
      minDistanceRef.current.value = committedMinDistance;
    }
  }, [committedMinDistance]);

  useEffect(() => {
    if (pushedMaxRef.current.delete(committedMaxDistance)) {
      const currentUrl =
        new URLSearchParams(window.location.search).get("maxDistance") ?? "";
      if (currentUrl === committedMaxDistance) pushedMaxRef.current.clear();
      return;
    }
    pushedMaxRef.current.clear();
    if (maxDistanceRef.current) {
      maxDistanceRef.current.value = committedMaxDistance;
    }
  }, [committedMaxDistance]);

  useEffect(() => {
    if (pushedElevationRef.current.delete(committedMaxElevation)) {
      const currentUrl =
        new URLSearchParams(window.location.search).get("maxElevationRange") ??
        "";
      if (currentUrl === committedMaxElevation)
        pushedElevationRef.current.clear();
      return;
    }
    pushedElevationRef.current.clear();
    if (maxElevationRef.current) {
      maxElevationRef.current.value = committedMaxElevation;
    }
  }, [committedMaxElevation]);

  const activeMinError =
    minError && minError.allowed.includes(committedMinDistance)
      ? minError.error
      : null;
  const activeMaxError =
    maxError && maxError.allowed.includes(committedMaxDistance)
      ? maxError.error
      : null;
  const activeRangeError = Boolean(
    rangeError &&
    rangeError.allowedMin.includes(committedMinDistance) &&
    rangeError.allowedMax.includes(committedMaxDistance),
  );
  const activeElevationError =
    elevationError && elevationError.allowed.includes(committedMaxElevation)
      ? elevationError.error
      : null;

  function change(key: string, value: string | null) {
    onChange((next) => {
      if (value === null) next.delete(key);
      else next.set(key, value);
      next.delete("page");
    });
  }
  function toggle(key: string, value: string) {
    onChange((next) => {
      const selected = next.getAll(key);
      next.delete(key);
      for (const item of selected.includes(value)
        ? selected.filter((x) => x !== value)
        : [...selected, value])
        next.append(key, item);
      next.delete("page");
    });
  }
  function clearDistanceErrors() {
    setMinError(null);
    setMaxError(null);
    setRangeError(null);
  }
  function commitDistance(values: number[]) {
    pushedMinRef.current.clear();
    pushedMaxRef.current.clear();
    clearDistanceErrors();
    setDistanceResetCount((count) => count + 1);
    onChange((next) => {
      const [min, max] = values;
      if (min > 0) next.set("minDistance", String(min));
      else next.delete("minDistance");
      if (max < maxDistance) next.set("maxDistance", String(max));
      else next.delete("maxDistance");
      next.delete("page");
    });
  }
  function commitDistanceInputs(source: "min" | "max") {
    const minInput = minDistanceRef.current;
    const maxInput = maxDistanceRef.current;
    if (!minInput || !maxInput) return;

    const urlParams = new URLSearchParams(window.location.search);
    const urlMin = urlParams.get("minDistance") ?? "";
    const urlMax = urlParams.get("maxDistance") ?? "";
    const allowedMin = [committedMinDistance, urlMin];
    const allowedMax = [committedMaxDistance, urlMax];

    const minParsed = parseNumericDraft(
      minInput.value,
      minInput.validity.badInput,
    );
    const maxParsed = parseNumericDraft(
      maxInput.value,
      maxInput.validity.badInput,
    );

    if (source === "min" && !minParsed.ok) {
      setMinError({ allowed: allowedMin, error: minParsed.error });
      setRangeError(null);
      return;
    }
    if (source === "max" && !maxParsed.ok) {
      setMaxError({ allowed: allowedMax, error: maxParsed.error });
      setRangeError(null);
      return;
    }

    const committedMinNumber = urlMin === "" ? null : Number(urlMin);
    const committedMaxNumber = urlMax === "" ? null : Number(urlMax);
    const effectiveMin = minParsed.ok ? minParsed.number : committedMinNumber;
    const effectiveMax = maxParsed.ok ? maxParsed.number : committedMaxNumber;

    setMinError(
      minParsed.ok ? null : { allowed: allowedMin, error: minParsed.error },
    );
    setMaxError(
      maxParsed.ok ? null : { allowed: allowedMax, error: maxParsed.error },
    );

    if (
      effectiveMin !== null &&
      effectiveMax !== null &&
      effectiveMin > effectiveMax
    ) {
      setRangeError({ allowedMin, allowedMax });
      return;
    }

    setRangeError(null);

    const normalizedMin =
      minParsed.ok && minParsed.number !== null ? String(minParsed.number) : "";
    const normalizedMax =
      maxParsed.ok && maxParsed.number !== null ? String(maxParsed.number) : "";
    const minChanged = minParsed.ok && normalizedMin !== urlMin;
    const maxChanged = maxParsed.ok && normalizedMax !== urlMax;

    if (!minChanged && !maxChanged) return;

    onChange((next) => {
      if (minParsed.ok) {
        if (minParsed.value === null) next.delete("minDistance");
        else next.set("minDistance", minParsed.value);
      }
      if (maxParsed.ok) {
        if (maxParsed.value === null) next.delete("maxDistance");
        else next.set("maxDistance", maxParsed.value);
      }
      next.delete("page");
    });

    const afterParams = new URLSearchParams(window.location.search);
    if (minChanged) {
      const afterMin = afterParams.get("minDistance") ?? "";
      if (afterMin === normalizedMin) {
        if (afterMin === committedMinDistance) pushedMinRef.current.clear();
        else pushedMinRef.current.add(afterMin);
      }
    }
    if (maxChanged) {
      const afterMax = afterParams.get("maxDistance") ?? "";
      if (afterMax === normalizedMax) {
        if (afterMax === committedMaxDistance) pushedMaxRef.current.clear();
        else pushedMaxRef.current.add(afterMax);
      }
    }
  }
  function commitElevationInput() {
    const input = maxElevationRef.current;
    if (!input) return;
    const urlElevation =
      new URLSearchParams(window.location.search).get("maxElevationRange") ??
      "";
    const parsed = parseNumericDraft(input.value, input.validity.badInput);
    if (!parsed.ok) {
      setElevationError({
        allowed: [committedMaxElevation, urlElevation],
        error: parsed.error,
      });
      return;
    }
    setElevationError(null);
    const normalized = parsed.number === null ? "" : String(parsed.number);
    if (normalized === urlElevation) return;
    change("maxElevationRange", parsed.value);
    const afterElevation =
      new URLSearchParams(window.location.search).get("maxElevationRange") ??
      "";
    if (afterElevation === normalized) {
      if (afterElevation === committedMaxElevation)
        pushedElevationRef.current.clear();
      else pushedElevationRef.current.add(afterElevation);
    }
  }

  const minDistanceInvalid = Boolean(activeMinError || activeRangeError);
  const maxDistanceInvalid = Boolean(activeMaxError || activeRangeError);
  const minDistanceDescribedBy =
    [
      activeMinError ? minDistanceErrorId : null,
      activeRangeError ? distanceRangeErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const maxDistanceDescribedBy =
    [
      activeMaxError ? maxDistanceErrorId : null,
      activeRangeError ? distanceRangeErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <>
      <Select
        multiple
        value={params.getAll("activity")}
        disabled={disabled}
        onValueChange={(values) =>
          onChange((next) => {
            next.delete("activity");
            for (const value of values) next.append("activity", value);
            next.delete("page");
          })
        }
      >
        <SelectTrigger
          aria-label={tracks("activity")}
          className={isDrawer ? "min-h-11 w-full" : undefined}
        >
          {tracks("activity")}
          {params.getAll("activity").length > 0 && (
            <span className="rounded bg-muted px-1 text-xs tabular-nums">
              {params.getAll("activity").length}
            </span>
          )}
        </SelectTrigger>
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          className="w-56"
        >
          {activityTypes.map((activity) => (
            <SelectItem key={activity} value={activity}>
              <ActivityIcon activity={activity} />
              {tracks(`activities.${activity}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <fieldset
        disabled={disabled}
        className="relative flex shrink-0 items-center gap-2"
      >
        <legend className="sr-only">{tracks("difficulty")}</legend>
        <span aria-hidden="true" className="text-sm">
          {tracks("difficulty")}
        </span>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <Button
              type="button"
              size="sm"
              className={
                isDrawer ? "min-h-11 min-w-11 tabular-nums" : "tabular-nums"
              }
              variant={
                params.getAll("difficulty").includes(String(value))
                  ? "secondary"
                  : "outline"
              }
              key={value}
              aria-label={t("difficultyValue", { value })}
              aria-pressed={params.getAll("difficulty").includes(String(value))}
              onClick={() => toggle("difficulty", String(value))}
            >
              {value}
            </Button>
          ))}
        </div>
      </fieldset>
      {isOwner && (
        <fieldset disabled={disabled} className="relative shrink-0">
          <legend className="sr-only">{tracks("visibility")}</legend>
          <div className="flex gap-2">
            {(["all", "public", "private"] as const).map((value) => (
              <Button
                type="button"
                key={value}
                size="sm"
                className={isDrawer ? "min-h-11" : undefined}
                variant={
                  (params.get("visibility") ?? "all") === value
                    ? "secondary"
                    : "outline"
                }
                aria-pressed={(params.get("visibility") ?? "all") === value}
                onClick={() =>
                  change("visibility", value === "all" ? null : value)
                }
              >
                {t(value)}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      <RangeFilter
        inline={isDrawer}
        label={t("distance")}
        active={params.has("minDistance") || params.has("maxDistance")}
        disabled={disabled}
        onOpenChange={clearDistanceErrors}
      >
        <Slider
          min={0}
          max={maxDistance}
          step={0.1}
          key={JSON.stringify([distance, maxDistance])}
          defaultValue={distance.map((v) => Math.min(maxDistance, v))}
          labels={[t("minDistance"), t("maxDistance")]}
          onValueCommitted={commitDistance}
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="grid content-start gap-1">
            <label className="grid gap-1 text-sm">
              {t("minDistance")}
              <Input
                ref={minDistanceRef}
                key={distanceResetCount}
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                className={isDrawer ? "min-h-11 tabular-nums" : "tabular-nums"}
                aria-label={t("minDistance")}
                aria-invalid={minDistanceInvalid}
                aria-describedby={minDistanceDescribedBy}
                defaultValue={committedMinDistance}
                placeholder={t("unlimited")}
                onInput={() => {
                  setMinError(null);
                  setRangeError(null);
                }}
                onBlur={() => commitDistanceInputs("min")}
                onKeyDown={(event) => {
                  if (event.key === "Enter") commitDistanceInputs("min");
                }}
              />
            </label>
            {activeMinError && (
              <p
                id={minDistanceErrorId}
                role="alert"
                className="text-xs text-destructive"
              >
                {t(activeMinError)}
              </p>
            )}
          </div>
          <div className="grid content-start gap-1">
            <label className="grid gap-1 text-sm">
              {t("maxDistance")}
              <Input
                ref={maxDistanceRef}
                key={distanceResetCount}
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                className={isDrawer ? "min-h-11 tabular-nums" : "tabular-nums"}
                aria-label={t("maxDistance")}
                aria-invalid={maxDistanceInvalid}
                aria-describedby={maxDistanceDescribedBy}
                defaultValue={committedMaxDistance}
                placeholder={t("unlimited")}
                onInput={() => {
                  setMaxError(null);
                  setRangeError(null);
                }}
                onBlur={() => commitDistanceInputs("max")}
                onKeyDown={(event) => {
                  if (event.key === "Enter") commitDistanceInputs("max");
                }}
              />
            </label>
            {activeMaxError && (
              <p
                id={maxDistanceErrorId}
                role="alert"
                className="text-xs text-destructive"
              >
                {t(activeMaxError)}
              </p>
            )}
          </div>
        </div>
        {activeRangeError && (
          <p
            id={distanceRangeErrorId}
            role="alert"
            className="mt-1.5 text-xs text-destructive"
          >
            {t("invalidDistanceRange")}
          </p>
        )}
      </RangeFilter>
      <RangeFilter
        inline={isDrawer}
        label={t("elevation")}
        active={params.has("maxElevationRange")}
        disabled={disabled}
        onOpenChange={() => setElevationError(null)}
      >
        <Slider
          min={0}
          max={maxElevation}
          step={1}
          key={JSON.stringify([elevation, maxElevation])}
          defaultValue={elevation.map((v) => Math.min(maxElevation, v))}
          labels={[t("maxElevation")]}
          onValueCommitted={(values) => {
            pushedElevationRef.current.clear();
            setElevationError(null);
            setElevationResetCount((count) => count + 1);
            change(
              "maxElevationRange",
              values[0] >= maxElevation ? null : String(values[0]),
            );
          }}
        />
        <label className="grid gap-1 text-sm">
          {t("maxElevation")}
          <Input
            ref={maxElevationRef}
            key={elevationResetCount}
            type="number"
            inputMode="decimal"
            min={0}
            step={1}
            className={isDrawer ? "min-h-11 tabular-nums" : "tabular-nums"}
            aria-label={t("maxElevation")}
            aria-invalid={Boolean(activeElevationError)}
            aria-describedby={
              activeElevationError ? elevationErrorId : undefined
            }
            defaultValue={committedMaxElevation}
            placeholder={t("unlimited")}
            onInput={() => setElevationError(null)}
            onBlur={commitElevationInput}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitElevationInput();
            }}
          />
        </label>
        {activeElevationError && (
          <p
            id={elevationErrorId}
            role="alert"
            className="mt-1.5 text-xs text-destructive"
          >
            {t(activeElevationError)}
          </p>
        )}
        <p className="mt-1 text-xs text-pretty text-muted-foreground">
          {t("elevationHint")}
        </p>
      </RangeFilter>
      <Button
        type="button"
        variant="outline"
        className={isDrawer ? "min-h-11 shrink-0" : "shrink-0"}
        disabled={disabled}
        onClick={() => {
          pushedMinRef.current.clear();
          pushedMaxRef.current.clear();
          pushedElevationRef.current.clear();
          clearDistanceErrors();
          setElevationError(null);
          setDistanceResetCount((count) => count + 1);
          setElevationResetCount((count) => count + 1);
          onChange((next) => {
            for (const key of [...next.keys()]) next.delete(key);
          });
        }}
      >
        {t("clear")}
      </Button>
    </>
  );
}
