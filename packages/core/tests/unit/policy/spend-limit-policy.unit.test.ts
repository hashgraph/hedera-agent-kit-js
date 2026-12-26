import { describe, it, expect, vi, afterEach } from 'vitest';
import { Client, Hbar } from '@hiero-ledger/sdk';
import Long from 'long';
import {
  InMemorySpendLimitStore,
  SpendLimitPolicy,
  SpendLimitPolicyOptions,
  SpendLimitStore,
} from '@/policies/spend-limit-policy';
import { AbstractPolicy, AgentMode, Context, IHederaMirrornodeService } from '@/shared';
import { coreAccountPluginToolNames } from '@/plugins/core-account-plugin';
import { coreTokenPluginToolNames } from '@/plugins/core-token-plugin';
import transferHbarTool from '@/plugins/core-account-plugin/tools/account/transfer-hbar';
import transferFungibleTokenTool from '@/plugins/core-token-plugin/tools/fungible-token/transfer-fungible-token';

const { TRANSFER_HBAR_TOOL, TRANSFER_HBAR_WITH_ALLOWANCE_TOOL } = coreAccountPluginToolNames;
const {
  TRANSFER_FUNGIBLE_TOKEN_TOOL,
  TRANSFER_FUNGIBLE_TOKEN_WITH_ALLOWANCE_TOOL,
  AIRDROP_FUNGIBLE_TOKEN_TOOL,
} = coreTokenPluginToolNames;

const SENDER = '0.0.1001';
const USDC = '0.0.456858'; // 6 decimals in these tests
const USDC_EVM = '0x000000000000000000000000000000000006f89a'; // long-zero address of USDC
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

const mirrornode = (decimals: string | Error = '6') =>
  ({
    getTokenInfo: vi.fn(async () => {
      if (decimals instanceof Error) throw decimals;
      return { decimals };
    }),
  }) as unknown as IHederaMirrornodeService;

const client = {} as Client;

/** Runs the policy's two lifecycle stages the way BaseTool does. */
const harness = (options: SpendLimitPolicyOptions, mirror = mirrornode()) => {
  const policy: AbstractPolicy = new SpendLimitPolicy(options);
  const context: Context = { mode: AgentMode.AUTONOMOUS, mirrornodeService: mirror };
  const check = (method: string, normalisedParams: any) =>
    policy.postParamsNormalizationHook(
      { context, client, rawParams: {}, normalisedParams, toolType: 'transaction' },
      method,
    );
  const settle = (method: string, normalisedParams: any, toolResult: any = { raw: {} }) =>
    policy.postToolExecutionHook(
      {
        context,
        client,
        rawParams: {},
        normalisedParams,
        coreActionResult: {},
        toolResult,
        toolType: 'transaction',
      },
      method,
    );
  /** check + successful execution */
  const spend = async (method: string, normalisedParams: any) => {
    await check(method, normalisedParams);
    await settle(method, normalisedParams);
  };
  return { policy, check, settle, spend, mirror };
};

const hbar = (to: string, amount: unknown) => ({
  hbarTransfers: [
    { accountId: to, amount },
    { accountId: SENDER, amount: Hbar.fromTinybars(-1) }, // sender debit, ignored
  ],
});

const token = (tokenId: string, to: string, baseUnits: number) => ({
  tokenId,
  tokenTransfers: [
    { tokenId, accountId: to, amount: Long.fromNumber(baseUnits) },
    { tokenId, accountId: SENDER, amount: Long.fromNumber(-baseUnits) },
  ],
});

const usdc = (to: string, baseUnits: number) => token(USDC, to, baseUnits);

describe('SpendLimitPolicy Unit Tests', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Constructor Validation', () => {
    it('should throw if a limit is negative or not a number', () => {
      expect(() => new SpendLimitPolicy({ limits: { HBAR: -1 } })).toThrowError(
        /SpendLimitPolicy: limit for 'HBAR' must be a non-negative number/,
      );
      expect(() => new SpendLimitPolicy({ limits: { HBAR: 'lots' } })).toThrowError(
        /SpendLimitPolicy: limit for 'HBAR'/,
      );
    });

    it('should throw if windowMs or releaseUnconfirmedAfterMs is not a positive integer', () => {
      expect(() => new SpendLimitPolicy({ limits: {}, windowMs: 0 })).toThrowError(/windowMs/);
      expect(
        () => new SpendLimitPolicy({ limits: {}, releaseUnconfirmedAfterMs: 1.5 }),
      ).toThrowError(/releaseUnconfirmedAfterMs/);
      expect(() => new SpendLimitPolicy({ limits: {}, releaseUnconfirmedAfterMs: 0 })).toThrowError(
        /releaseUnconfirmedAfterMs/,
      );
    });

    it('should throw if a limit key is not HBAR or a token ID', () => {
      expect(() => new SpendLimitPolicy({ limits: { USDC: 5 } })).toThrowError(
        /limit key 'USDC' must be 'HBAR' or a token ID/,
      );
      expect(
        () => new SpendLimitPolicy({ limits: { '0x1234567890123456789012345678901234567890': 5 } }),
      ).toThrowError(/must be 'HBAR' or a token ID/);
    });

    it('should throw if two limit keys are the same asset', () => {
      expect(() => new SpendLimitPolicy({ limits: { [USDC]: 5, [USDC_EVM]: 10 } })).toThrowError(
        /more than one limit is set for 0\.0\.456858/,
      );
      expect(() => new SpendLimitPolicy({ limits: { HBAR: 5, hbar: 10 } })).toThrowError(
        /more than one limit is set for HBAR/,
      );
    });

    it('should throw if a custom strategy is not a function', () => {
      expect(
        () => new SpendLimitPolicy({ limits: {}, customStrategies: { my_tool: 5 as any } }),
      ).toThrowError(/strategy for 'my_tool' must be a function/);
    });

    it('should cover HBAR and fungible token transfers plus custom tools', () => {
      const policy = new SpendLimitPolicy({
        limits: { HBAR: 1 },
        customStrategies: { my_tool: () => [] },
      });
      expect(policy.relevantTools).toEqual(
        expect.arrayContaining([
          TRANSFER_HBAR_TOOL,
          TRANSFER_HBAR_WITH_ALLOWANCE_TOOL,
          TRANSFER_FUNGIBLE_TOKEN_TOOL,
          TRANSFER_FUNGIBLE_TOKEN_WITH_ALLOWANCE_TOOL,
          AIRDROP_FUNGIBLE_TOKEN_TOOL,
          'my_tool',
        ]),
      );
    });
  });

  describe('HBAR limits', () => {
    it('should allow a transfer within the limit', async () => {
      const { check } = harness({ limits: { HBAR: 10 } });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', new Hbar(10)))).resolves.toBeUndefined();
    });

    it('should block a single transfer above the limit with a readable reason', async () => {
      const { check } = harness({ limits: { HBAR: 10 } });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', new Hbar(11)))).rejects.toThrow(
        /blocked by policy: Spend Limit Policy \(HBAR limit of 10 per 24h would be exceeded: 0 already spent, 11 requested\)/,
      );
    });

    it.each([
      ['Hbar', new Hbar(6)],
      ['Long', Long.fromNumber(6)],
      ['number', 6],
      ['string', '6'],
    ])('should read %s amounts as whole HBAR', async (_label, amount) => {
      const { spend, check } = harness({ limits: { HBAR: 10 } });
      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', amount));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 5))).rejects.toThrow(
        /6 already spent, 5 requested/,
      );
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 4))).resolves.toBeUndefined();
    });

    it('should not lose precision on fractional amounts', async () => {
      const { spend, check } = harness({ limits: { HBAR: '0.3' } });
      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', Hbar.fromTinybars(10_000_000))); // 0.1
      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', Hbar.fromTinybars(20_000_000))); // 0.2
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', Hbar.fromTinybars(1)))).rejects.toThrow(
        /0\.3 already spent, 0\.00000001 requested/,
      );
    });

    it('should free the allowance once a spend leaves the rolling window', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const { spend, check } = harness({ limits: { HBAR: 10 } });

      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8));
      vi.setSystemTime(new Date('2026-01-01T23:59:00Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 5))).rejects.toThrow(/exceeded/);

      vi.setSystemTime(new Date('2026-01-02T00:00:01Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 5))).resolves.toBeUndefined();
    });

    it('should honour a custom window', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const { spend, check } = harness({ limits: { HBAR: 10 }, windowMs: HOUR });

      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', 10));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).rejects.toThrow(/per 1h/);
      vi.setSystemTime(new Date('2026-01-01T01:00:01Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).resolves.toBeUndefined();
    });

    it('should count transfers spent through an HBAR allowance', async () => {
      const { spend, check } = harness({ limits: { HBAR: 10 } });
      await spend(TRANSFER_HBAR_WITH_ALLOWANCE_TOOL, {
        hbarTransfers: [
          { accountId: '0.0.2', amount: new Hbar(4) },
          { accountId: '0.0.3', amount: new Hbar(4) },
        ],
        hbarApprovedTransfer: { ownerAccountId: '0.0.9', amount: new Hbar(-8) },
      });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 3))).rejects.toThrow(
        /8 already spent, 3 requested/,
      );
    });
  });

  describe('Spend lifecycle', () => {
    it('should hold approved amounts in flight so parallel calls cannot overspend', async () => {
      const { check } = harness({ limits: { HBAR: 10 } });
      const results = await Promise.allSettled([
        check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 6)),
        check(TRANSFER_HBAR_TOOL, hbar('0.0.3', 6)),
      ]);
      expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    });

    it('should keep an unconfirmed reservation for the whole window by default', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const { check } = harness({ limits: { HBAR: 10 } });

      // Approved, but postToolExecutionHook never runs: the tool may have failed after submitting.
      await check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8));

      vi.setSystemTime(new Date('2026-01-01T00:05:01Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).rejects.toThrow(
        /8 already spent, 8 requested/,
      );
      vi.setSystemTime(new Date('2026-01-01T23:59:59Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).rejects.toThrow(/exceeded/);

      vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).resolves.toBeUndefined();
    });

    it('should release an unconfirmed reservation early only when releaseUnconfirmedAfterMs is set', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const { check } = harness({ limits: { HBAR: 10 }, releaseUnconfirmedAfterMs: MINUTE });

      await check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).rejects.toThrow(/exceeded/);

      vi.setSystemTime(new Date('2026-01-01T00:01:00Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).resolves.toBeUndefined();
    });

    it('should confirm a reservation once, moving it from pending to the store', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const store = new InMemorySpendLimitStore();
      const { check, settle } = harness({ limits: { HBAR: 10 }, store });
      const params = hbar('0.0.2', 4);

      await check(TRANSFER_HBAR_TOOL, params);
      vi.setSystemTime(new Date('2026-01-01T00:00:30Z'));
      await settle(TRANSFER_HBAR_TOOL, params);
      await settle(TRANSFER_HBAR_TOOL, params); // a second confirmation has nothing to move

      expect(store.getSpent('HBAR', 0)).toBe('4');
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 7))).rejects.toThrow(
        /4 already spent, 7 requested/,
      );
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 6))).resolves.toBeUndefined();
    });

    it('should keep the amount reserved, but not record it, when the tool result is an error', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const store = new InMemorySpendLimitStore();
      const record = vi.spyOn(store, 'record');
      const { check, settle } = harness({ limits: { HBAR: 10 }, store });
      const params = hbar('0.0.2', 8);

      await check(TRANSFER_HBAR_TOOL, params);
      await settle(TRANSFER_HBAR_TOOL, params, { raw: { status: 'ERROR' } });

      expect(record).not.toHaveBeenCalled();
      vi.setSystemTime(new Date('2026-01-01T01:00:00Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).rejects.toThrow(
        /8 already spent, 8 requested/,
      );
    });

    it('should record confirmed spends in display units', async () => {
      const store = new InMemorySpendLimitStore();
      const record = vi.spyOn(store, 'record');
      const { spend } = harness({ limits: { [USDC]: 100 }, store });

      await spend(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 1_500_000));

      expect(record).toHaveBeenCalledWith({
        asset: USDC,
        amount: '1.5',
        timestamp: expect.any(Number),
      });
    });
  });

  describe('Recipient allowlist', () => {
    it('should block a recipient that is not on a static allowlist, even under the limit', async () => {
      const { check } = harness({ limits: { HBAR: 10 }, allowedRecipients: ['0.0.2'] });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).resolves.toBeUndefined();
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.666', 1))).rejects.toThrow(
        /recipient 0\.0\.666 is not on the allowlist/,
      );
    });

    it('should not treat the sender debit as a recipient', async () => {
      const { check } = harness({ limits: { HBAR: 10 }, allowedRecipients: new Set(['0.0.2']) });
      // SENDER is not on the allowlist but only appears as the negative (debit) entry
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).resolves.toBeUndefined();
    });

    it('should ignore account ID checksums', async () => {
      const { check } = harness({ limits: { HBAR: 10 }, allowedRecipients: ['0.0.2-abcde'] });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).resolves.toBeUndefined();
    });

    it('should call an allowlist function on every check', async () => {
      const allowed = new Set(['0.0.2']);
      const isAllowed = vi.fn(async (accountId: string) => allowed.has(accountId));
      const { check } = harness({ limits: { HBAR: 10 }, allowedRecipients: isAllowed });

      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.3', 1))).rejects.toThrow(/allowlist/);
      allowed.add('0.0.3');
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.3', 1))).resolves.toBeUndefined();
      expect(isAllowed).toHaveBeenCalledWith('0.0.3', TRANSFER_HBAR_TOOL);
    });

    it('should block if the allowlist function throws', async () => {
      const { check } = harness({
        limits: { HBAR: 10 },
        allowedRecipients: () => {
          throw new Error('db down');
        },
      });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).rejects.toThrow(
        /could not check recipient 0\.0\.2/,
      );
    });
  });

  describe('Fungible token limits', () => {
    it('should convert base units to display units using the token decimals', async () => {
      const { spend, check, mirror } = harness({ limits: { [USDC]: 5 } });
      await spend(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 3_000_000)); // 3 USDC
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 3_000_000))).rejects.toThrow(
        new RegExp(`${USDC} limit of 5 per 24h would be exceeded: 3 already spent, 3 requested`),
      );
      await expect(
        check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 2_000_000)),
      ).resolves.toBeUndefined();
      expect(mirror.getTokenInfo).toHaveBeenCalledTimes(1); // decimals are cached
    });

    it('should block when the token decimals cannot be read', async () => {
      const { check } = harness({ limits: { [USDC]: 5 } }, mirrornode(new Error('mirror down')));
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 1))).rejects.toThrow(
        /could not read the decimals of token 0\.0\.456858/,
      );
    });

    it('should count allowance transfers and airdrops against the same limit', async () => {
      const { spend, check } = harness({ limits: { [USDC]: 5 } });
      await spend(TRANSFER_FUNGIBLE_TOKEN_WITH_ALLOWANCE_TOOL, {
        tokenId: USDC,
        tokenTransfers: [{ tokenId: USDC, accountId: '0.0.2', amount: Long.fromNumber(2_000_000) }],
        approvedTransfer: { ownerAccountId: '0.0.9', amount: Long.fromNumber(-2_000_000) },
      });
      await spend(AIRDROP_FUNGIBLE_TOKEN_TOOL, {
        tokenTransfers: [
          { tokenId: USDC, accountId: '0.0.3', amount: Long.fromNumber(1_000_000) },
          { tokenId: USDC, accountId: '0.0.4', amount: Long.fromNumber(1_000_000) },
          { tokenId: USDC, accountId: SENDER, amount: Long.fromNumber(-2_000_000) },
        ],
      });
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 1_000_001))).rejects.toThrow(
        /4 already spent, 1\.000001 requested/,
      );
    });

    it('should block tokens without a configured limit by default', async () => {
      const { check } = harness({ limits: { HBAR: 10 } });
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 1))).rejects.toThrow(
        /no spend limit is configured for 0\.0\.456858/,
      );
    });

    it('should count a long-zero EVM address and its token ID against the same limit', async () => {
      const { spend, check, mirror } = harness({ limits: { [USDC_EVM]: 5 } });
      await spend(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 3_000_000));
      await expect(
        check(
          TRANSFER_FUNGIBLE_TOKEN_TOOL,
          token('0x000000000000000000000000000000000006F89A', '0.0.2', 3_000_000),
        ),
      ).rejects.toThrow(/0\.0\.456858 limit of 5 per 24h would be exceeded: 3 already spent/);
      await expect(
        check(TRANSFER_FUNGIBLE_TOKEN_TOOL, token(USDC_EVM, '0.0.2', 2_000_000)),
      ).resolves.toBeUndefined();
      expect(mirror.getTokenInfo).toHaveBeenCalledWith(USDC);
    });

    it.each([
      ['whitespace', ' 0 . 0 .\t456858\n'],
      ['leading zeros', '0.0.0456858'],
      ['a checksum', '0.0.456858-abcde'],
      ['a long-zero EVM address', USDC_EVM],
    ])('should read a token ID with %s as the canonical ID', async (_label, tokenId) => {
      const store = new InMemorySpendLimitStore();
      const record = vi.spyOn(store, 'record');
      const { spend, check } = harness({ limits: { ' 0.0.456858 ': 5 }, store });

      await spend(TRANSFER_FUNGIBLE_TOKEN_TOOL, token(tokenId, '0.0.2', 4_000_000));
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ asset: USDC, amount: '4' }));
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 2_000_000))).rejects.toThrow(
        /4 already spent, 2 requested/,
      );
    });

    it.each([
      ['a name', 'USDC'],
      ['a non-numeric part', '0.0.1a'],
      ['a number that overflows', '0.0.99999999999999999999'],
      ['a non-long-zero EVM address', '0x1234567890123456789012345678901234567890'],
      ['HBAR', 'HBAR'],
    ])(
      'should block a token ID that is %s even when unlisted assets are allowed',
      async (_label, tokenId) => {
        const { check, mirror } = harness({ limits: { HBAR: 10 }, allowUnlistedAssets: true });
        await expect(
          check(TRANSFER_FUNGIBLE_TOKEN_TOOL, token(tokenId, '0.0.2', 1)),
        ).rejects.toThrow(/could not read the token ID/);
        expect(mirror.getTokenInfo).not.toHaveBeenCalled();
      },
    );

    it('should let unlisted tokens through when allowed, still enforcing the allowlist', async () => {
      const { check } = harness({
        limits: { HBAR: 10 },
        allowUnlistedAssets: true,
        allowedRecipients: ['0.0.2'],
      });
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.2', 1))).resolves.toBeUndefined();
      await expect(check(TRANSFER_FUNGIBLE_TOKEN_TOOL, usdc('0.0.3', 1))).rejects.toThrow(
        /not on the allowlist/,
      );
    });
  });

  describe('Fails closed', () => {
    it.each([
      ['an unreadable amount object', hbar('0.0.2', {})],
      ['a non-numeric string', hbar('0.0.2', 'lots')],
      ['NaN', hbar('0.0.2', NaN)],
      ['a missing recipient', { hbarTransfers: [{ amount: new Hbar(1) }] }],
      ['a missing transfer list', {}],
      ['an empty transfer list', { hbarTransfers: [] }],
      ['no positive credit', { hbarTransfers: [{ accountId: SENDER, amount: new Hbar(-1) }] }],
    ])('should block on %s', async (_label, normalisedParams) => {
      const { check } = harness({ limits: { HBAR: 10 } });
      await expect(check(TRANSFER_HBAR_TOOL, normalisedParams)).rejects.toThrow(
        /blocked by policy: Spend Limit Policy/,
      );
    });

    it('should block when the store cannot be read', async () => {
      const store: SpendLimitStore = {
        getSpent: () => Promise.reject(new Error('db down')),
        record: () => undefined,
      };
      const { check } = harness({ limits: { HBAR: 10 }, store });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).rejects.toThrow(
        /could not read the HBAR spend history/,
      );
    });

    it('should keep counting a spend in memory when the store cannot record it', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const store: SpendLimitStore = {
        getSpent: () => 0,
        record: () => Promise.reject(new Error('db down')),
      };
      const { spend, check } = harness({
        limits: { HBAR: 10 },
        store,
        releaseUnconfirmedAfterMs: MINUTE,
      });
      await spend(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8));
      // Confirmed, so the early release for unconfirmed reservations does not apply.
      vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 8))).rejects.toThrow(/8 already spent/);
    });
  });

  describe('Custom stores and strategies', () => {
    it('should use the spend history from a custom store', async () => {
      const store: SpendLimitStore = { getSpent: async () => '9.5', record: async () => undefined };
      const { check } = harness({ limits: { HBAR: 10 }, store });
      await expect(check(TRANSFER_HBAR_TOOL, hbar('0.0.2', 1))).rejects.toThrow(
        /9\.5 already spent, 1 requested/,
      );
    });

    it('should apply limits and the allowlist to a custom tool', async () => {
      const { spend, check } = harness({
        limits: { [USDC]: 10 },
        allowedRecipients: ['0.0.2'],
        customStrategies: {
          pay_invoice_tool: params => [
            { asset: USDC, accountId: params.payee, amount: params.usdc },
          ],
        },
      });
      await spend('pay_invoice_tool', { payee: '0.0.2', usdc: 7 });
      await expect(check('pay_invoice_tool', { payee: '0.0.2', usdc: 4 })).rejects.toThrow(
        /7 already spent, 4 requested/,
      );
      await expect(check('pay_invoice_tool', { payee: '0.0.3', usdc: 1 })).rejects.toThrow(
        /not on the allowlist/,
      );
    });

    it('should canonicalise assets from a custom strategy and block unreadable ones', async () => {
      const { spend, check } = harness({
        limits: { [USDC]: 10 },
        allowUnlistedAssets: true,
        customStrategies: {
          pay_invoice_tool: params => [{ asset: params.asset, accountId: '0.0.2', amount: 6 }],
        },
      });
      await spend('pay_invoice_tool', { asset: USDC_EVM });
      await expect(check('pay_invoice_tool', { asset: ' 0.0.456858 ' })).rejects.toThrow(
        /6 already spent, 6 requested/,
      );
      await expect(check('pay_invoice_tool', { asset: 'USDC' })).rejects.toThrow(
        /could not read the asset of a transfer/,
      );
    });
  });

  describe('InMemorySpendLimitStore', () => {
    it('should sum records after the given time and drop older ones', () => {
      const store = new InMemorySpendLimitStore();
      store.record({ asset: 'HBAR', amount: '1.1', timestamp: 100 });
      store.record({ asset: 'HBAR', amount: '2.2', timestamp: 200 });
      store.record({ asset: USDC, amount: '5', timestamp: 200 });
      expect(store.getSpent('HBAR', 0)).toBe('3.3');
      expect(store.getSpent('HBAR', 100)).toBe('2.2');
      expect(store.getSpent('HBAR', 0)).toBe('2.2'); // the record at 100 was dropped
      expect(store.getSpent(USDC, 0)).toBe('5');
    });
  });

  describe('Through the tool lifecycle', () => {
    const executed = () => ({
      handle: vi.fn(async () => ({
        raw: {
          status: 'SUCCESS',
          accountId: null,
          tokenId: null,
          serials: [],
          transactionId: `${SENDER}@1700000000.000000000`,
          topicId: null,
          scheduleId: null,
        },
        humanMessage: 'done',
      })),
    });

    const toolContext = (policy: SpendLimitPolicy, strategy: { handle: any }): Context => ({
      mode: AgentMode.CUSTOM_EXECUTE_TX,
      accountId: SENDER,
      transactionStrategy: strategy,
      mirrornodeService: mirrornode(),
      hooks: [policy],
    });

    it('should record an executed HBAR transfer and block the one that would exceed the limit', async () => {
      const strategy = executed();
      const context = toolContext(new SpendLimitPolicy({ limits: { HBAR: 10 } }), strategy);
      const tool = transferHbarTool(context);

      const first = await tool.execute(client, context, {
        transfers: [{ accountId: '0.0.2', amount: 7 }],
      });
      expect(first.raw.status).toBe('SUCCESS');

      const second = await tool.execute(client, context, {
        transfers: [{ accountId: '0.0.2', amount: 4 }],
      });
      expect(second.raw.status).toBe('ERROR');
      expect(second.raw.error).toContain('blocked by policy: Spend Limit Policy');
      expect(second.raw.error).toContain('7 already spent, 4 requested');
      expect(strategy.handle).toHaveBeenCalledTimes(1);
    });

    const failing = () => ({
      handle: vi.fn(async () => {
        // e.g. the receipt query times out after the transaction was submitted
        throw new Error('RECEIPT_TIMEOUT');
      }),
    });

    it('should keep counting a transfer whose tool failed for the whole window', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const strategy = failing();
      const context = toolContext(new SpendLimitPolicy({ limits: { HBAR: 10 } }), strategy);
      const tool = transferHbarTool(context);
      const params = { transfers: [{ accountId: '0.0.2', amount: 8 }] };

      expect((await tool.execute(client, context, params)).raw.error).toContain('RECEIPT_TIMEOUT');

      vi.setSystemTime(new Date('2026-01-01T00:05:01Z'));
      expect((await tool.execute(client, context, params)).raw.error).toContain(
        'blocked by policy: Spend Limit Policy',
      );
      vi.setSystemTime(new Date('2026-01-01T23:00:00Z'));
      expect((await tool.execute(client, context, params)).raw.error).toContain(
        '8 already spent, 8 requested',
      );
      expect(strategy.handle).toHaveBeenCalledTimes(1);

      vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
      expect((await tool.execute(client, context, params)).raw.error).toContain('RECEIPT_TIMEOUT');
      expect(strategy.handle).toHaveBeenCalledTimes(2);
    });

    it('should release a failed transfer after releaseUnconfirmedAfterMs when opted in', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const strategy = failing();
      const policy = new SpendLimitPolicy({
        limits: { HBAR: 10 },
        releaseUnconfirmedAfterMs: MINUTE,
      });
      const context = toolContext(policy, strategy);
      const tool = transferHbarTool(context);
      const params = { transfers: [{ accountId: '0.0.2', amount: 8 }] };

      expect((await tool.execute(client, context, params)).raw.error).toContain('RECEIPT_TIMEOUT');
      expect((await tool.execute(client, context, params)).raw.error).toContain(
        'blocked by policy: Spend Limit Policy',
      );

      vi.setSystemTime(new Date('2026-01-01T00:01:01Z'));
      expect((await tool.execute(client, context, params)).raw.error).toContain('RECEIPT_TIMEOUT');
      expect(strategy.handle).toHaveBeenCalledTimes(2);
    });

    it('should limit a fungible token transfer in display units', async () => {
      const strategy = executed();
      const context = toolContext(new SpendLimitPolicy({ limits: { [USDC]: 5 } }), strategy);
      const tool = transferFungibleTokenTool(context);

      const first = await tool.execute(client, context, {
        tokenId: USDC,
        transfers: [{ accountId: '0.0.2', amount: 4.5 }],
      });
      expect(first.raw.status).toBe('SUCCESS');

      const second = await tool.execute(client, context, {
        tokenId: USDC,
        transfers: [{ accountId: '0.0.2', amount: 0.6 }],
      });
      expect(second.raw.error).toContain('4.5 already spent, 0.6 requested');
      expect(strategy.handle).toHaveBeenCalledTimes(1);
    });
  });
});
