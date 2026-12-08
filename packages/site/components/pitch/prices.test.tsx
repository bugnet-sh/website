import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { SummaryState } from "../../lib/stats/client";
import { parseSummary } from "../../lib/stats/parse";
import { fakeSummary } from "../../lib/stats/testing/fake-data";
import type { PackageRow, StatsSummary } from "../../lib/stats/types";
import { StatsState } from "../stats/stats-provider";
import { Prices } from "./prices";

afterEach(cleanup);

const data = parseSummary(fakeSummary(1, "normal")) as StatsSummary;

function show(summary: SummaryState) {
    return render(
        <StatsState summary={summary}>
            <Prices />
        </StatsState>,
    );
}

const body = () => screen.getAllByRole("rowgroup")[1] as HTMLElement;

const gpu = (id: string, model: string, priceMicros: number): PackageRow => ({
    id,
    vcpu: 4,
    memoryMiB: 12_288,
    diskGiB: 40,
    gpu: { count: 1, memoryGiB: 24, model },
    minutes: 10,
    priceMicros,
});

const cells = (tr: Element) => [...tr.querySelectorAll("td")].map((td) => td.textContent);

it("lists the packages on sale, CPU first, each GPU named by its model", () => {
    const packages = [
        gpu("gpu-3090", "NVIDIA RTX 3090", 66_734),
        gpu("gpu-h100", "NVIDIA H100 80GB", 0),
        ...data.packages.filter((p) => !p.gpu),
    ];
    show({ data: { ...data, packages }, updatedAt: new Date(), failedAt: null });
    const rows = [...body().querySelectorAll("tr")];
    expect(rows.map((tr) => cells(tr)[0])).toEqual(["CPU", "CPU", "CPU", "CPU", "RTX 3090"]);
    expect(cells(rows[0]!)).toEqual(["CPU", "2", "2\u00a0GiB", "10\u00a0min", "0.05"]);
    expect(cells(rows[4]!).at(-1)).toBe("0.066734");
    expect(body().textContent).not.toContain("H100");
});

it("pulses four skeleton rows while the feed loads, with no price", () => {
    show({ data: null, updatedAt: null, failedAt: null });
    expect(body().querySelectorAll("tr")).toHaveLength(4);
    expect(body().querySelectorAll(".animate-pulse")).toHaveLength(20);
    expect(body().textContent).not.toMatch(/\d\.\d/);
});

it("says so when nothing is on sale", () => {
    const packages = data.packages.map((p) => ({ ...p, priceMicros: 0 }));
    show({ data: { ...data, packages }, updatedAt: new Date(), failedAt: null });
    expect(body().textContent).toBe("Nothing is on sale right now.");
});

it("says once that stats are unavailable when the feed is off", () => {
    show({ data: null, updatedAt: null, failedAt: new Date() });
    expect(body().textContent).toBe("Stats are unavailable right now.");
});
