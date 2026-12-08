import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { SummaryState } from "../../lib/stats/client";
import { parseSummary } from "../../lib/stats/parse";
import { fakeSummary } from "../../lib/stats/testing/fake-data";
import type { PackageRow, StatsSummary } from "../../lib/stats/types";
import { StatsState } from "../stats/stats-provider";
import { Pricing } from "./pricing";

afterEach(cleanup);

const data = parseSummary(fakeSummary(1, "normal")) as StatsSummary;

const pack = (id: string, minutes: number, priceMicros: number): PackageRow => ({
    id,
    vcpu: 2,
    memoryMiB: 2048,
    diskGiB: 10,
    gpu: null,
    minutes,
    priceMicros,
});

function show(summary: SummaryState) {
    return render(
        <StatsState summary={summary}>
            <Pricing />
        </StatsState>,
    );
}

const showPackages = (packages: PackageRow[]) =>
    show({ data: { ...data, packages }, updatedAt: new Date(), failedAt: null });

it("prices every package for its own length, which no row repeats", () => {
    showPackages([pack("short", 10, 50_000), pack("long", 30, 180_000)]);
    const [short, long] = screen.getAllByRole("listitem") as [HTMLElement, HTMLElement];
    expect(short.querySelector("p")?.textContent).toBe("0.05USDC / 10 min");
    expect(long.querySelector("p")?.textContent).toBe("0.18USDC / 30 min");
    expect(within(short).queryByText("Time")).toBeNull();
});

it("shows no cell for a GPU with no machine free, and none coming soon", () => {
    const t4 = { ...pack("gpu-t4", 10, 0), gpu: { count: 1, memoryGiB: 16, model: "NVIDIA T4" } };
    showPackages([pack("cpu", 10, 50_000), t4]);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByText("NVIDIA T4")).toBeNull();
    expect(screen.queryByText(/coming soon/i)).toBeNull();
});

it("says so when nothing is on sale", () => {
    showPackages([pack("cpu", 10, 0)]);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getAllByText("Nothing is on sale right now.")).toHaveLength(1);
});

it("pulses a skeleton for each of the eight places while the feed loads, no price", () => {
    show({ data: null, updatedAt: null, failedAt: null });
    const cells = screen.getAllByRole("listitem");
    expect(cells).toHaveLength(8);
    expect(screen.queryByText(/USDC/)).toBeNull();
    expect(cells.every((c) => c.querySelector(".animate-pulse"))).toBe(true);
    expect(screen.queryByText(/unavailable/i)).toBeNull();
});

it("says once that stats are unavailable when the feed fails, over still skeletons", () => {
    show({ data: null, updatedAt: null, failedAt: new Date() });
    expect(screen.getAllByText("Stats are unavailable right now.")).toHaveLength(1);
    expect(screen.queryByText(/USDC/)).toBeNull();
    expect(document.querySelectorAll(".animate-pulse")).toHaveLength(0);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
});
