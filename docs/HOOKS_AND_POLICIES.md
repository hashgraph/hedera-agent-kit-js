# Agent Hooks and Policies

The Hedera Agent Kit provides a flexible and powerful system for putting limits on tool usage and enforcing business
logic, effectively enabling you to limit the functionality of AI agents through **Hooks** and **Policies**. These hooks
and policies can be used to enforce security, compliance, and other business rules.
through **Hooks** and **Policies**.

---

## Table of Contents

### Part 1: For Hooks and Policies Users

- [Quick Overview](#quick-overview)
- [When Hooks and Policies are Called](#when-hooks-and-policies-are-called)
- [How to Use Hooks and Policies](#how-to-use-hooks-and-policies)
- [Available Hooks](#available-hooks)
    - [HcsAuditTrailHook](#1-hcsaudittrailhook-hook)
    - [HolAuditTrailHook](#2-holaudittrailhook-hook)
- [Available Policies](#available-policies)
    - [MaxRecipientsPolicy](#1-maxrecipientspolicy-policy)
    - [RejectToolPolicy](#2-rejecttoolpolicy-policy)
    - [SpendLimitPolicy](#3-spendlimitpolicy-policy)

### Part 2: For Policy and Hook Developers

- [Tool Lifecycle Deep Dive](#tool-lifecycle-deep-dive)
- [Hook Parameter Structures](#hook-parameter-structures)
- [Hooks vs. Policies](#hooks-vs-policies)
- [Type Safety & Multi-Tool Context](#type-safety--multi-tool-context)
- [Creating New Hooks/Policies](#creating-new-hookspolicies)
- [Adding to the Registry](#-how-to-add-to-this-registry)

---

# Part 1: For Hooks and Policies Users

## Quick Overview

**Hooks** and **Policies** let you customize how tools behave:

- **Hooks**: Extensions that observe and modify tool execution (logging, tracking, etc.)
- **Policies**: Validation rules that can **block** tool execution if certain conditions aren't met

> [!NOTE]
> Only tools extending `BaseTool` support hooks and policies. Tools that directly implement the `Tool` interface do not.

## When Hooks and Policies are Called

Hooks can execute at 4 different points during a tool's lifecycle:

1. **Pre-Tool Execution** - Before anything happens, when parameters are passed
2. **Post-Parameter Normalization** - After parameters are validated and cleaned
3. **Post-Core Action** - After the main logic executes (e.g., transaction created), before tool execution when a
   transaction has been formed
4. **Post-Tool Execution** - After everything completes; after tool execution when a transaction has been signed and
   submitted

## How to Use Hooks and Policies

Add hooks and policies to your agent's context during initialization:

```typescript
import { HcsAuditTrailHook } from '@hashgraph/hedera-agent-kit/hooks';
import { MaxRecipientsPolicy, RejectToolPolicy } from '@hashgraph/hedera-agent-kit/policies';

const context = {
  hooks: [
    new HcsAuditTrailHook(['transfer_hbar_tool'], '0.0.12345'),
    new MaxRecipientsPolicy(5),
    new RejectToolPolicy(['delete_account_tool']),
  ],
  // ... other configuration
};
```

> [!NOTE]
> Policies and hooks are both attached through the same `context.hooks` array — there is no separate `policies` field. `AbstractPolicy` extends `AbstractHook`, so a policy is just a hook that can block execution.

> [!TIP]
> **Example Application**: See [Option I: Run the Audit Trail Agent](DEVEXAMPLES.md#option-i-run-the-audit-trail-agent)
> in the Developer Examples for a complete working implementation across different frameworks.

## Available Hooks

### 1. `HcsAuditTrailHook` (Hook)

**Description**:  
Provides an immutable audit trail by logging tool executions to a Hedera Consensus Service (HCS) topic.

> [!IMPORTANT]  
> **Supported Modes**: This hook supports `AgentMode.AUTONOMOUS` and `AgentMode.CUSTOM_EXECUTE_TX`. It throws before the
> tool executes in `RETURN_BYTES` and `CUSTOM_RETURN_BYTES` modes — no transaction was submitted, so there is nothing to
> audit.
>
> In `CUSTOM_EXECUTE_TX` mode, your `TransactionStrategy` must return `ExecuteStrategyResult`
> (`{ raw: RawTransactionResponse, humanMessage: string }`). This guarantees the hook receives the same shape as in
> `AUTONOMOUS` mode and can log the audit entry correctly.

> [!WARNING]  
> **HIP-991 (Paid Topics)**: If a paid topic is used, it will incur submission fees. Ensure the `loggingClient` has
> sufficient funds to avoid draining the account.

**Prerequisites**:

1. **Topic Creation**: The HCS topic must be created before initializing the hook.
2. **Permissions**: The Hedera account associated with the `loggingClient` (or the agent's operator account) must have
   permissions to submit messages to the topic (i.e., it must hold the `submitKey` if one is defined).

**Parameters**:

- `relevantTools`: `string[]` - List of tools to audit (e.g., `['transfer_hbar_tool', 'create_fungible_token_tool']`).
- `hcsTopicId`: `string` - The pre-created Hedera topic ID (e.g., `'0.0.12345'`).
- `loggingClient?`: `Client` - (Optional) A separate Hedera client for logging. If not provided, defaults to the agent's
  operator client. Must have submission access to the topic.

**Example Usage**:

```typescript
import { HcsAuditTrailHook } from '@hashgraph/hedera-agent-kit/hooks';

const auditHook = new HcsAuditTrailHook(
  ['transfer_hbar_tool', 'create_fungible_token_tool'],
  '0.0.12345' // Ensure this topic exists and the agent can post to it
);

// Add to your agent configuration
const context = {
  hooks: [auditHook],
  // ...
};
```

> [!NOTE]
> **Error Handling**: If the hook fails to post a message to HCS (e.g., due to network issues or incorrect topic ID), it
> will catch the error and log it to the CLI as `console.error`. Note that this might affect the auditing and it means
> that agent might have executed some transaction that was not logged in the auditing topic if misconfigured or external
> problems appeared. We are looking into further improvements of the auditing trail to make it more secure.

> [!NOTE]
> **Complete Examples**: See the Audit Trail agent implementations
> in [AI SDK](../examples/ai-sdk/audit-trail-agent.ts)
> or [LangChain v1](../examples/langchain-v1/audit-trail-agent.ts).

---

### 2. `HolAuditTrailHook` (Hook)

**Description**:  
Hook that writes [HOL-standards-compliant](https://hol.org) audit trails to an HCS session topic. It uses an HCS-2
INDEXED registry as the session topic to list audit entries.

> [!IMPORTANT]  
> **Supported Modes**: This hook supports `AgentMode.AUTONOMOUS` and `AgentMode.CUSTOM_EXECUTE_TX`. It throws before the
> tool executes in `RETURN_BYTES` and `CUSTOM_RETURN_BYTES` modes — no transaction was submitted, so there is nothing to
> audit.
>
> In `CUSTOM_EXECUTE_TX` mode, your `TransactionStrategy` must return `ExecuteStrategyResult`
> (`{ raw: RawTransactionResponse, humanMessage: string }`). This guarantees the hook receives the same shape as in
> `AUTONOMOUS` mode and can write a compliant HOL audit entry.

**Prerequisites**:

1. **Topic Creation**: The HCS topic must be created before initializing the hook.
2. **Standard Compliance**: To be fully compliant with the HCS-2 standard, the topic should be created with the memo
   `hcs-2:0:0`.

**Parameters**:

- `relevantTools`: `string[]` - List of tool names that trigger audit trail logging.
- `sessionId`: `string` - The Hedera topic ID (format `0.0.xxx`) used as the audit session registry.
- `loggingClient?`: `Client` - (Optional) A separate Hedera client used to submit audit messages to HCS. Defaults to
  the agent's operator client. Must have a local operator key capable of signing and submitting transactions.

**Example Usage**:

```typescript
import { HolAuditTrailHook } from '@hashgraph/hedera-agent-kit/hooks';

// Basic usage — agent's operator client is used for HCS submissions
const holAuditHook = new HolAuditTrailHook({
  relevantTools: ['transfer_hbar_tool', 'create_fungible_token_tool'],
  sessionId: '0.0.12345'
});

// With a dedicated logging client (e.g. when the agent's main client has no local key)
const holAuditHookWithLogger = new HolAuditTrailHook({
  relevantTools: ['transfer_hbar', 'create_token'],
  sessionId: '0.0.12345',
  loggingClient: myDedicatedLoggingClient,
});

// Add to your agent configuration
const context = {
  hooks: [holAuditHook],
  // ...
};
```

> [!NOTE]
> **Error Handling**: Similar to `HcsAuditTrailHook`, if this hook fails to log an audit entry, it will catch the error
> and log it to the CLI as `console.error` to avoid interrupting the tool's lifecycle. Note that this might affect the
> auditing and it means that agent might have executed some transaction that was not logged in the auditing topic if
> misconfigured or external problems appeared. We are looking into further improvements of the auditing trail to make it
> more secure.

---

## Available Policies

### 1. `MaxRecipientsPolicy` (Policy)

**Description**:  
A security policy that limits the number of recipients in transfer and airdrop operations. It blocks requests that
exceed a defined threshold to prevent massive unauthorized transfers.

**Default Supported Tools**:
By default, the policy knows how to count recipients for:

- `transfer_hbar_tool`
- `transfer_hbar_with_allowance_tool`
- `airdrop_fungible_token_tool`
- `transfer_fungible_token_with_allowance_tool`
- `transfer_non_fungible_token_tool`
- `transfer_non_fungible_token_with_allowance_tool`

**Parameters**:

- `maxRecipients`: `number` - Maximum number of recipients allowed.
- `additionalTools?`: `string[]` - (Optional) Extra tools to apply this policy to.
- `customStrategies?`: `Record<string, (params: any) => number>` - (Optional) A mapping of tool names to functions that
  count recipients. **If you add tools via `additionalTools`, you must provide a strategy for each one**, otherwise the
  policy will throw an error at runtime.

**Example with Custom Strategies**:

```typescript
import { MaxRecipientsPolicy } from '@hashgraph/hedera-agent-kit/policies';

// Basic usage with default tools only
const basicPolicy = new MaxRecipientsPolicy(5);

// With custom tool - strategy is REQUIRED
const extendedPolicy = new MaxRecipientsPolicy(
  5, // max 5 recipients
  ['my_custom_bulk_tool'], // additional tool
  {
    // This strategy is required for the custom tool
    'my_custom_bulk_tool': (params) => params.recipients.length
  }
);
```

> [!NOTE]
> **Complete Examples**: Check the [Policy Enforcement Agent](DEVEXAMPLES.md#option-h-run-the-policy-enforcement-agent)
> for full implementations in [AI SDK](../examples/ai-sdk/policy-enforcement-agent.ts)
> or [LangChain v1](../examples/langchain-v1/policy-enforcement-agent.ts).

---

### 2. `RejectToolPolicy` (Policy)

**Description**:
A restrictive policy used to explicitly disable specific tools. Even if a tool is technically available in a plugin,
this policy ensures the agent cannot execute it under any circumstances.

**Parameters**:

- `relevantTools`: `string[]` - The list of tool methods to be blocked (e.g., `['delete_account_tool', 'delete_topic_tool']`).

**Example Usage**:

```typescript
import { RejectToolPolicy } from '@hashgraph/hedera-agent-kit/policies';

const safetyPolicy = new RejectToolPolicy(['delete_account_tool']);

const context = {
  hooks: [safetyPolicy],
  // ...
};
```

---

### 3. `SpendLimitPolicy` (Policy)

**Description**:
A spending guard for agents that move funds. It caps how much HBAR and how much of each HTS fungible token the agent
can send within a rolling time window, and can restrict which accounts it may send to. Limits are set in display units
(`10` means 10 HBAR or 10 whole tokens, not tinybars or base units).

The policy checks the normalised parameters, so it sees exactly what goes into the transaction. Normalised HBAR amounts
can be `Hbar | Long | number | string`; all of them are read the way the SDK reads them. Token amounts are normalised to
base units, so the policy converts them back to display units with the token's decimals from the mirror node (cached per
token). Anything it cannot read (an unknown amount type, a missing recipient, a token ID it cannot parse, token decimals
it cannot fetch, a store that fails) blocks the call.

Token IDs are compared in canonical `shard.realm.num` form, both in `limits` and in transfers. `0.0.456858`,
`0 . 0 . 456858` (whitespace), `0.0.456858-abcde` (checksum) and the long-zero EVM address
`0x000000000000000000000000000000000006f89a` are all the same token and share one limit. A long-zero address is read as
shard 0, realm 0. A token ID that cannot be parsed (a name, a non-long-zero EVM address, an out-of-range number) blocks
the call, even with `allowUnlistedAssets`.

**Default Supported Tools**:

- `transfer_hbar_tool`
- `transfer_hbar_with_allowance_tool`
- `transfer_fungible_token_tool`
- `transfer_fungible_token_with_allowance_tool`
- `airdrop_fungible_token_tool`

Only what recipients receive is checked and counted; the sender's debit entry in the transfer list is ignored.

**Parameters** (a single options object):

- `limits`: `Record<string, number | string>` - Maximum amount per window, in display units. Keys are `'HBAR'` or a token
  ID (e.g. `{ HBAR: 100, '0.0.456858': 250 }`). A limit of `0` blocks that asset. The constructor throws on a key that
  is not `'HBAR'` or a token ID, or on two keys for the same asset.
- `windowMs?`: `number` - (Optional) Length of the rolling window. Defaults to 24 hours.
- `allowedRecipients?`: `string[] | Set<string> | (accountId, method) => boolean | Promise<boolean>` - (Optional)
  Accounts the agent may send to. A function is called on every check, so the list can change at runtime; if it throws,
  the transfer is blocked. Omit to allow any recipient.
- `store?`: `SpendLimitStore` - (Optional) Where confirmed spends are kept. Defaults to `InMemorySpendLimitStore`, which
  resets when the process restarts. Implement `getSpent(asset, since)` and `record(spend)` on top of a database to keep
  the history across restarts.
- `allowUnlistedAssets?`: `boolean` - (Optional) Let through assets that have no entry in `limits` (the allowlist still
  applies). Defaults to `false`. Token IDs that cannot be parsed are blocked either way.
- `releaseUnconfirmedAfterMs?`: `number` - (Optional, at your own risk) Release an approved amount this long after the
  check if the tool never confirms the transfer. Unset by default, so an unconfirmed amount counts for the whole window.
  With it set, a transfer that was submitted but never confirmed (see below) stops counting early, and the agent can
  spend past the limit.
- `customStrategies?`: `Record<string, (normalisedParams, context) => SpendLimitTransfer[]>` - (Optional) Extra tools
  (or overrides for the built-in ones) mapped to a function that lists their credits as
  `{ asset, accountId, amount }` in display units. Each key is added to `relevantTools`.

**When a spend is recorded**:

The policy checks and reserves the amount in `postParamsNormalizationHook`, so parallel tool calls cannot each pass the
check and together exceed the limit. `postToolExecutionHook`, which only runs after the transaction has executed
successfully (or its bytes were returned), confirms the reservation and records it in the store.

The policy fails closed on calls that are never confirmed. If the tool throws, the kit does not run the later hooks, and
the policy cannot tell a transaction that was never submitted from one that was submitted and then failed to report back
(e.g. a receipt timeout). The reserved amount therefore keeps counting as spent for the full window from the check, as
does a reservation whose tool returned an `ERROR` result. Set `releaseUnconfirmedAfterMs` only if you accept that
risk. Unconfirmed reservations are kept in memory, not in the store.

> [!IMPORTANT]
> - In `RETURN_BYTES` and `CUSTOM_RETURN_BYTES` modes the policy cannot know whether the returned bytes are signed later,
>   so it counts them as spent. A scheduled transfer counts when the schedule is created.
> - Put `SpendLimitPolicy` before other hooks in `context.hooks`, so that a failing hook later in the list cannot keep
>   it from recording an executed transfer.
> - The policy checks amounts against the limit when a call is approved. It does not guarantee that a transfer settles
>   within the same window.
> - The limits only cover the tools listed above. Other core tools can move value without being checked:
>   `create_account_tool` (initial balance), `delete_account_tool` (remaining balance), `transfer_erc20_tool`, the NFT
>   transfer tools, the allowance approval tools and `sign_schedule_transaction_tool`. Block the ones the agent does not
>   need with `RejectToolPolicy`, or cover them with `customStrategies` where the parameters carry the amount and
>   recipient.
> - `InMemorySpendLimitStore` forgets everything on restart, so an agent that restarts gets its full limit back. Use a
>   persistent store in any deployment that can restart. Unconfirmed reservations are not in the store and are lost
>   either way.
> - Reservations are per policy instance. Processes that share a store also share the spend history, but two of them can
>   pass the check at the same moment and together exceed the limit. Send transfers for one account through one process.

**Example Usage**:

```typescript
import { SpendLimitPolicy, RejectToolPolicy } from '@hashgraph/hedera-agent-kit/policies';

const spendLimit = new SpendLimitPolicy({
  limits: { HBAR: 100, '0.0.456858': 250 }, // per rolling 24h, display units
  allowedRecipients: ['0.0.1001', '0.0.1002'],
});

const context = {
  hooks: [spendLimit, new RejectToolPolicy(['approve_hbar_allowance_tool', 'approve_token_allowance_tool'])],
  // ...
};

// Dynamic allowlist, 1-hour window, custom tool
const hourly = new SpendLimitPolicy({
  limits: { HBAR: 10 },
  windowMs: 60 * 60 * 1000,
  allowedRecipients: async accountId => myPayees.has(accountId),
  customStrategies: {
    pay_invoice_tool: params => [{ asset: 'HBAR', accountId: params.payee, amount: params.hbar }],
  },
});
```

When a transfer is blocked, the error returned to the agent says why, e.g.
`Action transfer_hbar_tool blocked by policy: Spend Limit Policy (HBAR limit of 100 per 24h would be exceeded: 95 already spent, 10 requested)`.

---

# Part 2: For Policy and Hook Developers

## Tool Lifecycle Deep Dive

Every tool in the kit follows a standardized 7-stage lifecycle. The execution logic is defined in
`packages/core/src/shared/tools.ts`.

```text
[1. Pre-Tool Execution] --------> Hook: preToolExecutionHook
         |
[2. Parameter Normalization]
         |
[3. Post-Parameter Normalization] --> Hook: postParamsNormalizationHook
         |
[4. Core Action]
         |
[5. Post-Core Action] --------------> Hook: postCoreActionHook
         |
[6. Secondary Action] (skipped for query tools)
         |
[7. Post-Tool Execution] -----------> Hook: postToolExecutionHook
         |
[Result Returned]
```

**Stage Details:**

1. **Pre-Tool Execution**: Before any processing begins. Use for early validation or logging.
2. **Parameter Normalization**: The tool validates and cleans user input (not hookable).
3. **Post-Parameter Normalization**: After parameters are normalized. Use for parameter-based validation.
4. **Core Action**: Primary business logic executes (e.g., creating a transaction or running a query).
5. **Post-Core Action**: After core logic completes. Use to inspect or modify the result before submission.
6. **Secondary Action**: Transaction signing/submission happens (not hookable). Query tools skip this stage entirely — `shouldSecondaryAction` returns `false` and `secondaryAction` is never called.
7. **Post-Tool Execution**: After everything completes. Use for final logging or cleanup.

> [!IMPORTANT]
> **All 4 hook stages fire for every tool**, including query tools that skip the secondary action. Skipping stage 6 does not suppress `postToolExecutionHook`. The only difference for query tools is that in `postToolExecutionHook`, `toolResult` and `coreActionResult` are the same object (since no secondary action transformed the result).

## Hook Parameter Structures

Each hook receives specialized parameter objects and the **`method`** name (string) representing the tool being
executed. This allows hooks to target specific tools or apply general logic.

| Hook Stage                    | Params Object Contains                                                                          | Method Parameter | Use Case                                     |
|:------------------------------|:------------------------------------------------------------------------------------------------|:-----------------|:---------------------------------------------|
| `preToolExecutionHook`        | `context`, `rawParams`, `client`, `toolType`                                                    | `method: string` | Early validation, logging initial state      |
| `postParamsNormalizationHook` | `context`, `rawParams`, `normalisedParams`, `client`, `toolType`                                | `method: string` | Parameter-based policies, data enrichment    |
| `postCoreActionHook`          | `context`, `rawParams`, `normalisedParams`, `coreActionResult`, `client`, `toolType`            | `method: string` | Inspect/modify transaction before submission |
| `postToolExecutionHook`       | `context`, `rawParams`, `normalisedParams`, `coreActionResult`, `toolResult`, `client`, `toolType` | `method: string` | Final logging, audit trails, cleanup. For transaction tools `toolResult` is the submission result and `coreActionResult` is the pre-submission value; for query tools they are the same object. |

`toolType` is one of `'query'` / `'transaction'` / `'other'` — use `TOOL_TYPE` constants for safe comparisons.

> [!TIP]
> Use the `method` parameter to filter execution and apply **Type Guards** for safe parameter access.

---

## Hooks vs. Policies

### Hooks (`AbstractHook`)

Hooks are **non-blocking extensions** that observe and modify execution flow. They can:

- Log data
- Modify context state
- Enrich parameters
- Track metrics

They should not stop execution unless an error occurs.

**Example**: `HcsAuditTrailHook` logs execution details to an HCS topic without blocking.

### Policies (`AbstractPolicy`)

Policies are specialized Hooks designed to **validate** and **block** execution. They use `shouldBlock...` methods that
return boolean values. If `true` is returned, the `AbstractPolicy` base class throws an error, immediately halting the tool's
lifecycle.

**Policy Execution Flow:**

```text
[Stage: Pre-Tool Execution]
         |
    (Hook Entry)
         |
    [AbstractPolicy.preToolExecutionHook] (calls shouldBlockPreToolExecution)
         |
    [shouldBlockPreToolExecution?] -- Yes --> [THROW ERROR] --> (Error returned to LLM/Agent)
         |
         No
         |
[Proceed to Normalization Stage]
```

> [!IMPORTANT]
> **Policy Implementation Rule**: When creating a custom Policy, you **should** define logic in at least one of the
`shouldBlock...`
> methods (e.g., `shouldBlockPreToolExecution`, `shouldBlockPostParamsNormalization`, etc.). While the tool won't break
> if they are undefined, the policy won't perform any blocking logic. You **must not** override the native hook methods (
> e.g., `preToolExecutionHook`) as the `AbstractPolicy` base class uses these internally to trigger the blocking logic and throw
> errors.

**Available `shouldBlock...` methods:**

- `shouldBlockPreToolExecution()`
- `shouldBlockPostParamsNormalization()`
- `shouldBlockPostCoreAction()`
- `shouldBlockPostSecondaryAction()`

> [!NOTE]
> Every `AbstractPolicy` is an `AbstractHook`, but with pre-defined error handling and "block check" methods.

---

## Type Safety & Multi-Tool Context

Hooks declare the tools they target in `relevantTools` and narrow to them with `appliesToMethod()`. However, because
`AbstractHook` is generic, there is **no compile-time type safety** for parameters. When a hook targets multiple tools,
you must handle the various parameter structures using one of three patterns:

### 1. Universal Logic

**When to use:**

- Your hook performs the same operation across all tools
- Target tools share common parameter fields (e.g., `transfers`, `tokenId`)
- Logic is independent of parameters (e.g., counting tool calls)

**Approach**: Focus on the `context` for state management or apply generic processing (like recursive stringification)to
`rawParams`.

**Example**: `HcsAuditTrailHook` logs all inputs to HCS without needing to know each tool's schema.

```typescript
async postToolExecutionHook(
  params: PostSecondaryActionParams,
  method: string
) {
  // Works for all tools - generic logging
  const logEntry = {
    tool: method,
    timestamp: Date.now(),
    params: JSON.stringify(params.rawParams),
  };
  await this.logToHCS(logEntry);
}
```

### 2. Conditional Logic (Type Guards)

**When to use:**

- Your hook targets a small, known set of tools
- You need to access specific parameters
- Different tools require different handling

**Approach**: Check the `method` parameter and use **Type Guards** or safe casting.

**Example**:

```typescript
public async postParamsNormalizationHook(
  params: PostParamsNormalizationParams,
  method: string
): Promise<any> {
  // Filter and branch based on the tool
  switch (method) {
    case 'transfer_hbar_tool':
    case 'transfer_hbar_with_allowance_tool': {
      // Both tools share the normalised 'hbarTransfers' structure
      const p = params.normalisedParams as { hbarTransfers: Array<{ accountId: string; amount: Hbar }> };

      // Example: log the total credited amount (skip the sender's negative entry)
      const total = p.hbarTransfers
        .filter(t => !t.amount.isNegative())
        .reduce((sum, t) => sum + t.amount.toBigNumber().toNumber(), 0);
      console.log(`Total HBAR being transferred: ${total}`);
      break;
    }
    case 'create_account_tool': {
      const p = params.normalisedParams as { initialBalance: number };
      console.log(`Creating account with balance: ${p.initialBalance}`);
      break;
    }
  }
}
```

### 3. Strategy Pattern (Dependency Injection)

**When to use:**

- Your hook/policy needs to support "unknown" custom tools
- You want maximum extensibility
- Users should be able to extend your hook's behavior

**Approach**: Accept a **Strategy Map** (Record) during initialization that maps tool names to handling functions.

**Example**: `MaxRecipientsPolicy` uses a `customStrategies` map:

```typescript
export class MaxRecipientsPolicy extends AbstractPolicy {
  constructor(
    private maxRecipients: number,
    additionalTools: string[] = [],
    private customStrategies: Record<string, (params: any) => number> = {}
  ) {
    super();
    this.relevantTools = [...this.defaultTools, ...additionalTools];

    // Validate that all additional tools have strategies
    for (const tool of additionalTools) {
      if (!this.customStrategies[tool]) {
        throw new Error(`Custom tool "${tool}" requires a strategy function`);
      }
    }
  }

  protected async shouldBlockPostParamsNormalization(
    params: PostParamsNormalizationParams,
    method: string
  ): Promise<boolean> {
    let recipientCount: number;

    // Use custom strategy if provided
    if (this.customStrategies[method]) {
      recipientCount = this.customStrategies[method](params.normalisedParams);
    } else {
      // Use default counting logic
      recipientCount = this.countRecipientsDefault(method, params.normalisedParams);
    }

    return recipientCount > this.maxRecipients;
  }
}
```

**Usage:**

```typescript
const policy = new MaxRecipientsPolicy(
  5, // max 5 recipients
  ['my_custom_bulk_send'], // additional tool
  {
    'my_custom_bulk_send': (params) => params.recipients.length
  }
);
```

---

## Creating New Hooks/Policies

### Template for New Hook

```typescript
import {
  AbstractHook,
  PreToolExecutionParams,
  PostParamsNormalizationParams,
  PostCoreActionParams,
  PostSecondaryActionParams
} from '@hashgraph/hedera-agent-kit';

export class MyCustomHook extends AbstractHook {
  name = 'My Custom Hook';
  description = 'Detailed explanation of what this hook does';
  // List specific tools, or use ['*'] to apply to every tool regardless of method name.
  relevantTools = ['create_account_tool', 'transfer_hbar_tool'];

  // Implement any of the 4 hook methods you need.
  // Every one of them must start with the appliesToMethod guard - see Best Practices below.

  async preToolExecutionHook(params: PreToolExecutionParams, method: string) {
    // Early in the lifecycle - before parameter normalization
    if (!this.appliesToMethod(method)) return; // required: honours relevantTools

    // Access client, context, raw params, and toolType from the params object
    const client = params.client;
    const context = params.context;
    const rawParams = params.rawParams;
    const toolType = params.toolType; // 'query' | 'transaction' | 'other'

    // Your logic here
  }

  async postParamsNormalizationHook(params: PostParamsNormalizationParams, method: string) {
    // After parameters are validated and cleaned
    if (!this.appliesToMethod(method)) return;

    // Access normalized parameters and client
    const normalizedParams = params.normalisedParams;
    const client = params.client;

    // Your logic here
  }

  async postCoreActionHook(params: PostCoreActionParams, method: string) {
    // After main logic (e.g., transaction created but not submitted)
    if (!this.appliesToMethod(method)) return;

    // Access the core action result and client
    const txResult = params.coreActionResult;
    const client = params.client;

    // Your logic here
  }

  async postToolExecutionHook(params: PostSecondaryActionParams, method: string) {
    // After everything completes
    if (!this.appliesToMethod(method)) return;

    // Access the final tool result and client
    const finalResult = params.toolResult;
    const client = params.client;

    // Your logic here
  }
}
```

**Best Practices:**

1. **Method filtering**: Start every handler you override with `if (!this.appliesToMethod(method)) return;`.
   `BaseTool` invokes every registered hook for every tool, so `relevantTools` is only honoured by
   handlers that check it. A handler missing this guard runs for all tools and ignores
   `relevantTools` entirely, including the `['*']` wildcard. Policies do not need this: `AbstractPolicy`
   applies the guard in all four handlers before calling your `shouldBlock...` method.
2. **Naming**: Use descriptive names ending in `Hook`
3. **Description**: Clearly explain what the hook does and when to use it
4. **Error Handling**: Wrap your logic in try-catch to avoid breaking tool execution
5. **Performance**: Keep hook logic lightweight
6. **State**: Use instance fields on your hook class to persist data across invocations

### Template for New Policy

```typescript
import {
  AbstractPolicy,
  PreToolExecutionParams,
  PostParamsNormalizationParams,
  PostCoreActionParams,
  PostSecondaryActionParams
} from '@hashgraph/hedera-agent-kit';
import { Hbar } from '@hiero-ledger/sdk';

export class MyCustomPolicy extends AbstractPolicy {
  name = 'My Custom Policy';
  description = 'Detailed explanation of what this policy blocks';
  relevantTools = ['transfer_hbar_tool', 'airdrop_fungible_token_tool'];

  // Implement at least one of the shouldBlock... methods for the policy to function
  // Return true to BLOCK execution, false to ALLOW
  // These methods can return boolean or Promise<boolean>

  protected shouldBlockPreToolExecution(
    params: PreToolExecutionParams,
    method: string
  ): boolean | Promise<boolean> {
    // Block based on raw parameters (before normalization)
    const {rawParams} = params;

    // Example: block specific accounts
    // return rawParams.accountId === '0.0.blocked';

    return false;
  }

  protected shouldBlockPostParamsNormalization(
    params: PostParamsNormalizationParams,
    method: string
  ): boolean | Promise<boolean> {
    // Block based on normalized parameters
    const {normalisedParams} = params;

    // Example: payment-intent policy for transfer_hbar_tool — block unless
    // every recipient and amount matches an approved payment intent.
    // For this tool the normalised amounts are Hbar instances, and the array
    // also contains the sender's negative (debit) entry — skip it.
    const approved = { recipient: '0.0.800', maxAmount: new Hbar(10) };
    const recipients = (normalisedParams.hbarTransfers ?? []).filter(
      (t: any) => !t.amount.isNegative(),
    );
    return recipients.some(
      (t: any) =>
        String(t.accountId) !== approved.recipient ||
        t.amount.toTinybars().greaterThan(approved.maxAmount.toTinybars()),
    );
  }

  protected shouldBlockPostCoreAction(
    params: PostCoreActionParams,
    method: string
  ): boolean | Promise<boolean> {
    // Block based on the result of core action
    const {coreActionResult} = params;

    // Example: inspect the created transaction
    // return someValidationOn(coreActionResult);

    return false;
  }

  protected shouldBlockPostSecondaryAction(
    params: PostSecondaryActionParams,
    method: string
  ): boolean | Promise<boolean> {
    // Block based on final result (rarely used)
    const {toolResult} = params;

    return false;
  }
}
```

**Best Practices:**

1. **Naming**: Use descriptive names ending in `Policy`
2. **Error Messages**: The `AbstractPolicy` base class will create error messages. For custom messages, you can throw your own
   error in the `shouldBlock...` method
3. **Specificity**: Be specific about what conditions trigger blocking
4. **Documentation**: Clearly document what conditions will block execution
5. **Performance**: Keep validation logic fast
6. **Return Values**: Always return a boolean (true = block, false = allow)

**Common Policy Patterns:**

```typescript
// 1. Threshold Policy
protected shouldBlockPostParamsNormalization(
  params: PostParamsNormalizationParams,
  method: string
): boolean {
  return params.normalisedParams.amount > this.maxAmount;
}

// 2. Allowlist/Blocklist Policy
protected shouldBlockPreToolExecution(
  params: PreToolExecutionParams,
  method: string
): boolean {
  return this.blockedAccounts.includes(params.rawParams.accountId);
}

// 3. Time-based Policy
protected shouldBlockPreToolExecution(
  params: PreToolExecutionParams,
  method: string
): boolean {
  const hour = new Date().getHours();
  return hour < 9 || hour > 17; // Block outside business hours
}

// 4. Rate Limiting Policy (using an instance field)
private callCount = 0;

protected shouldBlockPreToolExecution(
  params: PreToolExecutionParams,
  method: string
): boolean {
  this.callCount++;
  return this.callCount > this.maxCallsPerSession;
}

// 5. Read-only Policy - block any tool that is not a query tool
//    Stops any hook-aware tool (i.e. extending BaseTool) from submitting a transaction.
//    relevantTools = ['*'] applies the policy to every tool.
protected shouldBlockPreToolExecution(
  params: PreToolExecutionParams,
  method: string
): boolean {
  return params.toolType !== TOOL_TYPE.QUERY;
}
```

**Building a read-only agent with `toolType`**

Rather than filtering tools by name prefix, use `toolType` to declaratively build an agent
that can never submit transactions. This works at two levels:

_Option A — filter before passing tools to the LLM:_

For adapters whose `getTools()` returns an **array** (LangChain, ADK, ElizaOS):

```ts
import { TOOL_TYPE } from '@hashgraph/hedera-agent-kit';

// Only hand query tools to the LLM — no transaction tools included.
const readOnlyTools = toolkit.getTools().filter(t => t.toolType === TOOL_TYPE.QUERY);
```

For the **AI SDK** adapter, `getTools()` returns a keyed record — filter with `Object.entries`:

```ts
import { TOOL_TYPE } from '@hashgraph/hedera-agent-kit';

const allTools = toolkit.getTools();
const readOnlyTools = Object.fromEntries(
  Object.entries(allTools).filter(([, t]) => t.toolType === TOOL_TYPE.QUERY),
);
```

_Option B — enforce via policy (defence-in-depth):_

```ts
import { AbstractPolicy, TOOL_TYPE } from '@hashgraph/hedera-agent-kit';
import type { PreToolExecutionParams } from '@hashgraph/hedera-agent-kit';

export class ReadOnlyPolicy extends AbstractPolicy {
  name = 'ReadOnlyPolicy';
  description = 'Blocks any tool that is not a read-only query tool';
  // '*' applies this policy to every tool regardless of method name
  relevantTools = ['*'];

  protected shouldBlockPreToolExecution(
    params: PreToolExecutionParams,
    _method: string,
  ): boolean {
    return params.toolType !== TOOL_TYPE.QUERY;
  }
}

// Attach to context:
const context: Context = {
  hooks: [new ReadOnlyPolicy()],
  // ...
};
```

Both approaches are complementary: Option A reduces the tool list seen by the LLM; Option B
adds a runtime guardrail that blocks a transaction tool that slipped into the list.

> [!WARNING]
> Option B only covers tools extending `BaseTool` (including `BaseQueryTool` and
> `BaseTransactionTool`), because policies are invoked from `BaseTool.execute()`. Custom
> plugins may still ship v3-style object-literal tools, which
> [do not support hooks and policies](./PLUGINS.md#recommended-extend-basetool-v4) and therefore
> cannot be blocked. If your toolset contains any, Option A is the only reliable guard.

---

## 📝 How to Add to this Registry

When adding a new Hook or Policy:

1. **Implementation**: Add the implementation file to `packages/core/src/hooks` or `packages/core/src/policies`
2. **Export**: Export it from the appropriate index file
3. **Documentation**: Add a new section in [Available Hooks](#available-hooks) or [Available Policies](#available-policies) with:
    - Name and Type (Hook or Policy)
    - Description
    - Prerequisites (if any)
    - Configuration Parameters
    - Example Usage
4. **Testing**: Add unit, integration and e2e tests in the corresponding test directory
5. **Update**: Ensure your `relevantTools` are clearly defined
