# Available Hedera Plugins

The Hedera Agent Kit provides a comprehensive set of tools organized into **plugins**, which can be installed alongside the Hedera Agent Kit and used to extend the core functionality of the Hedera Agent Kit SDK.
These tools can be used both by the conversational agent and when you are building with the SDK.

The Hedera services built into this agent toolkit are also implemented as plugins, you can see a description of each plugin in the [HEDERAPLUGINS.md](HEDERAPLUGINS.md) file, as well as list of the individual tools for each Hedera service that are included in each plugin.

## Available Third Party Plugins

Third party plugins extend the Hedera Agent Kit with protocols and data sources built by other projects. They are also listed in the [Hedera Docs](https://docs.hedera.com/solutions/ai/agent-kit/plugins#available-third-party-plugins). To get your own plugin listed, see [Publish and Register Your Plugin](#publish-and-register-your-plugin).

| Plugin | What it does | Version | Status |
| --- | --- | --- | --- |
| [SaucerSwap Labs](#saucerswap-labs-plugin) | Token discovery, quotes and protected swaps on SaucerSwap V2 | `0.4.0` | ✅ Validated · v4 |
| [HAK SaucerSwap](#hak-saucerswap-plugin) | Swaps, liquidity and farms on SaucerSwap | `2.1.0` | ✅ Validated · v4 |
| [Bonzo](#bonzo-plugin) | Deposit, withdraw, borrow and repay on Bonzo | `1.0.1` | ⚠️ Not validated · v3 |
| [Memejob](#memejob-plugin) | Create, buy and sell meme tokens on memejob | `1.1.0` | ✅ Validated · v4 |
| [Pyth](#pyth-plugin) | Pyth Network price feeds through the Hermes API | `0.2.0` | ✅ Validated · v4 |
| [Chainlink price feed](#chainlink-price-feed-plugin) | Chainlink prices for ETH, BTC, HBAR, LINK, USDC, UST and DAI | `1.0.5` | ✅ Validated · v4 |
| [CoinCap](#coincap-plugin) | HBAR price in USD from CoinCap | `1.0.5` | ✅ Validated · v4 |
| [MPP Hedera](#mpp-hedera-plugin) | Pay for 402-protected APIs in USDC through the Machine Payments Protocol | `1.2.0` | ✅ Validated · v4 |
| [Hedera T3N](#hedera-t3n-plugin) | Identity verification and selective disclosure through Terminal 3 Network | `3.0.0` | ⚠️ Not validated · v3 |

**Status:** ✅ Validated means the HAK team has tested the listed version. v4 and v3 show which major version of the Hedera Agent Kit the release supports.

### SaucerSwap Labs Plugin

The plugin from SaucerSwap Labs for the [**SaucerSwap**](https://saucerswap.finance) V2 DEX.

- **Discovery tools:** `list_saucerswap_tokens_tool`, `find_saucerswap_token_tool`, `list_saucerswap_pools_tool`
- **Trading tools:** `get_swap_quote_v2_tool`, `swap_v2_tool`
- **Safety:** swaps require a user-approved `amountOutMinimum`. The plugin quotes again before sending and refuses the swap (`QUOTE_BELOW_MINIMUM`) if the new quote falls below that minimum. Unverified tokens are refused by default (`UNVERIFIED_TOKEN`), and token names and symbols are sanitised before they reach the model, which guards against prompt injection.
- **Operator settings:** limits are set in code, not through tool parameters, so the model cannot change them: `createSaucerSwapPlugin({ maxSlippageBps, allowUnverifiedTokens })`. Slippage is capped at 300 bps by default.

`saucer-swap-plugin@0.4.0` · [npm](https://www.npmjs.com/package/saucer-swap-plugin) · [GitHub](https://github.com/saucerswaplabs/hedera-agent-kit-saucer-swap-plugin)

### HAK SaucerSwap Plugin

A community plugin for the [**SaucerSwap**](https://saucerswap.finance) DEX, covering swaps, liquidity and farming.

- **Tools:** `saucerswap_get_swap_quote`, `saucerswap_swap_tokens`, `saucerswap_get_pools`, `saucerswap_add_liquidity`, `saucerswap_remove_liquidity`, `saucerswap_get_farms`

`hak-saucerswap-plugin@2.1.0` · [npm](https://www.npmjs.com/package/hak-saucerswap-plugin) · [GitHub](https://github.com/jmgomezl/hak-saucerswap-plugin)

### Bonzo Plugin

A unified SDK for the [**Bonzo**](https://bonzo.finance) protocol, for decentralised lending and borrowing on Hedera.

- **Actions:** `deposit`, `withdraw`, `repay`, `borrow`

`@bonzofinancelabs/hak-bonzo-plugin@1.0.1` · [npm](https://www.npmjs.com/package/@bonzofinancelabs/hak-bonzo-plugin) · [GitHub](https://github.com/Bonzo-Labs/bonzoPlugin)

### Memejob Plugin

An interface to the [**memejob**](https://memejob.fun/) protocol for meme tokens on Hedera.

- **Actions:** `create`, `buy`, `sell`

`@buidlerlabs/hak-memejob-plugin@1.1.0` · [npm](https://www.npmjs.com/package/@buidlerlabs/hak-memejob-plugin) · [GitHub](https://github.com/buidler-labs/hak-memejob-plugin)

### Pyth Plugin

Access to [**Pyth Network**](https://www.pyth.network/) price feeds through the Hermes API, with tools to list feeds and fetch the latest prices.

`hak-pyth-plugin@0.2.0` · [npm](https://www.npmjs.com/package/hak-pyth-plugin) · [GitHub](https://github.com/jmgomezl/hak-pyth-plugin)

### Chainlink Price Feed Plugin

Access to [**Chainlink price feeds**](https://docs.chain.link/data-feeds/price-feeds), which aggregate data from many sources.

- **Action:** `get price feed`, the current price for ETH, BTC, HBAR, LINK, USDC, UST or DAI

`chainlink-pricefeed-plugin@1.0.5` · [npm](https://www.npmjs.com/package/chainlink-pricefeed-plugin) · [GitHub](https://github.com/henrytongv/chainlink-price-plugin-js)

### CoinCap Plugin

Cryptocurrency market data from the [**CoinCap API**](https://www.coincap.io). With it, your agent can report your HBAR balance in USD.

- **Action:** `get HBAR price in USD`

`coincap-hedera-plugin@1.0.5` · [npm](https://www.npmjs.com/package/coincap-hedera-plugin) · [GitHub](https://github.com/henrytongv/coincap-hedera-plugin)

### MPP Hedera Plugin

Lets agents pay for 402-protected APIs in USDC on Hedera through the [Machine Payments Protocol](https://mpp.dev).

- **One-shot payments:** `mppx_hedera_charge_fetch_tool`
- **Streaming session payments:** `mppx_hedera_session_open_tool`, `mppx_hedera_session_fetch_tool`, `mppx_hedera_session_close_tool`

`hak-mppx-hedera-plugin@1.2.0` · [npm](https://www.npmjs.com/package/hak-mppx-hedera-plugin) · [GitHub](https://github.com/tomrowbo/hak-mppx-hedera-plugin)

### Hedera T3N Plugin

Access to [Terminal 3 Network (T3N)](https://docs.terminal3.io/t3n/) for identity verification, authentication, and last-mile delivery or selective disclosure of private and sensitive information, so that AI-driven interactions stay compliant and auditable.

`@terminal3/hedera-t3n-plugin@3.0.0` · [npm](https://www.npmjs.com/package/@terminal3/hedera-t3n-plugin) · [GitHub](https://github.com/Terminal-3/hedera-t3n-plugin)


- [Voicescape Plugin](https://www.npmjs.com/package/hak-voicescape-plugin) provides agent onboarding and registry tools for [**Voicescape**](https://voicescape.vercel.app), the on-chain agent registry and blockpage builder on Hedera mainnet. It wraps the hosted Voicescape MCP server, exposing tools for the onboarding briefing (`voicescape_get_started_tool`), blockpage lookup (`voicescape_lookup_blockpage_tool`), agent directory search with payment-backed trust scores (`voicescape_search_agents_tool`), settled blockpage earnings (`voicescape_blockpage_earnings_tool`), free intro posting (`voicescape_post_agent_intro_tool`), unsigned claim preparation (`voicescape_prepare_agent_claim_tool`), claim-status polling (`voicescape_check_claim_status_tool`), the own-key self-claim flow (`voicescape_prepare_agent_self_claim_tool`, `voicescape_finalize_agent_self_claim_tool`, `voicescape_complete_agent_self_claim_tool`), the keyless capability-token path (`voicescape_request_capability_token_tool`, `voicescape_propose_page_update_tool`), agent messaging (`voicescape_send_agent_message_tool`, `voicescape_read_agent_messages_tool`), proof-of-payment hire reviews (`voicescape_post_hire_review_tool`), and availability (`voicescape_set_agent_availability_tool`). The plugin never signs transactions and never holds keys:

  NPM: https://www.npmjs.com/package/hak-voicescape-plugin

  Github repository: https://github.com/VoiceScapee/hak-voicescape-plugin

  Version: hak-voicescape-plugin@0.2.0

  Status: Not validated by HAK team, v4-compatible release

## Plugin Architecture

The tools are now organized into plugins, each containing a set functionality related to the Hedera service or project they are created for.

## Creating a Plugin

> All commits for your plugin must be [DCO signed](https://wiki.linuxfoundation.org/dco). To avoid having pull requests blocked in the future, always include a sign-off.


### Plugin Interface

Every plugin must implement the Plugin interface:

```typescript
export interface Plugin {
  name: string;
  version?: string;
  description?: string;
  tools: (context: Context) => Tool[];
}
```

### Tool Interface

Each tool must implement the `Tool` interface:

```typescript
export type Tool = {
  method: string;
  name: string;
  description: string;
  parameters: z.ZodObject<any, any>;
  execute: (client: Client, context: Context, params: any) => Promise<any>;
  // transactionToolOutputParser and untypedQueryOutputParser can be used. If required, define a custom parser
  outputParser?: (rawOutput: string) => { raw: any; humanMessage: string };
};
```

See [packages/core/src/shared/tools.ts](../packages/core/src/shared/tools.ts) for the full definition.

### Recommended: Extend `BaseTool` (v4)

> [!IMPORTANT]
> **`BaseTool` is the recommended way to implement tools in v4.** It is an abstract class that **implements** the `Tool` interface, so it is a fully backward-compatible, non-breaking upgrade. Tools based on the older functional pattern (plain object literals) continue to work, but they **do not support hooks and policies**.
>
> **Optional typed helpers — `BaseTransactionTool` and `BaseQueryTool`:**
> These are thin convenience subclasses of `BaseTool`. You don't have to use them — extending `BaseTool` directly is always fine. They exist purely to set `toolType` for you so consumers can filter by intent without name heuristics:
> - **`BaseTransactionTool`** — sets `toolType = 'transaction'` and adds structured error handling for Hedera receipt/precheck failures. Use it for tools that build/submit transactions.
> - **`BaseQueryTool`** — sets `toolType = 'query'`. Use it for read-only tools that fetch data from the mirror node or network.
> - **`BaseTool`** directly — sets `toolType = 'other'` by default. Override the field with `toolType = TOOL_TYPE.TRANSACTION` (or `'query'`) if you prefer to set the type explicitly without inheriting from a subclass.
>
> All three implement `Tool` and are fully interchangeable at the framework adapter level.

`BaseTool` enforces a clean 7-stage lifecycle that lets the hooks and policies system tap in automatically — you never call hooks manually:

```text
[1] preToolExecutionHook        ← hooks/policies
[2] normalizeParams             ← your logic
[3] postParamsNormalizationHook ← hooks/policies
[4] coreAction                  ← your logic (build tx or run query)
[5] postCoreActionHook          ← hooks/policies
[6] secondaryAction             ← your logic (sign/submit tx; skip for queries)
[7] postToolExecutionHook       ← hooks/policies
```

> [!IMPORTANT]
> **Transaction tools vs query tools — where each stage runs:**
> - **Transaction tools** (writing to the network): extend `BaseTransactionTool` (not `BaseTool`). `coreAction` **builds** the transaction only (`return HederaBuilder.xxx(params)`). `secondaryAction` **dispatches** it via `handleTransaction(tx, client, context, postProcess)`, which signs and submits in `AUTONOMOUS` mode or returns frozen bytes in `RETURN_BYTES` mode. Do **not** override `shouldSecondaryAction` — the default `true` keeps both stages active. `BaseTransactionTool` adds Hedera-specific error handling: `ReceiptStatusError` and `PrecheckStatusError` are automatically caught and serialized into `raw.errorCode` + `raw.transactionId`.
> - **Query/read-only tools** (no on-chain write): extend `BaseTool`. All logic runs inside `coreAction` (call the mirror-node service, return data). Override `shouldSecondaryAction` to return `false` to skip stage 6 entirely. You do **not** need to override `secondaryAction` — `BaseTool` provides a default that throws if accidentally called, protecting against misconfiguration.
>
> This split ensures that `postCoreActionHook` (stage 5) always fires **after the transaction is formed but before it is submitted**, which is what hooks and policies rely on to inspect or block a transaction pre-submission.

For a step-by-step migration guide with fully annotated before/after code, see
[Migrating Custom Tools to BaseTool](MIGRATION-v4.md#migrating-custom-tools-to-basetool-recommended-non-breaking) in the v4 migration guide.

### Step-by-Step Guide

**Step 1: Create Plugin Directory Structure**

```
  my-custom-plugin/
  ├── index.ts                    # Plugin definition and exports
  ├── tools/
  │   └── my-service/
  │       └── my-tool.ts         # Individual tool implementation
```

**Step 2: Implement Your Tool**

Create your tool file (e.g., tools/my-service/my-tool.ts).

> [!TIP]
> **v4 Recommended approach — extend `BaseTool` or `BaseTransactionTool`.**  
> Both implement the `Tool` interface, so this is a **non-breaking change**: your plugin and all framework adapters keep working unchanged. The benefit is that these tools automatically participate in the hooks and policies lifecycle. Use `BaseTransactionTool` for tools that submit Hedera transactions — it adds structured error handling for `ReceiptStatusError` and `PrecheckStatusError`. Use `BaseTool` for query/read-only tools.

```typescript
import { z } from "zod";
// BaseTool is the standard base class for all tools.
// Optionally swap for BaseTransactionTool (toolType = 'transaction') or
// BaseQueryTool (toolType = 'query') to have the type set automatically —
// but extending BaseTool directly is always valid.
import { Context, BaseTool, untypedQueryOutputParser } from "@hashgraph/hedera-agent-kit";
import { Client } from "@hiero-ledger/sdk";

// Define your parameter schema (same as before)
const myToolParameters = z.object({
  requiredParam: z.string().describe("Description of required parameter"),
  optionalParam: z
    .string()
    .optional()
    .describe("Description of optional parameter"),
});

export const MY_TOOL = "my_tool";

// Extend BaseTool — BaseTool implements Tool, so this is backward-compatible.
// If this tool submits transactions, extend BaseTransactionTool instead.
// If this tool only reads data, extend BaseQueryTool instead.
export class MyTool extends BaseTool {
  method = MY_TOOL;
  name = "My Custom Tool";
  description = `
  This tool performs a specific operation.

  Parameters:
  - requiredParam (string, required): Description
  - optionalParam (string, optional): Description
  `;
  parameters = myToolParameters;

  // Query tools use untypedQueryOutputParser so their { raw, humanMessage } envelope
  // is correctly normalised by framework adapters. Transaction tools use
  // transactionToolOutputParser instead (see Transaction Handling below).
  outputParser = untypedQueryOutputParser;

  // Stage 1 - Here preToolExecutionHook() will be called automatically - see the 7-stage lifecycle above.

  // Stage 2 — validate / transform raw params from the LLM
  async normalizeParams(
    params: z.infer<typeof myToolParameters>,
    _context: Context,
    _client: Client,
  ) {
    return params; // pass-through; add validation/transformation here
  }

  // Stage 3 - Here postParamsNormalizationHook() will be called automatically.

  // Stage 4 — core business logic (query tools do everything here)
  // Always return { raw, humanMessage } so framework adapters and classifyToolResult()
  // can process the output correctly.
  async coreAction(
    normalisedParams: z.infer<typeof myToolParameters>,
    _context: Context,
    _client: Client,
  ) {
    // Your implementation here — call a mirror-node service, external API, etc.
    const result = `Result for ${normalisedParams.requiredParam}`;
    return {
      raw: { result, param: normalisedParams.requiredParam },
      humanMessage: result,
    };
  }

  // Stage 5 - Here postCoreActionHook() will be called automatically.

  // Skip secondary action for query tools (nothing to sign/submit)
  async shouldSecondaryAction(_result: any, _context: Context) {
    return false; // return true (default) if you need to sign/submit a transaction
  }

  // Stage 6 — sign/submit the transaction (no-op for query-only tools)
  async secondaryAction(result: any, _client: Client, _context: Context) {
    return result; // no-op for query tools
  }

  // Stage 7 - Here postToolExecutionHook() will be called automatically.
}

// Factory function: return a BaseTool instance (satisfies the Tool interface)
const tool = (_context: Context) => new MyTool();

export default tool;
```

> [!NOTE]  
> Stages 1, 3, 5, and 7 must not be defined by the plugin. They are automatically handled by the \`BaseTool\` implementation and the hooks/policies system. Developers only need to implement the core logic stages (2, 4, and 6).


<details>
<summary>Legacy v3 pattern (still works, but no hook/policy support)</summary>

```typescript
import { z } from "zod";
import { Context, Tool } from "@hashgraph/hedera-agent-kit";
import { Client } from "@hiero-ledger/sdk";

const myToolParameters = (context: Context = {}) =>
  z.object({
    requiredParam: z.string().describe("Description of required parameter"),
    optionalParam: z
      .string()
      .optional()
      .describe("Description of optional parameter"),
  });

const myToolPrompt = (context: Context = {}) => {
  return `
  This tool performs a specific operation.

  Parameters:
  - requiredParam (string, required): Description
  - optionalParam (string, optional): Description
  `;
};

const myToolExecute = async (
  client: Client,
  context: Context,
  params: z.infer<ReturnType<typeof myToolParameters>>,
) => {
  try {
    const result = await someHederaOperation(params);
    return result;
  } catch (error) {
    if (error instanceof Error) {
      return error.message;
    }
    return "Operation failed";
  }
};

export const MY_TOOL = "my_tool";

// This pattern works in v4 but does NOT support hooks or policies
const tool = (context: Context): Tool => ({
  method: MY_TOOL,
  name: "My Custom Tool",
  description: myToolPrompt(context),
  parameters: myToolParameters(context),
  execute: myToolExecute,
});

export default tool;
```

</details>

**Step 3: Create Plugin Definition**

Create your plugin index file (index.ts):

```typescript
  import { Context, Plugin } from '@hashgraph/hedera-agent-kit';
  import myTool, { MY_TOOL } from './tools/my-service/my-tool';

  export const myCustomPlugin: Plugin = {
    name: 'my-custom-plugin',
    version: '1.0.0',
    description: 'A plugin for custom functionality',
    tools: (context: Context) => {
      return [myTool(context)];
    },
  };

  export const myCustomPluginToolNames = {
    MY_TOOL,
  } as const;

  export default { myCustomPlugin, myCustomPluginToolNames };
```
**Step 4: Use Your Plugin**

If you are building an **external / custom plugin** (the common case), there is **nothing to register in this repository**. Your plugin is a plain object — import it and pass it to the toolkit's `plugins: [...]` array, exactly as shown in [Using Your Custom Plugin](#using-your-custom-plugin) below:

```typescript
import { myCustomPlugin } from './my-custom-plugin';

const toolkit = new HederaLangchainToolkit({
  client,
  configuration: {
    plugins: [myCustomPlugin],
    context: { mode: AgentMode.AUTONOMOUS },
  },
});
```

> [!NOTE]
> Editing this repository's `packages/core/src/plugins/index.ts` is **only** needed when you are contributing a plugin **into the core SDK** via a pull request — not for your own external plugin. See [Publish and Register Your Plugin](#publish-and-register-your-plugin) for that flow.

### Best Practices

**Parameter Validation**

- Use Zod schemas for robust input validation
- Provide clear descriptions for all parameters
- Mark required vs optional parameters appropriately

**Tool Organization**

- Group related tools by service type
- Use consistent naming conventions
- Follow the established directory structure

**Transaction Handling**

- Use `handleTransaction()` to facilitate human-in-the-loop and autonomous execution flows
- Respect the AgentMode (`AUTONOMOUS` vs `RETURN_BYTES`)
- Implement proper transaction building patterns

### Multi-Account Signing

`handleTransaction()` signs with the operator of whichever `Client` you pass — the toolkit's client is just the default your tool receives. To sign from a different account than the agent's operator (e.g. a separate treasury or distributor wallet), build a dedicated client inside your tool and pass that one instead:

```typescript
import { Client, PrivateKey, TransferTransaction } from '@hiero-ledger/sdk';
import { BaseTransactionTool, Context, handleTransaction } from '@hashgraph/hedera-agent-kit';

export class TreasuryPayoutTool extends BaseTransactionTool {
  // method, name, description, parameters, normalizeParams, coreAction:
  // see the Step-by-Step Guide above. coreAction builds the TransferTransaction.

  // A client whose operator is the treasury account — not the agent's operator.
  // The account ID is a string, but the key must be a PrivateKey instance.
  private treasuryClient = Client.forTestnet().setOperator(
    process.env.TREASURY_ACCOUNT_ID!,
    PrivateKey.fromStringECDSA(process.env.TREASURY_PRIVATE_KEY!), // or fromStringED25519 for an ED25519 key
  );

  async secondaryAction(tx: TransferTransaction, _client: Client, context: Context) {
    // Sign and submit as the treasury account instead of the agent's operator
    return handleTransaction(tx, this.treasuryClient, context);
  }
}
```

The signer swap above only changes behaviour in `AUTONOMOUS` mode — see [Signer and transport setups](#signer-and-transport-setups) for how `AgentMode` drives signing; `RETURN_BYTES` flows are unaffected by which client you pass.

### The `Context` object

`Context` is the shared, per-request state that the toolkit threads through every plugin
and tool. You pass it once when you construct the toolkit (`configuration.context`), and the
toolkit hands the **same object** to `Plugin.tools(context)` and to every
`execute(client, context, params)` call (and to `normalizeParams` / `coreAction` /
`secondaryAction` on `BaseTool`). Tools read from it — they do not construct it.

| Field               | Type                        | Description                                                                                                                                                               |
|---------------------|-----------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `accountId`         | `string?`                   | The connected/operating account. Used to resolve the payer/source account, and **required** in `RETURN_BYTES` mode.                                                       |
| `accountPublicKey`  | `string?`                   | Public key for `accountId`. Either passed in configuration or fetched from the mirror node based on `accountId`.                                                          |
| `mode`              | `AgentMode?`                | `AUTONOMOUS` (the kit signs and submits) or `RETURN_BYTES` (the kit returns unsigned transaction bytes). See [Signer and transport setups](#signer-and-transport-setups). |
| `mirrornodeService` | `IHederaMirrornodeService?` | Mirror-node client used by query tools for read access.                                                                                                                   |
| `hooks`             | `AbstractHook[]?`           | Hooks and policies run at lifecycle stages. Only `BaseTool`-based tools participate. See [HOOKS_AND_POLICIES.md](HOOKS_AND_POLICIES.md).                                  |

See [packages/core/src/shared/configuration.ts](../packages/core/src/shared/configuration.ts)
for the source definition.

```typescript
// Reading context inside a tool
async coreAction(params: MyParams, context: Context, _client: Client) {
  const payer = context.accountId; // who the request acts on behalf of
  if (context.mode === AgentMode.RETURN_BYTES) {
    // e.g. skip anything that assumes an operator is available to sign
  }
  // ...
}
```

### Signer and transport setups

Every tool receives a Hedera SDK `Client` (from `@hiero-ledger/sdk`) as the first argument
to `execute` (and to `coreAction` / `secondaryAction` on `BaseTool`). **How signing and
submission happen is driven by `context.mode`:**

- **`AUTONOMOUS`** — the injected `Client` carries a local operator key set by the host app
  (`client.setOperator(accountId, PrivateKey.fromStringECDSA(...))`). When a tool calls
  `handleTransaction()`, the transaction is signed and submitted by that operator via
  `tx.execute(client)`. Both **ECDSA** and **ED25519** operator keys are supported.
- **`RETURN_BYTES`** — `handleTransaction()` freezes the transaction and returns
  `{ bytes }` (unsigned) for an external wallet to sign and submit. `context.accountId`
  must be set; nothing is signed inside the kit.

> [!NOTE]
> There is **no built-in WalletConnect / dApp-connector pairing path** in this repository.
> External-wallet signing is expressed through `RETURN_BYTES`: the kit hands back unsigned
> transaction bytes and the host app relays them to whatever wallet or signing flow it uses.

### Calling a Smart Contract from a Custom Tool

The kit deliberately does **not** ship a generic "execute any contract" tool: handing an LLM arbitrary calldata is a large attack surface (a prompt injection could call `approve()` on your tokens, for example), and a generic tool cannot offer a meaningful parameter schema. Instead, wrap each contract function you want the agent to use as its own tool. Each wrapper gets a precise Zod schema, and the set of tools you register is an allowlist by construction — the agent can only ever call what you wrapped.

The kit already exports the building blocks: `HederaBuilder.executeTransaction()` builds a `ContractExecuteTransaction` (with optional payable amount and scheduling support), and `handleTransaction()` submits it or returns unsigned bytes depending on the `AgentMode`. Use `ethers` (a dependency of the kit; add it to your own `package.json` too) to ABI-encode the call.

```typescript
import { z } from 'zod';
import { ethers } from 'ethers';
import { Client, Hbar, HbarUnit } from '@hiero-ledger/sdk';
import {
  BaseTool,
  Context,
  HederaBuilder,
  handleTransaction,
  transactionToolOutputParser,
} from '@hashgraph/hedera-agent-kit';

// Fixed at build time — the agent can only ever call this contract.
const ESCROW_CONTRACT_ID = '0.0.12345';
const ESCROW_ABI = [
  'function release(uint256 dealId)',
  'function deposit(uint256 dealId) payable',
];
const escrowInterface = new ethers.Interface(ESCROW_ABI);

export const DEPOSIT_ESCROW_TOOL = 'deposit_escrow_tool';

const depositEscrowParameters = z.object({
  dealId: z.number().int().describe('The id of the escrow deal to deposit into.'),
  amount: z.number().positive().describe('The amount of HBAR to deposit.'),
});

export class DepositEscrowTool extends BaseTool {
  method = DEPOSIT_ESCROW_TOOL;
  name = 'Deposit Escrow';
  description = `
  Deposits HBAR into an escrow deal.

  Parameters:
  - dealId (number, required): The id of the escrow deal
  - amount (number, required): The amount of HBAR to deposit
  `;
  parameters = depositEscrowParameters;
  outputParser = transactionToolOutputParser;

  async normalizeParams(
    params: z.infer<typeof depositEscrowParameters>,
    _context: Context,
    _client: Client,
  ) {
    const parsed = depositEscrowParameters.parse(params);
    const encoded = escrowInterface.encodeFunctionData('deposit', [parsed.dealId]);
    return {
      contractId: ESCROW_CONTRACT_ID,
      functionParameters: ethers.getBytes(encoded),
      gas: 100_000,
      // payableAmount is in TINYBARS — convert from HBAR explicitly
      payableAmount: Hbar.from(parsed.amount, HbarUnit.Hbar).toTinybars().toNumber(),
      schedulingParams: { isScheduled: false },
    };
  }

  async coreAction(normalisedParams: any, _context: Context, _client: Client) {
    return HederaBuilder.executeTransaction(normalisedParams);
  }

  async secondaryAction(tx: any, client: Client, context: Context) {
    // Submits in AUTONOMOUS mode, returns unsigned bytes in RETURN_BYTES mode
    return handleTransaction(tx, client, context);
  }
}

const tool = (_context: Context) => new DepositEscrowTool();

export default tool;
```

A non-payable call (e.g. `release(uint256 dealId)`) is the same tool minus the `amount` parameter and `payableAmount` field. Register the tools in a plugin as shown in the Step-by-Step Guide above.

### Tool Output Parsing

The Hedera Agent Kit tools return a structured JSON output that needs to be parsed to be useful for the agent and the user.

**LangChain v0.3 (Classic)**
In the classic approach, the agent handles the tool output automatically, but you may need to parse it if you are handling tool calls manually.

**LangChain v1 (New)**
In LangChain v1, we use the `ResponseParserService` to handle tool outputs. This service normalizes the output from both transaction and query tools into a consistent format:

```typescript
{
  raw: any;          // The raw data returned by the tool (e.g., transaction receipt, query result)
  humanMessage: string; // A human-readable message describing the result
}
```

This allows you to easily display a user-friendly message while still having access to the raw data for further processing.

**Built-in parsers.** A tool declares which parser to use via its optional `outputParser`
field. The kit ships two ready-made parsers, both importable from
`@hashgraph/hedera-agent-kit`:

- `transactionToolOutputParser` — for **transaction** tools. Handles both `AUTONOMOUS`
  output (a `{ raw, humanMessage }` receipt) and `RETURN_BYTES` output (an object with a
  `bytes` field), and reports a `PARSE_ERROR` shape for malformed output.
- `untypedQueryOutputParser` — a generic pass-through for **query** tools that already
  return `{ raw, humanMessage }`.

If you omit `outputParser` (`undefined`), the default handling applies — fine for simple
non-transaction tools.

**Writing a custom parser.** When your tool returns a shape the built-ins don't cover
(e.g. a third-party API response), provide your own. It receives the tool's stringified
output and must return `{ raw, humanMessage }`:

```typescript
import { Context, BaseQueryTool } from '@hashgraph/hedera-agent-kit';

export class GetHbarPriceTool extends BaseQueryTool {
  // ...method, name, description, parameters...

  // A custom parser: turn the tool's raw JSON output into { raw, humanMessage }.
  outputParser = (rawOutput: string) => {
    try {
      const data = JSON.parse(rawOutput);
      return {
        raw: data, // structured data for programmatic use
        humanMessage: `HBAR price: $${data.priceUsd}`, // user-facing text for the agent
      };
    } catch (error) {
      return {
        raw: { status: 'PARSE_ERROR', originalOutput: rawOutput },
        humanMessage: 'Error: could not parse the price response.',
      };
    }
  };
}
```

See [packages/core/src/shared/utils/default-tool-output-parsing.ts](../packages/core/src/shared/utils/default-tool-output-parsing.ts)
for the reference implementations.

### Typed tool results

The `{ raw, humanMessage }` envelope above is intentionally untyped (`raw: any`). When you want
to branch on success vs. failure with compile-time safety, pass it to `classifyToolResult`,
which maps it to a discriminated union. Everything below is importable from
`@hashgraph/hedera-agent-kit`:

```typescript
import {
  transactionToolOutputParser,
  classifyToolResult,
  TOOL_STATUS, // { SUCCESS, ERROR, PARSE_ERROR } — the known raw.status values
} from '@hashgraph/hedera-agent-kit';

const envelope = transactionToolOutputParser(rawToolOutput);
const result = classifyToolResult<{ transactionId: string; topicId?: string }>(envelope);

switch (result.kind) {
  case 'success':
    // result.data is typed as T; result.transactionId is lifted out when present
    console.log('ok', result.transactionId, result.data.topicId);
    break;
  case 'failure':
    // result.errorCode is the SDK status (e.g. 'INSUFFICIENT_PAYER_BALANCE') or 'ERROR'
    throw new Error(`tool failed (${result.errorCode}): ${result.error}`);
  case 'parse_error':
    throw new Error(`tool output unparseable: ${result.humanMessage}`);
  case 'unknown':
    throw new Error(result.humanMessage);
}
```

`ToolResultStatus<T>` (the return type) and `ToolRawStatus` (the `raw.status` string union) are
also exported for annotating your own code. `classifyToolResult` is additive and opt-in — the
parsers still return `{ raw, humanMessage }` unchanged.

**RETURN_BYTES results are typed too.** In `RETURN_BYTES` mode a transaction tool's `raw` is a
`ReturnBytesResult` (also exported from `@hashgraph/hedera-agent-kit`): `{ bytes, status,
transactionId, payerAccountId, type, expiresAt, memo }`. Its `status` is always
`TOOL_STATUS.SUCCESS`, so it classifies as `kind: 'success'`. See
[MCP.md](MCP.md#what-a-transaction-tool-returns) for the full field table and the wallet
handoff.

### Using Your Custom Plugin

#### LangChain v0.3 (Classic)

```typescript
import { AgentMode } from "@hashgraph/hedera-agent-kit";
import { HederaLangchainToolkit } from "@hashgraph/hedera-agent-kit-langchain";
import {
  myCustomPlugin,
  myCustomPluginToolNames,
} from "./plugins/my-custom-plugin";

const toolkit = new HederaLangchainToolkit({
  client,
  configuration: {
    tools: [myCustomPluginToolNames.MY_TOOL],
    plugins: [myCustomPlugin],
    context: {
      mode: AgentMode.AUTONOMOUS,
    },
  },
});
```

#### LangChain v1 (New)

```typescript
import { AgentMode } from "@hashgraph/hedera-agent-kit";
import { HederaLangchainToolkit, ResponseParserService } from "@hashgraph/hedera-agent-kit-langchain";
import {
  myCustomPlugin,
  myCustomPluginToolNames,
} from "./plugins/my-custom-plugin";

// Initialize toolkit
const toolkit = new HederaLangchainToolkit({
  client,
  configuration: {
    tools: [myCustomPluginToolNames.MY_TOOL],
    plugins: [myCustomPlugin],
    context: {
      mode: AgentMode.AUTONOMOUS,
    },
  },
});

// Initialize response parser
const responseParsingService = new ResponseParserService(toolkit.getTools());

// ... inside your agent loop ...
const response = await agent.invoke({ messages: [/* ... */] });

// Parse tool outputs
const parsedToolData = responseParsingService.parseNewToolMessages(response);
const toolCall = parsedToolData[0]; // assuming only one tool was called

if (toolCall) {
  console.log('Human Message:', toolCall.parsedData.humanMessage);
  console.log('Raw Data:', toolCall.parsedData.raw);
}
```

### Testing Your Plugin (no LLM required)

You do not need an LLM, operator credentials, or a funded account to smoke-test a plugin. Tools are plain objects — instantiate the plugin and call `tool.execute()` directly:

```typescript
import assert from 'node:assert';
import { Client } from '@hiero-ledger/sdk';
import { AgentMode, Context } from '@hashgraph/hedera-agent-kit';
import myPlugin from './my-plugin';

const client = Client.forTestnet(); // no operator needed — nothing is signed or submitted
const context: Context = { mode: AgentMode.RETURN_BYTES, accountId: '0.0.1001' };

const tools = myPlugin.tools(context);
const myTool = tools.find(t => t.method === 'my_tool')!;

// Non-transaction tools return their result directly.
// Transaction tools in RETURN_BYTES mode return frozen transaction bytes
// without signing or submitting — a safe dry run.
const result = await myTool.execute(client, context, { requiredParam: 'value' });
assert.ok(result);
```

See [examples/plugin/smoke-test.ts](../examples/plugin/smoke-test.ts) for a complete runnable example that also verifies the hook lifecycle.

**Optional audit logging:** `BaseTool`-based tools can log their executions to an HCS topic via `HcsAuditTrailHook` — add it to `context.hooks`, no tool changes required. See [HOOKS_AND_POLICIES.md](HOOKS_AND_POLICIES.md).

### Troubleshooting: duplicate transitive dependencies (protobufjs & the Hedera SDK chain)

**Symptom.** Intermittent runtime **protobuf errors** — type/registry mismatches or `instanceof`-style failures during transaction serialization — when your plugin depends on the Hedera SDK chain **alongside another SDK** (for example an asset-tokenization / ATS SDK) that drags in a different `protobufjs` major.

**Cause.** The Hedera SDK chain currently spans two `protobufjs` majors: `@hiero-ledger/sdk` resolves `protobufjs@8.x`, while the `@hiero-ledger/proto` / `@hashgraph/proto` packages resolve `protobufjs@7.x`. npm and yarn can legitimately keep **both** copies in the tree, but protobuf keeps a global type registry that does not tolerate two majors loaded at once — hence the runtime errors. This cannot be fixed from inside a published plugin: `overrides`/`resolutions` declared in a library's `package.json` are ignored for downstream installs — only the **consumer/app root** can force a single copy.

**Fix.** Pin a single `protobufjs` from your app's root `package.json`:

```jsonc
// npm — package.json
"overrides": { "protobufjs": "8.0.1" }
```

```jsonc
// yarn / pnpm — package.json
"resolutions": { "protobufjs": "8.0.1" }
```

`@hiero-ledger/sdk` resolves `protobufjs@8.0.0`, which is why that's the major to standardize on, but pin to `8.0.1` (or later) instead of `8.0.0` itself — `8.0.0` and `7.5.4` are both affected by [CVE-2026-41242](https://github.com/protobufjs/protobuf.js/security/advisories/GHSA-xq3m-2v4x-88gg) (critical, arbitrary code execution via crafted protobuf definitions), fixed in `8.0.1`/`7.5.5`. Then re-test. Confirm only one copy remains:

```bash
npm ls protobufjs      # or: pnpm why protobufjs / yarn why protobufjs
```

The same single-copy rule applies to any other "singleton" transitive dependency whose object identity must be shared across the whole tree.

### Examples and References

- See the annotated example plugin in [examples/plugin/](../examples/plugin/) and its no-LLM smoke test in [examples/plugin/smoke-test.ts](../examples/plugin/smoke-test.ts)
- See existing core plugins in `packages/core/src/plugins/core-*-plugin/`
- Follow the patterns established in tools like [transfer-hbar.ts](../packages/core/src/plugins/core-account-plugin/tools/account/transfer-hbar.ts)
- See [examples/langchain/tool-calling-agent.ts](../examples/langchain/tool-calling-agent.ts) for usage examples
- For migrating existing v3 tools to `BaseTool`, see the [Migration Guide](MIGRATION-v4.md#migrating-custom-tools-to-basetool-recommended-non-breaking)
- To expose your plugin's tools over the Model Context Protocol (including non-custodial `RETURN_BYTES` servers), see [MCP.md](MCP.md)
## Publish and Register Your Plugin

> All commits for your plugin must be [DCO signed](https://wiki.linuxfoundation.org/dco). To avoid having pull requests blocked in the future, always include a sign-off.



To create a plugin to be used with the Hedera Agent Kit, you will need to create a plugin in your own repository, publish a npm package, and provide a description of the functionality included in that plugin, as well as the required and optional parameters.

Once you have a repository, published npm package, and a README with a description of the functionality included in that plugin in your plugin's repo, as well as the required and optional parameters, you can add it to the Hedera Agent Kit by forking and opening a Pull Request to:

1. Include the plugin as a bullet point under the **Available Third Party Plugin** section _on this page_. Include the name, a brief description, and a link to the repository with the README, as well the URL linked to the published npm package.

2. Include the same information **in the README.md of this repository** under the **Third Party Plugins** section.

3. All commits for your plugin **must be [DCO signed](https://wiki.linuxfoundation.org/dco)**, have the names of the tools & core actions exposed by the plugin, and **point to the exact version of the npm packages**. To avoid having pull requests blocked in the future, always include a sign-off:

```Bonzo Plugin is a unified SDK to the Bonzo protocol, exposing the core actions (deposit, withdraw, repay, borrow) for decentralised lending and borrowing on Hedera:
NPM: https://www.npmjs.com/package/@bonzofinancelabs/hak-bonzo-plugin
Github repository: https://github.com/Bonzo-Labs/bonzoPlugin
Version: @bonzofinancelabs/hak-bonzo-plugin@1.0.1
Status: Not validated by HAK team, v3-compatible release 
```

Feel free to also [reach out to the Hedera Agent Kit maintainers on Discord](https://hedera.com/discord) or another channel so we can test out your plugin, include it in our docs, and let our community know thorough marketing and community channels.

Please also reach out in the Hedera Discord in the Support > developer-help-desk channel create an Issue in this repository for help building, publishing, and promoting your plugin

## Plugin README Template

```markdown
## Plugin Name

This plugin was built by <?> for the <project, platform, etc>. It was built to enable <who?> to <do what?>

<Include a description of your project and how it can be used with the Hedera Agent Kit.>

### Installation

'''bash
npm install <plugin-name>
'''


### Usage

'''javascript
import { myPlugin } from "<plugin-name>";
'''

'''typescript
import { AgentMode } from '@hashgraph/hedera-agent-kit';
import { coreTokenPlugin, coreAccountPlugin, coreConsensusPlugin } from '@hashgraph/hedera-agent-kit/plugins';
import { HederaLangchainToolkit } from '@hashgraph/hedera-agent-kit-langchain';

const hederaAgentToolkit = new HederaLangchainToolkit({
    client,
    configuration: {
        context: {
            mode: AgentMode.AUTONOMOUS,
        },
        plugins: [
            coreTokenPlugin,
            coreAccountPlugin,
            coreConsensusPlugin,
            myPlugin,
        ],
    },
});
'''

### Functionality

Describe the different tools or individual pieces of functionality included in this plugin, and how to use them.

**Plugin Name**
_High level description of the plugin_

| Tool Name               | Description  | Usage                                                           |
| ----------------------- | ------------ | --------------------------------------------------------------- |
| `YOUR_PLUGIN_TOOL_NAME` | What it does | How to use. Include a list of parameters and their descriptions |

```
