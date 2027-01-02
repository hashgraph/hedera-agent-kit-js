import BigNumber from 'bignumber.js';
import Long from 'long';
import { TokenId } from '@hiero-ledger/sdk';
import {
  AbstractPolicy,
  Context,
  getMirrornodeService,
  PostParamsNormalizationParams,
  PostSecondaryActionParams,
  TOOL_STATUS,
} from '@/shared';
import { coreAccountPluginToolNames } from '@/plugins/core-account-plugin';
import { coreTokenPluginToolNames } from '@/plugins/core-token-plugin';

/** Key used for HBAR in {@link SpendLimitPolicyOptions.limits}. Tokens are keyed by token ID. */
export const SPEND_LIMIT_HBAR = 'HBAR';

const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;
const TOKEN_ID_PATTERN = /^\d+\.\d+\.\d+$/;

/** One outgoing credit, as returned by a {@link SpendLimitStrategy}. */
export interface SpendLimitTransfer {
  /** `'HBAR'` or an HTS token ID such as `'0.0.456858'` (or its long-zero EVM address). */
  asset: string;
  /** The receiving account ID (or EVM address). */
  accountId: string;
  /** Amount in display units (e.g. `1.5` HBAR, `2.25` USDC). Must be positive. */
  amount: number | string;
}

/**
 * Lists the outgoing credits of a tool call from its normalised parameters. Used to teach
 * {@link SpendLimitPolicy} about tools it does not cover out of the box.
 */
export type SpendLimitStrategy = (
  normalisedParams: any,
  context: Context,
) => SpendLimitTransfer[] | Promise<SpendLimitTransfer[]>;

/** A confirmed spend, as kept by a {@link SpendLimitStore}. */
export interface SpendRecord {
  /** `'HBAR'` or an HTS token ID in `shard.realm.num` form. */
  asset: string;
  /** Amount in display units, as a decimal string (no float rounding). */
  amount: string;
  /** When the spend was confirmed, in epoch milliseconds. */
  timestamp: number;
}

/**
 * Where {@link SpendLimitPolicy} keeps confirmed spends. Implement it on top of a database to keep
 * the spend history across restarts or share it between processes.
 */
export interface SpendLimitStore {
  /** Total amount of `asset` (display units) recorded with a timestamp later than `since`. */
  getSpent(asset: string, since: number): number | string | Promise<number | string>;
  /** Persists a confirmed spend. */
  record(spend: SpendRecord): void | Promise<void>;
}

/**
 * Default {@link SpendLimitStore}: keeps spends in memory, so the history resets when the process
 * restarts. Entries that fall out of the window are dropped on read, so use one store per policy.
 */
export class InMemorySpendLimitStore implements SpendLimitStore {
  private records: SpendRecord[] = [];

  getSpent(asset: string, since: number): string {
    this.records = this.records.filter(r => r.timestamp > since);
    return this.records
      .filter(r => r.asset === asset)
      .reduce((sum, r) => sum.plus(r.amount), new BigNumber(0))
      .toFixed();
  }

  record(spend: SpendRecord): void {
    this.records.push({ ...spend });
  }
}

export interface SpendLimitPolicyOptions {
  /**
   * Maximum amount of each asset that may be sent within the window, in display units. Keys are
   * `'HBAR'` or HTS token IDs, e.g. `{ HBAR: 100, '0.0.456858': 250 }`. A token ID may also be given
   * as its long-zero EVM address; both forms count against the same limit.
   */
  limits: Record<string, number | string>;
  /** Length of the rolling window in milliseconds. Defaults to 24 hours. */
  windowMs?: number;
  /**
   * Accounts the agent may send to. Omit to allow any recipient. A function is called on every
   * check, so the allowlist can change at runtime; returning anything but `true`, or throwing,
   * blocks the transfer.
   */
  allowedRecipients?:
    | readonly string[]
    | ReadonlySet<string>
    | ((accountId: string, method: string) => boolean | Promise<boolean>);
  /** Where confirmed spends are kept. Defaults to an {@link InMemorySpendLimitStore}. */
  store?: SpendLimitStore;
  /**
   * Let through assets that have no entry in `limits` (the allowlist still applies). Defaults to
   * `false`: a transfer of an asset without a limit is blocked. A token ID the policy cannot read
   * is always blocked.
   */
  allowUnlistedAssets?: boolean;
  /**
   * Releases an approved amount this many milliseconds after the check if the tool never confirms
   * the transfer. By default the amount stays reserved for the whole window, because a tool can
   * fail after its transaction was submitted. Setting this trades that guarantee for availability:
   * a transfer that went through without being confirmed then stops counting early.
   */
  releaseUnconfirmedAfterMs?: number;
  /**
   * Extra tools, or overrides for the built-in ones, mapped to a function that lists their
   * outgoing credits. Each key is added to `relevantTools`.
   */
  customStrategies?: Record<string, SpendLimitStrategy>;
}

type Credit = { asset: string; accountId: string; amount: BigNumber };
type Reservation = { amounts: Map<string, BigNumber>; expiresAt: number };

const HBAR_TOOLS: readonly string[] = [
  coreAccountPluginToolNames.TRANSFER_HBAR_TOOL,
  coreAccountPluginToolNames.TRANSFER_HBAR_WITH_ALLOWANCE_TOOL,
];

const TOKEN_TOOLS: readonly string[] = [
  coreTokenPluginToolNames.TRANSFER_FUNGIBLE_TOKEN_TOOL,
  coreTokenPluginToolNames.TRANSFER_FUNGIBLE_TOKEN_WITH_ALLOWANCE_TOOL,
  coreTokenPluginToolNames.AIRDROP_FUNGIBLE_TOKEN_TOOL,
];

/**
 * Caps how much HBAR and how many units of each HTS fungible token the agent can send within a
 * rolling window, and optionally restricts who it can send them to.
 *
 * Checks run on the normalised parameters, i.e. on exactly what goes into the transaction. Anything
 * the policy cannot read (an unknown amount type, a missing account, token decimals it cannot
 * fetch, a store that fails) blocks the call.
 *
 * An approved amount is reserved at the check, so parallel tool calls cannot each pass it and
 * together exceed the limit. `postToolExecutionHook`, which only runs once the transaction has been
 * executed (or its bytes returned), confirms the reservation and records it in the store. The kit
 * has no hook for a failed call, and a tool can fail after its transaction was submitted, so an
 * unconfirmed reservation keeps counting for the whole window unless `releaseUnconfirmedAfterMs`
 * is set.
 */
export class SpendLimitPolicy extends AbstractPolicy {
  readonly name = 'Spend Limit Policy';
  readonly description: string;
  readonly relevantTools: string[];

  private readonly limits = new Map<string, BigNumber>();
  private readonly windowMs: number;
  private readonly unconfirmedHoldMs: number;
  private readonly store: SpendLimitStore;
  private readonly allowUnlistedAssets: boolean;
  private readonly isAllowedRecipient?: (
    accountId: string,
    method: string,
  ) => boolean | Promise<boolean>;
  private readonly customStrategies: Record<string, SpendLimitStrategy>;
  private readonly decimals = new Map<string, number>();
  // Keyed by the normalised params object, which BaseTool passes to every hook of the same call.
  private readonly reservations = new WeakMap<object, Reservation[]>();
  private readonly inFlight = new Set<Reservation>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: SpendLimitPolicyOptions) {
    super();

    if (!options || typeof options.limits !== 'object' || options.limits === null) {
      throw new Error(`SpendLimitPolicy: 'limits' must be an object of asset -> amount.`);
    }
    for (const [asset, value] of Object.entries(options.limits)) {
      const limit = toBigNumber(value);
      if (!limit.isFinite() || limit.isNegative()) {
        throw new Error(
          `SpendLimitPolicy: limit for '${asset}' must be a non-negative number. Received: ${value}`,
        );
      }
      const key = canonicalAsset(asset);
      if (!key) {
        throw new Error(
          `SpendLimitPolicy: limit key '${asset}' must be 'HBAR' or a token ID (shard.realm.num or a long-zero EVM address).`,
        );
      }
      if (this.limits.has(key)) {
        throw new Error(`SpendLimitPolicy: more than one limit is set for ${key}.`);
      }
      this.limits.set(key, limit);
    }

    this.windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    if (!Number.isInteger(this.windowMs) || this.windowMs <= 0) {
      throw new Error(
        `SpendLimitPolicy: 'windowMs' must be a positive integer. Received: ${options.windowMs}`,
      );
    }
    const release = options.releaseUnconfirmedAfterMs;
    if (release !== undefined && (!Number.isInteger(release) || release <= 0)) {
      throw new Error(
        `SpendLimitPolicy: 'releaseUnconfirmedAfterMs' must be a positive integer. Received: ${release}`,
      );
    }
    this.unconfirmedHoldMs = Math.min(release ?? this.windowMs, this.windowMs);

    this.customStrategies = options.customStrategies ?? {};
    for (const [tool, strategy] of Object.entries(this.customStrategies)) {
      if (typeof strategy !== 'function') {
        throw new Error(`SpendLimitPolicy: strategy for '${tool}' must be a function.`);
      }
    }

    const allowed = options.allowedRecipients;
    if (typeof allowed === 'function') {
      this.isAllowedRecipient = allowed;
    } else if (allowed !== undefined) {
      const ids = new Set(Array.from(allowed, id => normaliseAccountId(id)));
      this.isAllowedRecipient = accountId => ids.has(accountId);
    }

    this.store = options.store ?? new InMemorySpendLimitStore();
    this.allowUnlistedAssets = options.allowUnlistedAssets ?? false;
    this.description =
      `Limits how much of each asset can be sent per rolling ${formatDuration(this.windowMs)} window` +
      (this.isAllowedRecipient ? ' and to which recipients' : '');
    this.relevantTools = Array.from(
      new Set([...HBAR_TOOLS, ...TOKEN_TOOLS, ...Object.keys(this.customStrategies)]),
    );
  }

  protected async shouldBlockPostParamsNormalization(
    params: PostParamsNormalizationParams,
    method: string,
  ): Promise<boolean> {
    const normalised = params.normalisedParams;
    if (!normalised || typeof normalised !== 'object') {
      throw this.blocked(method, 'could not read the transfer parameters');
    }

    const credits = await this.readCredits(params, method);
    if (credits.length === 0) {
      throw this.blocked(method, 'could not find any recipient in the transfer');
    }

    const totals = new Map<string, BigNumber>();
    for (const credit of credits) {
      if (this.isAllowedRecipient) {
        let allowed: boolean;
        try {
          allowed = (await this.isAllowedRecipient(credit.accountId, method)) === true;
        } catch (_error) {
          throw this.blocked(method, `could not check recipient ${credit.accountId}`);
        }
        if (!allowed) {
          throw this.blocked(method, `recipient ${credit.accountId} is not on the allowlist`);
        }
      }
      totals.set(credit.asset, (totals.get(credit.asset) ?? new BigNumber(0)).plus(credit.amount));
    }

    // The read of spent + in-flight amounts and the reservation must not interleave with another
    // check or commit, or parallel calls could each see room for themselves.
    return this.exclusive(async () => {
      const now = Date.now();
      for (const reservation of this.inFlight) {
        if (reservation.expiresAt <= now) this.inFlight.delete(reservation);
      }

      const reserved = new Map<string, BigNumber>();
      for (const [asset, amount] of totals) {
        const limit = this.limits.get(asset);
        if (limit === undefined) {
          if (this.allowUnlistedAssets) continue;
          throw this.blocked(method, `no spend limit is configured for ${asset}`);
        }
        const used = (await this.readSpent(asset, now - this.windowMs, method)).plus(
          this.inFlightAmount(asset),
        );
        if (used.plus(amount).isGreaterThan(limit)) {
          throw this.blocked(
            method,
            `${asset} limit of ${limit.toFixed()} per ${formatDuration(this.windowMs)} would be ` +
              `exceeded: ${used.toFixed()} already spent, ${amount.toFixed()} requested`,
          );
        }
        reserved.set(asset, amount);
      }

      if (reserved.size > 0) {
        const reservation = { amounts: reserved, expiresAt: now + this.unconfirmedHoldMs };
        this.inFlight.add(reservation);
        this.reservations.set(normalised, [
          ...(this.reservations.get(normalised) ?? []),
          reservation,
        ]);
      }
      return false;
    });
  }

  /**
   * Never blocks: this is where a reservation is confirmed and recorded as spent, because the tool
   * only gets here once the transaction has been executed (or its bytes returned). An error result
   * does not prove that nothing was submitted, so it leaves the reservation unconfirmed.
   */
  protected async shouldBlockPostSecondaryAction(
    params: PostSecondaryActionParams,
    method: string,
  ): Promise<boolean> {
    const key = params.normalisedParams;
    const reservation =
      key && typeof key === 'object' ? this.reservations.get(key)?.shift() : undefined;
    if (!reservation) return false;

    if (isErrorResult(params.toolResult)) return false;

    await this.exclusive(async () => {
      this.inFlight.delete(reservation);
      const timestamp = Date.now();
      try {
        for (const [asset, amount] of reservation.amounts) {
          await this.store.record({ asset, amount: amount.toFixed(), timestamp });
        }
      } catch (error) {
        // The transfer went through; keep counting it for a full window rather than lose it.
        console.error(
          `SpendLimitPolicy: could not record the ${method} spend, holding it in memory instead.`,
          error,
        );
        reservation.expiresAt = timestamp + this.windowMs;
        this.inFlight.add(reservation);
      }
    });
    return false;
  }

  private async readCredits(
    params: PostParamsNormalizationParams,
    method: string,
  ): Promise<Credit[]> {
    const normalised = params.normalisedParams;
    const strategy = Object.hasOwn(this.customStrategies, method)
      ? this.customStrategies[method]
      : undefined;

    if (strategy) {
      let listed: SpendLimitTransfer[];
      try {
        listed = await strategy(normalised, params.context);
      } catch (_error) {
        throw this.blocked(method, 'could not read the transfers');
      }
      if (!Array.isArray(listed)) throw this.blocked(method, 'could not read the transfers');
      return listed.map(transfer => {
        const amount = toBigNumber(transfer?.amount);
        const accountId = normaliseAccountId(transfer?.accountId);
        if (!amount.isFinite() || amount.isNegative() || !accountId) {
          throw this.blocked(method, 'could not read the transfers');
        }
        const asset = canonicalAsset(transfer?.asset);
        if (!asset) throw this.blocked(method, 'could not read the asset of a transfer');
        return { asset, accountId, amount };
      });
    }

    if (HBAR_TOOLS.includes(method)) {
      return this.creditsFrom(normalised.hbarTransfers, method, entry => ({
        asset: SPEND_LIMIT_HBAR,
        amount: hbarToBigNumber(entry.amount),
      }));
    }

    if (TOKEN_TOOLS.includes(method)) {
      const credits = this.creditsFrom(normalised.tokenTransfers, method, entry => ({
        // '' when unreadable, so the transfer is blocked below.
        asset: canonicalAsset(entry.tokenId ?? normalised.tokenId) ?? '',
        // Normalised token amounts are in base units; converted to display units below.
        amount: toBigNumber(entry.amount),
      }));
      for (const credit of credits) {
        if (!credit.asset || credit.asset === SPEND_LIMIT_HBAR) {
          throw this.blocked(method, 'could not read the token ID');
        }
        const decimals = await this.tokenDecimals(credit.asset, params, method);
        credit.amount = credit.amount.shiftedBy(-decimals);
      }
      return credits;
    }

    throw this.blocked(method, 'no spend strategy is defined for this tool');
  }

  /** Keeps the positive (credit) entries of a transfer list; debits are the sender's side. */
  private creditsFrom(
    list: unknown,
    method: string,
    read: (entry: any) => { asset: string; amount: BigNumber },
  ): Credit[] {
    if (!Array.isArray(list) || list.length === 0) {
      throw this.blocked(method, 'could not read the transfer list');
    }
    const credits: Credit[] = [];
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') {
        throw this.blocked(method, 'could not read the transfer list');
      }
      const { asset, amount } = read(entry);
      const accountId = normaliseAccountId(entry.accountId);
      if (!amount.isFinite() || !accountId) {
        throw this.blocked(method, 'could not read a transfer amount or recipient');
      }
      if (amount.isGreaterThan(0)) credits.push({ asset, accountId, amount });
    }
    return credits;
  }

  private async tokenDecimals(
    tokenId: string,
    params: PostParamsNormalizationParams,
    method: string,
  ): Promise<number> {
    const cached = this.decimals.get(tokenId);
    if (cached !== undefined) return cached;

    let decimals = NaN;
    try {
      const mirrornode = getMirrornodeService(
        params.context.mirrornodeService,
        params.client.ledgerId!,
      );
      decimals = parseInt(String((await mirrornode.getTokenInfo(tokenId))?.decimals), 10);
    } catch (_error) {
      // handled below
    }
    if (!Number.isInteger(decimals) || decimals < 0) {
      throw this.blocked(method, `could not read the decimals of token ${tokenId}`);
    }
    this.decimals.set(tokenId, decimals);
    return decimals;
  }

  private async readSpent(asset: string, since: number, method: string): Promise<BigNumber> {
    let spent: BigNumber;
    try {
      spent = toBigNumber(await this.store.getSpent(asset, since));
    } catch (_error) {
      throw this.blocked(method, `could not read the ${asset} spend history`);
    }
    if (!spent.isFinite() || spent.isNegative()) {
      throw this.blocked(method, `could not read the ${asset} spend history`);
    }
    return spent;
  }

  private inFlightAmount(asset: string): BigNumber {
    let total = new BigNumber(0);
    for (const reservation of this.inFlight) {
      total = total.plus(reservation.amounts.get(asset) ?? 0);
    }
    return total;
  }

  /** Runs `task` after every task queued before it has settled. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private blocked(method: string, reason: string): Error {
    console.warn(`SpendLimitPolicy: ${method} blocked. ${reason}.`);
    return new Error(`Action ${method} blocked by policy: ${this.name} (${reason})`);
  }
}

/** number | string | Long | BigNumber -> BigNumber; anything else -> NaN. */
function toBigNumber(value: unknown): BigNumber {
  if (typeof value === 'number' || typeof value === 'string') return new BigNumber(value);
  if (Long.isLong(value)) return new BigNumber(value.toString());
  if (BigNumber.isBigNumber(value)) return new BigNumber(value);
  return new BigNumber(NaN);
}

/**
 * Normalised HBAR amounts can be `Hbar | Long | number | string`. The SDK reads every non-`Hbar`
 * value as a whole-HBAR amount (`new Hbar(value)`), so they are read the same way here.
 */
function hbarToBigNumber(value: unknown): BigNumber {
  if (value && typeof value === 'object' && typeof (value as any).toBigNumber === 'function') {
    return new BigNumber((value as any).toBigNumber().toFixed());
  }
  return toBigNumber(value);
}

function normaliseAccountId(value: unknown): string {
  if (value === null || value === undefined) return '';
  const id = String(value).trim();
  if (/^0x[0-9a-f]+$/i.test(id)) return id.toLowerCase();
  // Drop an optional checksum suffix: 0.0.123-vfmkw -> 0.0.123
  return id.replace(/^(\d+\.\d+\.\d+)-[a-z]{5}$/, '$1');
}

/**
 * The key an asset is limited and recorded under: `'HBAR'` (any case), or a token ID as
 * `shard.realm.num`. Token IDs may contain whitespace or a checksum, or be a long-zero EVM address
 * (`0x000…0006f89a` -> `0.0.456858`). Returns `undefined` for anything else, so callers fail closed.
 */
function canonicalAsset(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).replace(/\s+/g, '');
  if (text.toUpperCase() === SPEND_LIMIT_HBAR) return SPEND_LIMIT_HBAR;

  let id: string;
  try {
    if (/^0x[0-9a-f]{40}$/i.test(text)) {
      id = TokenId.fromEvmAddress(0, 0, text.toLowerCase()).toString();
    } else {
      const match = /^(\d+\.\d+\.\d+)(?:-[a-z]{5})?$/.exec(text);
      if (!match) return undefined;
      id = TokenId.fromString(text).toString();
      // Long.fromString wraps on overflow; only accept IDs that survive the round trip.
      if (id !== match[1].replace(/(^|\.)0+(?=\d)/g, '$1')) return undefined;
    }
  } catch (_error) {
    return undefined;
  }
  return TOKEN_ID_PATTERN.test(id) ? id : undefined;
}

function isErrorResult(result: any): boolean {
  return result?.raw?.status === TOOL_STATUS.ERROR || result?.status === TOOL_STATUS.ERROR;
}

function formatDuration(ms: number): string {
  if (ms % 3_600_000 === 0) return `${ms / 3_600_000}h`;
  if (ms % 60_000 === 0) return `${ms / 60_000}m`;
  if (ms % 1_000 === 0) return `${ms / 1_000}s`;
  return `${ms}ms`;
}
