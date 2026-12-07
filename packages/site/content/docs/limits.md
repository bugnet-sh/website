---
title: Limits
---

# Limits

Your agent quotes the exact price before you approve.

## The sandbox {#the-sandbox}

- Sandboxes run Linux. Windows and macOS programs can be inspected there but not run.
- A sandbox comes in fixed sizes of CPU, memory, disk and minutes.
- GPU sandboxes are offered only when available. A GPU has to be asked for when the agent gets the
  quote, and a running sandbox cannot add one later.
- Everything is deleted at the deadline. Unused time is not refunded when you stop early.

## CPU sandboxes {#cpu-sandboxes}

CPU sandboxes run on Bugnet's own server in Paris.

- The CPU has AVX but no AVX2. Software built only for x86-64-v3 stops with an illegal instruction.
- The xlarge packages have 4 vCPU and 12 GiB of memory.
- A sandbox idle for a minute is paused. The next call, preview request or packet wakes it in
  milliseconds.
- A paused sandbox runs briefly every 30 seconds, so a timer in a background process may fire up
  to 30 seconds late.
- If the server runs short of memory, it may end a sandbox, with a full refund.
- If the server fails, the unused time is refunded.
- In a week with a server fix waiting, sandboxes still running at Tuesday 04:00 UTC end, and their
  unused time is refunded. In the day before, a sandbox or extension that would run past that time
  cannot be bought.
- An urgent security fix can end every sandbox at once, with its unused time refunded.
- Unused time worth under $0.001 is not refunded.

### Network {#network}

- Each sandbox's network is capped at 100 Mbit/s and 20,000 packets a second, each way.
- A sandbox that scans, floods, mines crypto or forges its source address is ended with no refund,
  and its wallet gets a strike. A second strike within 24 hours blocks the wallet for a week.
- Sending at either cap for 5 minutes ends a sandbox the same way when it connected to fewer than 4
  addresses in that time. A load test, a long upload or a busy preview can do this.

## Time {#time}

| What                                         | Limit                                                        |
| -------------------------------------------- | ------------------------------------------------------------ |
| Claude Code's pay prompt                     | Waits up to 5 minutes for the payment, 10 through the bridge |
| Touch ID for a payment, through the bridge   | Waits up to 5 minutes                                        |
| `bugnet_redeem`, through the bridge          | Waits up to 10 minutes for a payment at the link             |
| `bugnet_extend` with autopay on              | Waits for autopay's own extension, up to about 12 minutes    |
| Every other tool call                        | Answers within 45 seconds                                    |
| A quote                                      | Valid for 10 minutes                                         |
| One payment, CPU sandbox                     | Up to 24 hours                                               |
| A CPU sandbox, extensions included           | 24 hours at most                                             |
| One payment, GPU sandbox                     | 10 minutes                                                   |
| An extension                                 | 10 minutes                                                   |
| An unpaid order                              | Expires after 15 minutes                                     |
| An unpaid order that funds an x402 allowance | Expires after 5 minutes                                      |
| A paid order with no sandbox                 | Refunded after 30 minutes                                    |
| A transfer link                              | Valid for 10 minutes, used once                              |
| The session page                             | Deleted 48 hours after the sandbox ends                      |

A command that runs longer than 45 seconds keeps running, and your agent follows it with
`bugnet_job`.

## Output and files {#output-and-files}

- Each call returns the last 8 KiB of a command's output and of its errors. Read whole files with
  `bugnet_read_file`.
- `bugnet_read_file` and `bugnet_write_file` move up to 256 KiB per call. For bigger files,
  `bugnet_transfer` gives a one-use `curl` link.

## Calls {#calls}

`bugnet_assess` and `bugnet_quote` together allow 12 calls a minute per IP address, in bursts of up
to 10.

## Current values {#current-values}

The live caps per wallet, per sandbox and per IP address are on the
[stats page](/stats/#limits).

## What Bugnet will not run {#what-bugnet-will-not-run}

- crypto miners;
- floods and DDoS tools;
- mass scanning, and scans of local networks;
- credential stuffing;
- mass messaging.

Bugnet tells agents never to offer a sandbox for these, not even to inspect them as a test. A
sandbox used for them is ended. The full rules are in [Acceptable use](/terms/#acceptable-use).
