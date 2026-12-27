import { safeLegalDestination } from "./destination";

export type RenewalPageState =
  | { status: "redirect"; destination: string }
  | { status: "unavailable" }
  | { status: "ready"; destination: string };

export type RenewalPageQueryDeps<Db> = {
  locale: string;
  token: string | undefined;
  returnTo: string | undefined;
  getDb: () => Db;
  findSessionIdentity: (db: Db, token: string | undefined) => Promise<unknown>;
  findSessionUser: (db: Db, token: string | undefined) => Promise<unknown>;
};

export async function loadRenewalPageState<Db>({
  locale,
  token,
  returnTo,
  getDb,
  findSessionIdentity,
  findSessionUser,
}: RenewalPageQueryDeps<Db>): Promise<RenewalPageState> {
  let identity: unknown;
  let user: unknown;
  try {
    const db = getDb();
    identity = await findSessionIdentity(db, token);
    if (identity) user = await findSessionUser(db, token);
  } catch {
    return { status: "unavailable" };
  }
  if (!identity) return { status: "redirect", destination: `/${locale}` };
  const destination = safeLegalDestination(returnTo, locale);
  if (user) return { status: "redirect", destination };
  return { status: "ready", destination };
}

export async function resolveRenewalPage<Db>(
  options: RenewalPageQueryDeps<Db> & {
    redirect: (url: string) => never;
  },
): Promise<
  { status: "unavailable" } | { status: "ready"; destination: string }
> {
  const state = await loadRenewalPageState(options);
  if (state.status === "redirect") options.redirect(state.destination);
  return state;
}
