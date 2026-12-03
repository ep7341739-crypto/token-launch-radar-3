// Token Radar's model, version radar-3: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every other
// genuine pre-token protocol the snapshot holds: a protocol is rankable when its record carries no
// token and it is not a wrapped, staked or bridged product of a token that already trades, a versioned
// pool, or an exchange. That is the watchlist's own rule, applied to the whole snapshot instead of
// only to the floor, so WBTC, Binance staked ETH, USDT0 and their kind never rank as token launches.
//
// Implied value is calibrated from the snapshot's own live-token market, at run time, not from a
// constant written here:
//
//   live set   every protocol that records a token, with a market cap and a TVL, outside CEX,
//              whose mcap / TVL lies between 0.001 and 20
//   fit        log(mcap / TVL) = a + b * log(TVL), least squares over the live set
//   multiple   exp(a + b * log(TVL)), clamped to [0.01, 1.0]
//   growth     clamp(change_7d, -60, 120) per cent; growthMult = 1 + (growth / 100) * 0.25
//   maturity   0.8 + min(age_days, 1095) / 1095 * 0.2   (age_days unknown: 365)
//   implied    max(1, round(TVL * multiple * growthMult * maturity))
//
// The fit is the model's whole point: the live market's own numbers say a token's market cap grows
// far slower than the TVL behind it (the fitted slope is about -0.43, so implied value grows roughly
// as TVL^0.57), and the band medians say the same thing in plain sight (about 0.41 below $50M of TVL,
// 0.17 at $50-200M, 0.04 at $200M-1B, 0.02 above $1B). Growth and age, by contrast, barely move the
// live multiple at all, so they nudge the value instead of driving it: a growth weight of 0.25 and a
// maturity range of 0.2. No protocol name is ever special-cased: the same function scores every row.
//
// What radar-3 adds over radar-2 is proof, not a new model: every row carries where its figures came
// from (the DefiLlama protocol index, the protocol's own page, the snapshot date), so a reader can
// check any number without trusting the dashboard. The fitted numbers are unchanged in method; the
// board they produce is the same ranking the same snapshot gives.
//
// The fit is weak (R^2 about 0.15), because live multiples scatter widely inside every band. The band
// medians are the robust evidence, and the fitted multiple is a market average, not a promise for any
// one protocol. The dashboard says so, and says what it does not yet know: whether a protocol will
// ever issue a token, what a launch price would be, and what its TVL will do after the snapshot date.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's fitted parameters, computed from the snapshot at run time. */
export interface ModelParams {
  fit_intercept: number;
  fit_slope: number;
  fit_r2: number;
  fit_n: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_min: number;
  multiple_max: number;
}

/** One TVL band of the live market, with its trimmed median multiple. */
export interface CalibrationBand {
  lo_usd: number;
  hi_usd: number | null;
  n: number;
  median: number;
}

/** What the live market says, so the dashboard can show its working. */
export interface Calibration {
  live_n: number;
  overall_median: number;
  growth_corr: number;
  age_corr: number;
  bands: CalibrationBand[];
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** The growth and maturity weights: small, because the live market says they barely move the multiple. */
export const GROWTH_WEIGHT = 0.25;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;
export const MATURITY_FLOOR = 0.8;
export const MATURITY_RANGE = 0.2;
export const MATURITY_DAYS = 1095;
export const UNKNOWN_AGE_DAYS = 365;
/** The fitted multiple's sanity bounds: the fit never reaches them on this snapshot. */
export const MULTIPLE_MIN = 0.01;
export const MULTIPLE_MAX = 1.0;
/** A live multiple outside this range is an outlier and leaves the fit. */
export const FIT_MULTIPLE_MIN = 0.001;
export const FIT_MULTIPLE_MAX = 20;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Where a row's figures come from: the source, the protocol's own page, and the snapshot date. */
export const PROOF_SOURCE = 'DefiLlama protocol index';

/** A row's proof: source, URL and date, so any number on the board can be checked. */
export function proofUrl(slug: string): string {
  return `https://defillama.com/protocol/${slug}`;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with its farm plan, its model breakdown, its proof, and whether it is on the watchlist. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  watchlist: boolean;
  proof_source: string;
  proof_url: string;
  proof_date: string;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the fit, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelParams;
  model_version: string;
  calibration: Calibration;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word wrapped, staked or staking in the name: a product of a token that already trades. */
const WRAPPED_OR_STAKED = /\b(wrapped|staked|staking)\b/i;
/** An exchange's name at the start of the name: the exchange's own product, not a launch. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** Categories that are a wrapped, staked or bridged product, or an exchange itself. */
const NOT_A_LAUNCH = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is a wrapped, staked or bridged product, a versioned pool, or an exchange. */
export function isNotALaunch(p: SnapshotProtocol): boolean {
  if (p.category !== null && NOT_A_LAUNCH.has(p.category)) return true;
  if (VERSIONED.test(p.name)) return true;
  if (WRAPPED_OR_STAKED.test(p.name)) return true;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return true;
  return false;
}

/** Whether a protocol is one the board may rank: pre-token and a genuine launch, not a product of one. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isNotALaunch(p);
}

/** The median of a sorted array, or null when it is empty. */
function medianOf(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The median after trimming the outer tenth on each side (when there are enough values to trim). */
function trimmedMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length <= 20) return medianOf(sorted);
  const cut = Math.floor(sorted.length * 0.1);
  return medianOf(sorted.slice(cut, sorted.length - cut));
}

/** Pearson's correlation between two equal-length arrays, or null when it cannot be computed. */
function correlation(xs: number[], ys: number[]): number | null {
  if (xs.length < 3 || xs.length !== ys.length) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  if (vx === 0 || vy === 0) return null;
  return cov / Math.sqrt(vx * vy);
}

/**
 * The calibration: the live market's own multiples, the least-squares fit of log(multiple) on
 * log(TVL), the band medians that show the fit tracks the data, and how little growth and age move
 * the multiple. All of it is computed from the snapshot at run time.
 */
export function calibrate(snapshot: Snapshot): { params: ModelParams; calibration: Calibration } {
  const live = snapshot.protocols.filter(
    (p) =>
      !isPreToken(p) &&
      p.category !== 'CEX' &&
      p.mcap_usd !== null &&
      p.mcap_usd > 0 &&
      p.tvl_usd > 0 &&
      p.mcap_usd / p.tvl_usd >= FIT_MULTIPLE_MIN &&
      p.mcap_usd / p.tvl_usd <= FIT_MULTIPLE_MAX,
  );
  if (live.length < 10) throw new SnapshotError(`calibration needs at least 10 live-token protocols, found ${live.length}`);
  const xs = live.map((p) => Math.log(p.tvl_usd));
  const ys = live.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  const slope = vx === 0 ? 0 : cov / vx;
  const intercept = my - slope * mx;
  let ssRes = 0;
  for (let i = 0; i < n; i++) ssRes += (ys[i]! - (intercept + slope * xs[i]!)) ** 2;
  const r2 = vy === 0 ? 0 : Math.max(0, 1 - ssRes / vy);

  const bandEdges: Array<[number, number | null]> = [
    [0, 50_000_000],
    [50_000_000, 200_000_000],
    [200_000_000, 1_000_000_000],
    [1_000_000_000, null],
  ];
  const bands: CalibrationBand[] = bandEdges.map(([lo, hi]) => {
    const values = live
      .filter((p) => p.tvl_usd >= lo && (hi === null || p.tvl_usd < hi))
      .map((p) => p.mcap_usd! / p.tvl_usd);
    return { lo_usd: lo, hi_usd: hi, n: values.length, median: trimmedMedian(values) ?? 0 };
  });
  const overall = trimmedMedian(live.map((p) => p.mcap_usd! / p.tvl_usd)) ?? 0;

  // Growth and age against the multiple, over the live protocols that report both.
  const withGrowth = live.filter((p) => p.change_7d !== null);
  const growthCorr =
    correlation(
      withGrowth.map((p) => p.change_7d!),
      withGrowth.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)),
    ) ?? 0;
  const withAge = live.filter((p) => ageDays(snapshot.as_of, p.listed_at) !== null);
  const ageCorr =
    correlation(
      withAge.map((p) => ageDays(snapshot.as_of, p.listed_at)!),
      withAge.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)),
    ) ?? 0;

  return {
    params: {
      fit_intercept: intercept,
      fit_slope: slope,
      fit_r2: r2,
      fit_n: n,
      growth_weight: GROWTH_WEIGHT,
      growth_floor: GROWTH_FLOOR,
      growth_cap: GROWTH_CAP,
      maturity_floor: MATURITY_FLOOR,
      maturity_range: MATURITY_RANGE,
      maturity_days: MATURITY_DAYS,
      unknown_age_days: UNKNOWN_AGE_DAYS,
      multiple_min: MULTIPLE_MIN,
      multiple_max: MULTIPLE_MAX,
    },
    calibration: { live_n: live.length, overall_median: overall, growth_corr: growthCorr, age_corr: ageCorr, bands },
  };
}

/** The fitted multiple for a TVL: exp(a + b * log(TVL)), inside its sanity bounds. */
export function multipleFor(tvlUsd: number, params: ModelParams): number {
  if (tvlUsd <= 0) return params.multiple_max;
  const fitted = Math.exp(params.fit_intercept + params.fit_slope * Math.log(tvlUsd));
  return Math.min(params.multiple_max, Math.max(params.multiple_min, fitted));
}

/** The multipliers and the implied value one protocol gets under the fitted model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  params: ModelParams,
): { implied: number; multiple: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(params.growth_cap, Math.max(params.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * params.growth_weight;
  const ageForModel = age ?? params.unknown_age_days;
  const maturityMult =
    params.maturity_floor + (Math.min(Math.max(ageForModel, 0), params.maturity_days) / params.maturity_days) * params.maturity_range;
  const multiple = multipleFor(protocol.tvl_usd, params);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, multiple, growthPct, growthMult, maturityMult, age };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's main action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, complementary action for the same category: a second position, not a repeat of the first. */
function secondActionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const half = Math.max(25, Math.round(capital / 2));
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $${half} of USDC against the supply on ${name} and route it into a second position.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${half} into a second vault on ${chain} run by a different curator and compare the yields.`;
  if (c.includes('rwa')) return `Mint $${half} of a second yield asset on ${chain} and hold it beside the first.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Add $${half} to a second pool on ${name} and vote in its next gauge round.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Open a second small hedge on ${name} on the other side of the first and keep both.`;
  if (c.includes('prediction')) return `Place a second position on a different market on ${name}.`;
  if (c.includes('insurance')) return `Stake $${half} in ${name}'s cover pool on ${chain} and keep the stake.`;
  if (c.includes('stable')) return `Provide $${half} of the stable asset as liquidity on ${chain} and keep the position.`;
  if (c.includes('bridge')) return `Bridge $${half} back through ${name} once, so the route is used in both directions.`;
  if (c.includes('staking') || c.includes('restak')) return `Delegate $${half} more through ${name} to a second validator and keep both receipts.`;
  return `Make a second qualifying action on ${name}, such as a swap, a vote or a second deposit.`;
}

/**
 * A protocol's farm plan: ten steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const second = secondActionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: second,
      cost: `$${Math.max(25, Math.round(capital / 2))} of capital and about $3 of gas`,
      time: '10 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Once a week, open the protocol's own points or rewards page, record your points balance and your rank in a farm log, and note any new quest or multiplier.`,
      cost: 'no fee to check',
      time: '10 minutes a week',
    },
    {
      text: `Join the protocol's community and vote in a governance proposal or a community call, and record each vote in the farm log.`,
      cost: 'no fee to vote, and never pay for a role or an allowlist',
      time: '20 minutes a week',
    },
    {
      text: `Set a watch on the protocol: note its TVL and any token announcement in the farm log once a week, so you know when a launch is near.`,
      cost: 'nothing but the log',
      time: '5 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, params: ModelParams): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other genuine pre-token protocol, not just the largest by TVL.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const { implied, multiple, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, params);
    return { p, implied, multiple, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      multiple: round6(s.multiple),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with its farm plan, its model breakdown, its proof, and its watchlist flag. */
export function radarRow(row: BoardRow, watchlist: string[], asOf: string): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    watchlist: watchlist.includes(row.slug),
    proof_source: PROOF_SOURCE,
    proof_url: proofUrl(row.slug),
    proof_date: asOf,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { params, calibration } = calibrate(snapshot);
  const board = buildBoard(snapshot, params);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: params,
    model_version: MODEL_VERSION,
    calibration,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, snapshot.watchlist, snapshot.as_of)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
