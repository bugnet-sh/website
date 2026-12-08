---
title: Paying
---

# Paying

Bugnet uses [x402](https://www.x402.org), an open standard for paying over HTTP. There is no
account to create and no API key to keep. You pay per run in USDC on Solana mainnet, and Bugnet
pays the SOL fees.

```mermaid
sequenceDiagram
    participant You
    participant Agent
    participant Bugnet
    participant Pay as pay.bugnet.sh
    Agent->>You: approval prompt
    You->>Agent: approve
    Agent->>Bugnet: bugnet_start
    alt Pay prompt in Claude Code
        Bugnet-->>You: pay link in a prompt
        You->>Pay: pay in your wallet
        Bugnet->>Pay: sees the payment
    else By link
        Bugnet-->>Agent: order, pay link, claim
        You->>Pay: pay in your wallet
        You->>Agent: I paid
        Agent->>Bugnet: bugnet_redeem
    else From the pay.sh wallet
        Bugnet-->>Agent: order, pay link, claim
        You->>Agent: Touch ID
        Agent->>Pay: the bridge pays
        Agent->>Bugnet: the bridge finishes
    else From a wallet file
        Bugnet-->>Agent: order, pay link, claim
        Agent->>Pay: the bridge pays
        Agent->>Bugnet: the bridge finishes
    end
    Bugnet-->>Agent: sandbox started
```

## Steps {#steps}

1. Your agent tells you the size and the price, from the free `bugnet_assess` or `bugnet_quote`.
   For longer work, the price covers its estimate in [one payment](#one-payment-for-longer-work),
   up to the longest window.
2. It calls `bugnet_start` with that price as `confirmPriceUsd`, and you approve the call.
3. Bugnet answers with a payment step: an order, its pay link on `pay.bugnet.sh`, and a claim that
   lets your agent use the order once it is paid. In Claude Code, the pay link shows as
   [Claude Code's own prompt](#the-pay-prompt-in-claude-code) instead, unless the bridge pays it
   from this computer.
4. You pay the order: in Claude Code's prompt, by link, from the pay.sh wallet, or from a wallet
   file.
5. Your agent calls the free `bugnet_redeem` with the order and its claim, and Bugnet starts the
   sandbox. After Claude Code's prompt, `bugnet_start` starts it in the same call.

`bugnet_redeem` asks for no approval, because your wallet signature was the payment approval.
More time with `bugnet_extend` is paid the same way, and `bugnet_redeem` then also takes the
sandbox's handle.

## The approval click {#the-approval-click}

`bugnet_start` and `bugnet_extend` are marked as tools a person must approve. Claude Code asks you
before every call, even in modes that skip other prompts, and refuses the call when there is no
person to ask. With [autopay](#autopay), the bridge drops this mark.

The call carries `confirmPriceUsd`, the price your agent told you, so you see it in the prompt.
Bugnet refuses the call, before any order exists, if that price is not the exact price of the size
your agent picked, or of the window it buys. So approving means "yes, pay this exact amount for this
sandbox".

> [!TIP]
> Other clients ask according to their own tool approval settings, so keep approval on for the
> tools marked "Always" on [Tools](/docs/tools/).

## The pay prompt in Claude Code {#the-pay-prompt-in-claude-code}

In Claude Code, `bugnet_start`, `bugnet_extend` and `bugnet_x402_budget` show the pay link as
Claude Code's own prompt. Through the bridge, the prompt shows when
[the bridge does not pay](#when-the-bridge-does-not-pay).

1. Approve the paid call.
2. Open the link in the prompt.
3. Pay on the page, as in [Paying by link](#paying-by-link).

The prompt closes itself once the payment lands, and the same call goes on: it starts the sandbox,
adds the time or opens the x402 allowance.

- The call waits for the payment up to the time in [Limits](/docs/limits/#time).
- If the prompt closes before the payment lands, do not pay again. Your agent calls
  `bugnet_redeem` with the order and its claim, which finishes the order once it is paid. Without
  the bridge, it shows the prompt again.

## Paying by link {#paying-by-link}

1. Open the pay link your agent shows you, `https://pay.bugnet.sh/o/<order>`.
2. Send the amount the page shows to the address it shows, from any Solana wallet holding USDC.
   On a computer, scan the address's QR code with a wallet on your phone. You can also pay on the
   page with a browser wallet such as Phantom or Solflare.
3. Tell your agent you paid.

Your agent then calls `bugnet_redeem`. This works in every client, claude.ai included.

## Paying from the pay.sh wallet {#paying-from-the-pay-wallet}

1. Approve the `bugnet_start` prompt.
2. Approve the payment with Touch ID when `pay` asks.

With the `bugnet-wallet` plugin, the [bridge](/docs/install/#bridge) or Claude Desktop, the bridge
pays the order with [`pay`](https://pay.sh) on your computer, then finishes the order. It pays only
links on `pay.bugnet.sh`, only on Solana mainnet, and never more than the price you approved.

When `pay` does not pay, you pay the same order at
[its pay link](#when-the-bridge-does-not-pay).

## Paying from a wallet file {#paying-from-a-wallet-file}

1. Approve the `bugnet_start` prompt.

With `pay_signer = "key"` in `~/.config/bugnet/mcp.toml`, the [bridge](/docs/install/#bridge) pays
the order from your wallet file with no extra confirmation, then finishes the order. Before it
signs, it checks that the request is the `pay.bugnet.sh` link for this order, in USDC on Solana
mainnet, paid to one of Bugnet's wallets, and within the price you approved, the per-payment cap
and what is left of the daily cap. It builds the transfer itself. A payment that fails a check is
not signed, and you get the pay link or the payment step back.
[Before you pay](/docs/before-you-pay/#paying-from-a-wallet-file) sets it up.

## Autopay {#autopay}

With a [wallet file](#paying-from-a-wallet-file), the bridge can pay with no approval click, within
a budget per sandbox. Add these lines to `~/.config/bugnet/mcp.toml`, beside `pay_signer = "key"`:

```toml
autopay = true  # pay starts, extensions and x402 allowances with no approval click
task_usd = 5    # most one sandbox may spend in all: default 5, at most 100
task_hours = 4  # most paid time one sandbox may have: default 4, at most 24
```

- It pays the start, the extensions and the x402 allowances of each sandbox this bridge started.
  An order or a sandbox from anywhere else goes to its pay link.
- Four minutes before each deadline, it adds one extension, at the price `bugnet_status` shows,
  while a tool call named the sandbox in the last 20 minutes. The bridge cannot see a running
  command, so a long job counts only while your agent follows it with `bugnet_job`. It runs on
  your computer, so a laptop asleep with its lid closed misses it, and the sandbox ends at its
  deadline.
- It stops extending a sandbox when your agent calls `bugnet_stop`, a cap is reached, the sandbox
  reaches its longest time or ends, or a payment may have moved money but is not confirmed. The
  next result that names the sandbox says why.
- After the bridge restarts, it no longer extends or pays for sandboxes it started before. Their
  extensions go to the pay link.
- At a cap it pays nothing, names the cap and gives the order's pay link for your agent to show
  you, which you may still pay by hand.
- `task_usd` counts payments you made by hand at the link too, and `daily_usd` still caps each day.

The bridge drops the approval mark from the three paid tools, so Claude Code asks for them as for
any tool until you allow them in `~/.claude/settings.json`. The middle part is your server's name:
`bugnet` for the `claude mcp add` line, `plugin_bugnet-wallet_sandbox` for the wallet plugin.

```json
{
    "permissions": {
        "allow": [
            "mcp__bugnet__bugnet_start",
            "mcp__bugnet__bugnet_extend",
            "mcp__bugnet__bugnet_x402_budget"
        ]
    }
}
```

> [!WARNING]
> **Autopay spends with no one watching**
> An agent misled by a prompt injection, for example in a file or web page it reads, could start
> sandboxes and spend up to `task_usd` on each one and up to `daily_usd` a day. Keep both low, and
> keep a small balance in the wallet.

Every rule is in the
[bridge README](https://github.com/bugnet-sh/bugnet/blob/main/packages/bridge/README.md#autopay).

## When the bridge does not pay {#when-the-bridge-does-not-pay}

The bridge leaves an order unpaid when you cancel Touch ID or leave it unanswered, when the wallet
holds too little USDC, when a cap or one of its checks stops the payment, or when Payments refuses
it. Without `pay` or a wallet file, it pays nothing. You then pay the same order at its pay link,
until it expires:

- When the wallet tried, a line says why it did not pay.
- Claude Code shows the link as [its own prompt](#the-pay-prompt-in-claude-code), except at an
  autopay cap. Other clients, and an autopay cap, get the link for your agent to show you, and
  `bugnet_redeem` goes on once you pay.
- Calling the same tool again with the same terms gives the same order and link, never a second
  order or a second Touch ID.

With `pay_open_browser`, set in `~/.config/bugnet/mcp.toml`, the bridge also opens the pay page in
your browser, once per order: at once in a client that gets the link, and in Claude Code only when
the prompt is still unanswered after 15 seconds.

| `pay_open_browser`    | Opens the pay page                           |
| --------------------- | -------------------------------------------- |
| `"auto"`, the default | Only at a Mac desktop, not over SSH or in CI |
| `true`                | Wherever `open` or `xdg-open` exists         |
| `false`               | Never                                        |

## The claim {#the-claim}

The claim is the order's secret. Bugnet returns it once, with the payment step, and never again.
Whoever holds the order and its claim can redeem the paid order, so your agent keeps the claim to
itself until it calls `bugnet_redeem`.

## Never charged twice {#never-charged-twice}

- Bugnet never asks again for an order that is already paid.
- If you pay at the link and the bridge pays too, the second payment is never sent to Solana.
- While a payment is still confirming, Bugnet says so instead of asking for another.
- A retry of the same call with the same order and claim returns the same result.

## Prices {#prices}

A sandbox comes in fixed sizes: CPU, memory, disk and minutes. Each size's price in USDC is quoted
live, for the server Bugnet would start it on, so it can differ between servers and through the
day.

- `bugnet_assess` and `bugnet_quote` show the prices for free, before anything is paid. A quote is
  valid for 10 minutes, and its price holds for the quote and for the order you pay.
- `bugnet_status` shows what more time costs.
- You pay exactly the price you approved: Bugnet charges that amount or refuses.
- Paid time starts when the sandbox is ready, not when you pay.
- Stopping early does not refund the unused time.

A small sandbox for ten minutes costs from under a cent to a few cents, depending on the server.
Each server's current prices are on [Cloud](/cloud/).

## One payment for longer work {#one-payment-for-longer-work}

Your agent passes its estimate of the task in minutes to `bugnet_assess` or `bugnet_quote`. The
quote then prices a window, the estimate in one payment up to the longest window, next to each size
whose server sells one:

```text
60 min in one payment: $0.019855
```

That is `small-10m` on 2026-12-01: one payment and one approval for 60 minutes, where paying 10
minutes at a time takes six.

- A window is the estimate rounded up to whole 10-minute blocks. [Limits](/docs/limits/#time) has
  the longest window a server can take now.
- `bugnet_start` with `minutes` buys the window, and `confirmPriceUsd` is the window's price.
- For work past the longest window, the quote names the extensions it needs after the window.
- Your agent buys its best estimate, not a padded one, and extends with `bugnet_extend` only if the
  work runs over.

## Order times {#order-times}

| Order                                           | What happens                       |
| ----------------------------------------------- | ---------------------------------- |
| Unpaid after 15 minutes                         | It expires, and nothing is charged |
| Funds an x402 allowance, unpaid after 5 minutes | It expires, and nothing is charged |
| Paid, but no sandbox started in 30 minutes      | It is refunded                     |
| Paid after it expired                           | It is refunded                     |

## Refunds {#refunds}

Refunds are automatic. They go back in USDC to the token account that paid, never more than you
paid, so keep that account open until any refund arrives. Unused time worth under $0.001 is not
refunded.

| What happened                                                 | Refund                         |
| ------------------------------------------------------------- | ------------------------------ |
| The sandbox failed before it was ready                        | Full                           |
| You paid for more time, but Bugnet refused it                 | Full                           |
| A paid order was never used to start a sandbox                | Full, 30 minutes after payment |
| You paid after the order expired                              | Full                           |
| You ran `bugnet_stop`, or the deadline passed                 | None                           |
| Bugnet's own server ran short of memory and ended the sandbox | Full                           |
| Bugnet's own server failed                                    | Unused time                    |

The full table is in the [Terms](/terms/#refunds).

## Where you pay {#where-you-pay}

> [!MONEY]
> `pay.bugnet.sh` is the only place you ever pay. Any other page that asks for a Bugnet payment is
> not Bugnet's.

Bugnet's hosts:

| Host                 | What it is           |
| -------------------- | -------------------- |
| `bugnet.sh`          | The website and docs |
| `mcp.bugnet.sh`      | The MCP server       |
| `pay.bugnet.sh`      | Checkout             |
| `sessions.bugnet.sh` | Session pages        |
