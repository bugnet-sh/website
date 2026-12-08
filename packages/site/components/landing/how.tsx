"use client";

import { useId } from "react";
import { formatUsdc } from "../../lib/stats/format";
import { Band, Frame } from "../shell/frame";
import { useStats } from "../stats/stats-provider";
import { isUnavailable } from "../stats/unavailable";
import { HowPlayer } from "./how-player";
import type { Kind, Line as Measured } from "./how-timeline";
import { cx } from "../../lib/cx";
import { cellInset } from "./inset";
import { LandingTitle } from "./title";

const tones = {
    text: "",
    muted: "text-text-muted",
    tool: "text-accent-3",
    money: "text-accent-2",
    ok: "text-accent",
    claude: "text-claude",
};

type Tone = keyof typeof tones;
// The mono face has no ⎿ or ❯, so a fallback face draws them in a cell one character wide
type Run = { tone: Tone; text: string; cell?: boolean; price?: boolean };
type Line = { kind: Kind; runs: Run[] };

const run =
    (tone: Tone) =>
    (text: string): Run => ({ tone, text });
const t = run("text");
const m = run("muted");
/** The live price, which the terminals draw as a bar until the feed answers */
const price = (amount: string): Run => ({ tone: "money", text: amount, price: true });
const money = run("money");
const ok = run("ok");

/** Typed after a pause, its first run (a prompt or a bullet) at once */
const entry = (...runs: Run[]): Line => ({ kind: "type", runs });
/** Typed on from the line above */
const on = (...runs: Run[]): Line => ({ kind: "more", runs });
/** Printed whole */
const out = (...runs: Run[]): Line => ({ kind: "print", runs });
const blank = out();

const prompt = (text: string) => entry(m("> "), t(text));
const call = (dot: Tone, tool: string, args: string, ...rest: Run[]) =>
    entry({ tone: dot, text: "● " }, { tone: "tool", text: tool }, m(args), ...rest);
const result = (...runs: Run[]) =>
    out(m("  "), { tone: "muted", text: "⎿", cell: true }, m("  "), ...runs);
const more = (...runs: Run[]) => out(m("     "), ...runs);

type Step = { title: string; text: string; lines: Line[] };

/**
 * Claude Code's transcript of each step, true to the tools and to paying.md, at small-10m's live
 * price (founder D13 and D14, 2026-11-13 and 2026-11-14)
 */
const howSteps = (amount: string): Step[] => [
    {
        title: "Ask",
        text: "Ask your agent to run something in a sandbox.",
        lines: [
            entry(m("$ "), { tone: "claude", text: "claude" }),
            prompt("Test this in a sandbox"),
            blank,
            call("ok", "bugnet_assess", "(repo)"),
            result(m("fits   "), t("small-10m")),
            more(m("price  "), price(amount), money(" USDC")),
            more(m("check  "), ok("free")),
        ],
    },
    {
        title: "Approve",
        text: "Your agent names the size and price. You approve the call.",
        lines: [
            call("muted", "bugnet_start", "("),
            on(m('  packageId: "'), t("small-10m"), m('",')),
            on(m('  confirmPriceUsd: "'), price(amount), m('")')),
            blank,
            out(t("Do you want to proceed?")),
            out({ tone: "tool", text: "❯", cell: true }, { tone: "tool", text: " 1. Yes" }),
            out(m("  2. No")),
        ],
    },
    {
        title: "Pay",
        text: "Pay in USDC on Solana at the link. The sandbox starts once you pay.",
        // Claude Code's URL prompt, wrapped as a pane this narrow wraps it
        lines: [
            out(t("MCP server “bugnet” wants")),
            out(t("to open a URL")),
            out(m("Pay $"), price(amount), m(" USDC to start")),
            out(m("your Bugnet sandbox")),
            out(t("pay.bugnet.sh"), m("/o/ord_7Kq2")),
            out(
                { tone: "tool", text: "❯", cell: true },
                { tone: "tool", text: " Accept" },
                m("    Decline"),
            ),
            blank,
            result(ok("Sandbox running")),
        ],
    },
    {
        title: "Run",
        text: "Commands run in a fresh cloud sandbox. Results come back.",
        lines: [
            call("ok", "bugnet_exec", "(", t("npm test"), m(")")),
            result(m("exit "), t("0")),
            more(t("Tests: "), ok("42 passed")),
            blank,
            call("ok", "bugnet_status", ""),
            result(m("deleted in "), t("9 min")),
        ],
    },
];

/** A line's length, and what shows at once when it is typed: its prompt or bullet, or its indent */
function measure({ kind, runs }: Line): Measured {
    const text = runs.map((r) => r.text).join("");
    const indent = text.length - text.trimStart().length;
    const lead = { type: runs[0]?.text.length ?? 0, more: indent, print: 0 }[kind];
    return { kind, chars: text.length, lead };
}

/** Each step's terminal as the player types it, at this price */
export const howTerminals = (amount: string) =>
    howSteps(amount).map((step) => step.lines.map(measure));

/** The package whose price the transcript shows, the smallest on sale */
const PACKAGE = "small-10m";

/** A terminal joined to the foot of its step, its lines starting where the step's text does */
function Terminal({
    lines,
    inset,
    waiting,
}: {
    lines: Line[];
    inset: string;
    /** Set until the feed answers: the price shows as a bar, still once the feed is off */
    waiting?: { still: boolean };
}) {
    return (
        // A picture of the step, which its title and sentence say in words
        <div
            aria-hidden
            data-how-term
            className="relative mt-auto h-(--how-term) border-t-(length:--hairline) border-line bg-surface"
        >
            <span
                data-how-bar
                className="absolute inset-x-0 -top-(--hairline) h-(--ring) origin-left scale-x-0 bg-accent"
            />
            <div
                className={`h-full overflow-hidden pt-(--space-5) font-mono text-(length:--how-code-size) leading-(--how-code-line) whitespace-pre ${inset}`}
            >
                {lines.map((line, j) => (
                    // The cursor is a box one character cell in size, not the █ glyph: the
                    // glyph's ink spills past its cell and was not always cleared as it moved on
                    <p
                        key={j}
                        data-how-line
                        className="h-(--how-code-line) data-off:invisible data-caret:after:inline-block data-caret:after:h-(--how-code-line) data-caret:after:w-[1ch] data-caret:after:bg-text-muted data-caret:after:align-top data-caret:after:content-['']"
                    >
                        {line.runs.map((r, k) =>
                            r.price && waiting ? (
                                // As wide as a price such as 0.003355, at the line's text height
                                <span
                                    key={k}
                                    className={cx(
                                        "inline-block h-[1em] w-[8ch] bg-line align-[-0.15em]",
                                        !waiting.still &&
                                            "animate-pulse motion-reduce:animate-none",
                                    )}
                                />
                            ) : (
                                <span
                                    key={k}
                                    className={
                                        r.cell
                                            ? `inline-block w-[1ch] text-center ${tones[r.tone]}`
                                            : tones[r.tone] || undefined
                                    }
                                >
                                    {r.text}
                                </span>
                            ),
                        )}
                    </p>
                ))}
            </div>
        </div>
    );
}

/**
 * Four steps in a hairline grid, each a number, a title and a sentence over its terminal. The
 * terminals quote small-10m's live price: until the feed answers they stand drawn with a bar in
 * its place and don't type; with the price they draw again and the player starts.
 */
export function How() {
    const id = useId();
    const stats = useStats();
    const live = stats.data?.packages.find((p) => p.id === PACKAGE);
    const amount = live ? formatUsdc(live.priceMicros) : null;
    const steps = howSteps(amount ?? "");
    const waiting = amount === null ? { still: isUnavailable(stats) } : undefined;
    return (
        <Band as="div" id="how" rail={false}>
            <Frame padded={false}>
                <section aria-labelledby={id}>
                    <div className="px-(--pad) pt-(--band) pb-(--space-6)">
                        <LandingTitle id={id}>How it works</LandingTitle>
                    </div>
                    <HowPlayer
                        // A new price is new text to type, so the list starts over with it
                        key={amount ?? "waiting"}
                        lines={howTerminals(amount ?? "")}
                        paused={amount === null}
                        className="grid grid-cols-4 gap-(--hairline) border-t-(length:--hairline) border-line bg-line narrow:grid-cols-2 phone:grid-cols-1"
                    >
                        {steps.map((step, i) => {
                            const inset = cellInset(i, 4, 2);
                            return (
                                <li
                                    key={step.title}
                                    data-how-step
                                    className="group/step flex flex-col bg-bg"
                                >
                                    <div className={`py-(--space-6) ${inset}`}>
                                        <span
                                            aria-hidden
                                            className="block font-head text-(length:--how-number-size) leading-(--how-number-line) font-extralight text-text-muted transition-colors duration-300 group-data-playing/step:text-accent"
                                        >
                                            {String(i + 1).padStart(2, "0")}
                                        </span>
                                        <h3 className="mt-(--space-5) text-(length:--cell-title-size) leading-(--cell-title-line) font-semibold">
                                            {step.title}
                                        </h3>
                                        <p className="mt-(--space-2) text-(length:--lead-size) leading-(--lead-line) text-text-muted">
                                            {step.text}
                                        </p>
                                    </div>
                                    <Terminal lines={step.lines} inset={inset} waiting={waiting} />
                                </li>
                            );
                        })}
                    </HowPlayer>
                </section>
            </Frame>
        </Band>
    );
}
