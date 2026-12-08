import type { Api } from "./api.ts";
import { reportError } from "./report.ts";
import { readSse, type EndReason, type LiveFrame } from "./sse.ts";

export type StreamState = "streaming" | "waiting" | "limit" | "done";

export interface Live {
    setWanted(order: number[]): void;
    stopAll(): void;
}

export interface LiveOpts {
    api: Api;
    maxStreams: number;
    retryMs: number;
    onFrame(seq: number, f: LiveFrame): void;
    onState(seq: number, s: StreamState): void;
    // A 404 on a stream: the link stopped working, or the sandbox passed its deadline
    onGone(): void;
    onSessionEnd(reason: "ended" | "closed"): void;
    setTimer(cb: () => void, ms: number): unknown;
    clearTimer(t: unknown): void;
}

// A 429 means the route is already limiting this viewer, so asking again soon only adds load
const RATE_LIMITED_FACTOR = 5;
// Four streams retrying a lasting failure every 2 s would pass the route's 60 a minute per IP
const MAX_RETRY_MS = 30_000;

// App callbacks go through here, so a render bug cannot drop a stream, resend text or hold a slot
function guard(cb: () => void): void {
    try {
        cb();
    } catch (err) {
        reportError(err);
    }
}

type Held = Extract<LiveFrame, { type: "out" | "skip" }>;
type Phase = "idle" | "open" | "retry" | "waiting" | "limit" | "done";

interface Track {
    seq: number;
    phase: Phase;
    reported: StreamState | null;
    // The last cursor whose text was delivered, so a resume repeats nothing
    cursor: string | null;
    conn: AbortController | null;
    timer: unknown;
    held: Held[];
    exited: boolean;
    // The wait before the next open after a refused one; a frame brings it back to retryMs
    backoff: number;
}

/**
 * Keeps at most `maxStreams` live streams open, for the wanted seqs in priority order, and
 * resumes each from its cursor after a drop (live-logs-research.md 2.4).
 *
 * Text that arrives without a cursor is held until a frame with one, an exit or an end: the
 * router sends an id only when it holds nothing back (2.6), so text without one is sent again
 * after a resume and is thrown away on a drop.
 */
export function createLive(opts: LiveOpts): Live {
    const tracks = new Map<number, Track>();
    let wanted: number[] = [];
    let stopped = false;

    function track(seq: number): Track {
        let t = tracks.get(seq);
        if (!t) {
            t = {
                seq,
                phase: "idle",
                reported: null,
                cursor: null,
                conn: null,
                timer: undefined,
                held: [],
                exited: false,
                backoff: opts.retryMs,
            };
            tracks.set(seq, t);
        }
        return t;
    }

    function report(t: Track, state: StreamState): void {
        if (t.reported === state) return;
        t.reported = state;
        guard(() => opts.onState(t.seq, state));
    }

    function halt(t: Track): void {
        const conn = t.conn;
        t.conn = null;
        conn?.abort();
        if (t.timer !== undefined) opts.clearTimer(t.timer);
        t.timer = undefined;
        t.held = [];
    }

    function stopEverything(): void {
        stopped = true;
        for (const t of tracks.values()) halt(t);
    }

    function reconcile(): void {
        if (stopped) return;
        const slots = new Set<number>();
        for (const seq of wanted) {
            if (slots.size >= opts.maxStreams) break;
            const phase = tracks.get(seq)?.phase;
            if (phase !== "done" && phase !== "limit") slots.add(seq);
        }
        for (const t of tracks.values()) {
            if (slots.has(t.seq) || (t.phase !== "open" && t.phase !== "retry")) continue;
            halt(t);
            t.phase = "waiting";
            report(t, "waiting");
        }
        for (const seq of wanted) {
            const t = track(seq);
            if (slots.has(seq)) {
                if (t.phase === "idle" || t.phase === "waiting") open(t);
            } else if (t.phase === "idle") {
                t.phase = "waiting";
                report(t, "waiting");
            }
        }
    }

    function open(t: Track): void {
        const conn = new AbortController();
        t.conn = conn;
        t.phase = "open";
        t.held = [];
        report(t, "streaming");
        void read(t, conn);
    }

    async function read(t: Track, conn: AbortController): Promise<void> {
        let wait: number | null = null;
        try {
            const res = await opts.api.live(t.seq, t.cursor, conn.signal);
            if (t.conn !== conn) {
                // eslint-disable-next-line test-honesty/no-empty-catch -- the body may be closed
                if (typeof res !== "string") res.body?.cancel().catch(() => {});
                return;
            }
            if (res === "not-found") {
                stopEverything();
                guard(() => opts.onGone());
                return;
            }
            if (typeof res === "string") {
                const floor = res === "rate-limited" ? opts.retryMs * RATE_LIMITED_FACTOR : 0;
                wait = Math.max(t.backoff, floor);
                t.backoff = Math.min(t.backoff * 2, MAX_RETRY_MS);
            } else {
                await readSse(res, (f) => receive(t, conn, f), conn.signal);
            }
        } catch {
            // Anything unexpected ends this stream like a network drop does
        }
        // Being let in proves little, since the stream may drop at once; only a frame resets it
        wait ??= t.backoff;
        if (t.conn !== conn) return;
        t.conn = null;
        t.held = [];
        if (t.exited) {
            settle(t, "done");
            return;
        }
        t.phase = "retry";
        t.timer = opts.setTimer(() => {
            t.timer = undefined;
            if (!stopped && t.phase === "retry") open(t);
        }, wait);
    }

    function receive(t: Track, conn: AbortController, f: LiveFrame): void {
        if (t.conn !== conn) return;
        t.backoff = opts.retryMs;
        if ((f.type === "out" || f.type === "skip") && f.cursor === null) {
            t.held.push(f);
            return;
        }
        const held = t.held;
        t.held = [];
        for (const h of held) guard(() => opts.onFrame(t.seq, h));
        if (f.type === "end") {
            end(t, f.reason);
            return;
        }
        if (f.type === "exit") t.exited = true;
        guard(() => opts.onFrame(t.seq, f));
        if (f.type !== "exit") t.cursor = f.cursor;
    }

    function end(t: Track, reason: EndReason): void {
        if (reason === "ended" || reason === "closed") {
            stopEverything();
            guard(() => opts.onSessionEnd(reason));
            return;
        }
        halt(t);
        // An unknown reason still closed the stream on purpose, so it is not resumed
        settle(t, reason === "limit" ? "limit" : "done");
    }

    function settle(t: Track, state: "limit" | "done"): void {
        t.phase = state;
        report(t, state);
        // Its slot goes to the next wanted seq
        reconcile();
    }

    return {
        setWanted(order) {
            if (stopped) return;
            wanted = [...order];
            reconcile();
        },
        stopAll: stopEverything,
    };
}
