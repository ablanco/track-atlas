export const activityTypes = [
  "walking",
  "hiking",
  "road_running",
  "trail_running",
  "cycling",
  "mountain_biking",
  "ski_touring",
  "cross_country_skiing",
  "snowshoeing",
  "paddling",
  "horse_riding",
  "four_by_four",
  "road_motorcycling",
  "off_road_motorcycling",
  "atv_quad",
  "other",
] as const;
export type ActivityType = (typeof activityTypes)[number];
export type TrackInput = {
  name: string;
  description: string;
  activity: ActivityType;
  difficulty: number;
  tags: string[];
  visibility: "private" | "public";
};
export type TrackField = keyof TrackInput | "file";
export type TrackFieldErrors = Partial<
  Record<TrackField, "required" | "invalid" | "tooLong">
>;
export type TrackErrorCode =
  | "unauthorized"
  | "emailUnconfirmed"
  | "invalidRequest"
  | "invalidMetadata"
  | "invalidFile"
  | "invalidSegment"
  | "unsupportedStructure"
  | "tooLarge"
  | "tooManyPoints"
  | "tooManyTracks"
  | "tooManySegments"
  | "notFound"
  | "quotaExceeded"
  | "forbidden"
  | "conflict"
  | "processing"
  | "processingTimeout"
  | "unavailable";
export class TrackError extends Error {
  readonly segment?: number;
  readonly track?: number;
  constructor(
    readonly code: TrackErrorCode,
    readonly fieldErrors?: TrackFieldErrors,
    metadata?: { segment?: unknown; track?: unknown },
  ) {
    super(code);
    if (
      typeof metadata?.track === "number" &&
      Number.isInteger(metadata.track) &&
      metadata.track >= 1 &&
      metadata.track <= 100
    )
      this.track = metadata.track;
    if (
      code === "invalidSegment" &&
      typeof metadata?.segment === "number" &&
      Number.isInteger(metadata.segment) &&
      metadata.segment >= 1 &&
      metadata.segment <= 100
    )
      this.segment = metadata.segment;
  }
}
export const trackIdPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const TRACK_LIMITS = Object.freeze({
  name: 200,
  description: 5000,
  tags: 10,
  tagLength: 30,
  tagKeyLength: 120,
});
export function trimmedCodePointLength(value: string): number {
  return Array.from(value.trim()).length;
}
export function tagKey(tag: string) {
  return tag.normalize("NFKC").toLowerCase();
}
export function validateTrackEditInput(value: unknown): TrackInput {
  const fields = [
    "name",
    "description",
    "activity",
    "difficulty",
    "tags",
    "visibility",
  ];
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== fields.length ||
    Object.keys(value).some((key) => !fields.includes(key))
  )
    throw new TrackError("invalidRequest");
  return validateTrackInput(value);
}
export function validateTrackInput(value: unknown): TrackInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new TrackError("invalidMetadata");
  const input = value as Record<string, unknown>;
  const fieldErrors: TrackFieldErrors = {};
  function text(field: "name" | "description", max: number) {
    const value = typeof input[field] === "string" ? input[field].trim() : "";
    if (!value) fieldErrors[field] = "required";
    else if (trimmedCodePointLength(value) > max)
      fieldErrors[field] = "tooLong";
    else if (value.includes("\0")) fieldErrors[field] = "invalid";
    return value;
  }
  const name = text("name", TRACK_LIMITS.name),
    description = text("description", TRACK_LIMITS.description);
  const visibility =
    input.visibility === undefined ? "private" : input.visibility;
  if (visibility !== "private" && visibility !== "public")
    fieldErrors.visibility = "invalid";
  const activity = input.activity;
  if (
    typeof activity !== "string" ||
    !activityTypes.includes(activity as ActivityType)
  )
    fieldErrors.activity = activity ? "invalid" : "required";
  const difficulty = input.difficulty;
  if (
    typeof difficulty !== "number" ||
    !Number.isInteger(difficulty) ||
    difficulty < 1 ||
    difficulty > 5
  )
    fieldErrors.difficulty = difficulty ? "invalid" : "required";
  const tags: string[] = [],
    seen = new Set<string>();
  if (!Array.isArray(input.tags)) fieldErrors.tags = "invalid";
  else if (input.tags.length > TRACK_LIMITS.tags) fieldErrors.tags = "tooLong";
  else
    for (const value of input.tags) {
      if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
        fieldErrors.tags = "invalid";
        continue;
      }
      const tag = value.trim(),
        key = tagKey(tag);
      if (
        trimmedCodePointLength(tag) > TRACK_LIMITS.tagLength ||
        Array.from(key).length > TRACK_LIMITS.tagKeyLength
      ) {
        fieldErrors.tags = "tooLong";
        continue;
      }
      if (!seen.has(key)) {
        tags.push(tag);
        seen.add(key);
      }
    }
  if (Object.keys(fieldErrors).length)
    throw new TrackError("invalidMetadata", fieldErrors);
  return {
    name,
    description,
    activity: activity as ActivityType,
    difficulty: difficulty as number,
    tags,
    visibility: visibility as TrackInput["visibility"],
  };
}
