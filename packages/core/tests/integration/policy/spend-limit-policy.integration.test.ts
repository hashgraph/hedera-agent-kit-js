import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SpendLimitPolicy } from '@/policies/spend-limit-policy';
import { Context, AgentMode } from '@/shared';
import { getProfile } from '@hashgraph/hedera-agent-kit-tests';
import { Client } from '@hiero-ledger/sdk';
import transferHbarTool from '@/plugins/core-account-plugin/tools/account/transfer-hbar';

describe('SpendLimitPolicy Integration Tests', () => {
  const profile = getProfile();
  let operatorClient: Client;

  beforeAll(() => {
    ({ client: operatorClient } = profile.client.connectAs(profile.operator));
  });

  afterAll(() => {
    operatorClient?.close();
  });

  it('should block TRANSFER_HBAR_TOOL to a recipient outside the allowlist', async () => {
    const policy = new SpendLimitPolicy({ limits: { HBAR: 1 }, allowedRecipients: ['0.0.1'] });
    const context: Context = {
      mode: AgentMode.AUTONOMOUS,
      hooks: [policy],
    };

    const tool = transferHbarTool(context);
    const result = await tool.execute(operatorClient, context, {
      transfers: [{ accountId: '0.0.2', amount: 0.1 }],
    });

    expect(result.raw.error).toContain('blocked by policy: Spend Limit Policy');
    expect(result.raw.error).toContain('recipient 0.0.2 is not on the allowlist');
  });

  it('should record an executed TRANSFER_HBAR_TOOL and block the next one that would exceed the limit', async () => {
    const policy = new SpendLimitPolicy({ limits: { HBAR: 0.15 }, allowedRecipients: ['0.0.1'] });
    const context: Context = {
      mode: AgentMode.AUTONOMOUS,
      hooks: [policy],
    };

    const tool = transferHbarTool(context);
    const params = {
      transfers: [{ accountId: '0.0.1', amount: 0.1 }],
    };

    const first = await tool.execute(operatorClient, context, params);
    expect(first.raw.error).not.toBeDefined();

    const second = await tool.execute(operatorClient, context, params);
    expect(second.raw.error).toContain('blocked by policy: Spend Limit Policy');
    expect(second.raw.error).toContain('HBAR limit of 0.15 per 24h would be exceeded');
  });
});
