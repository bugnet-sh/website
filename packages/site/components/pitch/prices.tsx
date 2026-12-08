"use client";

import { cx } from "../../lib/cx";
import { pricingCells } from "../../lib/landing/price";
import { formatUsdc } from "../../lib/stats/format";
import type { PackageRow } from "../../lib/stats/types";
import { useStats } from "../stats/stats-provider";
import { isUnavailable } from "../stats/unavailable";
import { Skeleton } from "../ui/skeleton";

/** A GPU by its model without the maker's name, which every one shares */
const machine = (p: PackageRow) =>
    p.gpu ? (p.gpu.model?.replace(/^NVIDIA\s+/, "") ?? "GPU") : "CPU";

const columns = [
    { head: "Machine", width: "w-[27%]", bar: "w-[8ch]", cell: machine },
    { head: "vCPU", width: "w-[11%]", bar: "w-[1ch]", cell: (p: PackageRow) => String(p.vcpu) },
    {
        head: "Memory",
        width: "w-[17%]",
        bar: "w-[6ch]",
        cell: (p: PackageRow) => `${p.memoryMiB / 1024}\u00a0GiB`,
    },
    {
        head: "Time",
        width: "w-[16%]",
        bar: "w-[6ch]",
        cell: (p: PackageRow) => `${p.minutes}\u00a0min`,
    },
    {
        head: "Price in USDC",
        width: "w-[29%]",
        bar: "w-[8ch]",
        cell: (p: PackageRow) => formatUsdc(p.priceMicros),
    },
];
const row = "border-b-(length:--hairline) border-line text-[max(14px,1.45cqi)] tabular-nums";
// A gap after each cell, so a long GPU name never meets the next column
const cell = "py-[1.15cqi] pr-[1ch]";

/**
 * The packages on sale, from the live feed only (founder D13, 2026-11-13), as the landing's
 * Pricing band picks them: CPU first, then the GPUs with a free machine. Skeleton rows pulse
 * until the feed answers, and one row says so once it is off.
 */
export function Prices() {
    const stats = useStats();
    const off = isUnavailable(stats);
    const packages = stats.data ? pricingCells(stats.data.packages) : [];
    return (
        <table className="w-full table-fixed border-collapse text-left">
            {/* Set widths, so the columns are the same while the prices load and once they arrive */}
            <colgroup>
                {columns.map((c) => (
                    <col key={c.head} className={c.width} />
                ))}
            </colgroup>
            <thead>
                <tr className="border-b-(length:--hairline) border-line text-[max(12px,1.15cqi)] text-text-muted">
                    {columns.map((c) => (
                        <th key={c.head} scope="col" className="pr-[1ch] pb-[1.2cqi] font-normal">
                            {c.head}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody aria-busy={!stats.data || undefined}>
                {packages.map((p) => (
                    <tr key={p.id} className={row}>
                        {columns.map((c, j) => (
                            <td
                                key={c.head}
                                className={cx(cell, j === columns.length - 1 && "text-accent")}
                            >
                                {c.cell(p)}
                            </td>
                        ))}
                    </tr>
                ))}
                {stats.data && packages.length === 0 && (
                    <tr className={row}>
                        <td colSpan={columns.length} className={`${cell} text-text-muted`}>
                            Nothing is on sale right now.
                        </td>
                    </tr>
                )}
                {!stats.data && off && (
                    <tr className={row}>
                        <td colSpan={columns.length} className={`${cell} text-text-muted`}>
                            Stats are unavailable right now.
                        </td>
                    </tr>
                )}
                {!stats.data &&
                    !off &&
                    [0, 1, 2, 3].map((i) => (
                        <tr key={i} className={row} aria-hidden="true">
                            {columns.map((c) => (
                                <td key={c.head} className={cell}>
                                    <Skeleton className={`h-[1lh] py-[0.25lh] ${c.bar}`} />
                                </td>
                            ))}
                        </tr>
                    ))}
            </tbody>
        </table>
    );
}
