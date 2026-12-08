import { formatDuration } from "../stats/format";
import { formatBytes } from "../stats/labels";
import type { PackageRow } from "../stats/types";

type Priced = Pick<PackageRow, "minutes" | "priceMicros">;
const perMinute = (p: Priced) => p.priceMicros / Math.max(1, p.minutes);
export const byRate = (a: Priced, b: Priced) => perMinute(a) - perMinute(b);

/**
 * The landing's pricing cells, `max` in all: up to `maxCpu` CPU packages, then the GPU packages on
 * sale, each kind from the lowest rate up, with at least two places kept for GPUs. A package the
 * feed prices at 0 has no machine that can take it now, so it is left out.
 */
export function pricingCells(rows: readonly PackageRow[], max = 8, maxCpu = 6): PackageRow[] {
    const priced = rows.filter((p) => p.priceMicros > 0);
    const cpu = priced
        .filter((p) => !p.gpu)
        .sort(byRate)
        .slice(0, Math.min(maxCpu, max - 2));
    const gpu = priced.filter((p) => p.gpu).sort(byRate);
    return [...cpu, ...gpu.slice(0, max - cpu.length)];
}

const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
const gpuCount = (count: number) => `${count} ${count === 1 ? "GPU" : "GPUs"}`;

/** What a package's price buys: "/ 10 min" (founder, 2026-11-08: "Pricing becomes / 10 minute") */
export function lengthText(p: Pick<PackageRow, "minutes">): string {
    return `/ ${formatDuration(p.minutes * 60)}`;
}

/**
 * What a package holds, as its pricing cell lists it: a GPU's model and VRAM first, when it has
 * one. Its length is in its price's line. A GPU the feed names no model for shows its count, as
 * "1 GPU".
 */
export function packageFacts(p: PackageRow): { label: string; value: string }[] {
    const gpu = p.gpu;
    const times = gpu && gpu.count > 1 ? `${gpu.count} × ` : "";
    return [
        ...(gpu
            ? [
                  { label: "GPU", value: gpu.model ? `${times}${gpu.model}` : gpuCount(gpu.count) },
                  { label: "VRAM", value: `${times}${gpu.memoryGiB} GiB` },
              ]
            : []),
        { label: "vCPU", value: String(p.vcpu) },
        { label: "Memory", value: formatBytes(p.memoryMiB * MiB) },
        { label: "Disk", value: formatBytes(p.diskGiB * GiB) },
    ];
}
