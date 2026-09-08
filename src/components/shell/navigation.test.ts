import { describe, expect, it } from "vitest";

import {
  analyticsNavigationApplications,
  isNavigationGroup,
  isNavigationSubmenu,
  navigationLeafItems,
  navigationSections,
} from "./navigation";

describe("Command Center SDK navigation", () => {
  it("maps every application route into the controlled SDK hierarchy", () => {
    const routeCatalog = navigationSections
      .flatMap((section) => (
        isNavigationGroup(section) ? navigationLeafItems(section.items) : [section]
      ));
    const destinations = analyticsNavigationApplications.flatMap((application) => (
      application.subApplications.flatMap((subApplication) => subApplication.destinations)
    ));

    expect(analyticsNavigationApplications.map(({ label }) => label)).toEqual([
      "Portfolio Analytics",
      "Fixed Income Analytics",
      "Single Security",
      "Index Studio",
      "Data Operations",
    ]);
    expect(analyticsNavigationApplications[1].subApplications.map(({ label }) => label)).toEqual([
      "Fixed Income Analytics",
      "Relative Value",
    ]);
    expect(destinations.map(({ id }) => id).sort()).toEqual(
      routeCatalog.map(({ href }) => href).sort(),
    );
    expect(destinations.find(({ id }) => id === "/fixed-income-analytics/cete-relative-value"))
      .toEqual(expect.objectContaining({ label: "CETES", disabled: false }));
  });
});

describe("Portfolio Analytics navigation", () => {
  it("exposes the requested analytical workflow order", () => {
    const group = navigationSections.find(
      (candidate) => candidate.label === "Portfolio Analytics",
    );

    expect(group && isNavigationGroup(group)).toBe(true);
    if (!group || !isNavigationGroup(group)) return;

    expect(navigationLeafItems(group.items).map((item) => [item.label, item.href])).toEqual([
      ["Overview", "/portfolio-analytics/overview"],
      ["Holdings", "/portfolio-analytics/holdings"],
      ["Performance", "/portfolio-analytics/performance"],
      ["Exposures", "/portfolio-analytics/exposures"],
      ["Relative", "/portfolio-analytics/relative"],
      ["Shock Studio", "/portfolio-analytics/shock-studio"],
      ["Scenario Impact", "/portfolio-analytics/scenario-impact"],
      ["Diagnostics", "/portfolio-analytics/diagnostics"],
    ]);
  });
});

describe("Fixed Income Analytics navigation", () => {
  it("groups relative-value shells and activates the delivered routes", () => {
    const group = navigationSections.find(
      (candidate) => candidate.label === "Fixed Income Analytics",
    );

    expect(group && isNavigationGroup(group)).toBe(true);
    if (!group || !isNavigationGroup(group)) return;

    expect(group?.items.map((item) => item.label)).toEqual([
      "Bonds",
      "Bond Comparison",
      "M-Bond Curve Spreads",
      "Relative Value",
      "Daily Movers",
      "M-Bond Pair Spreads",
      "Mexico-US Spread",
      "IRS Spreads",
      "Forward-Starting Swaps",
      "Rate Calculator",
    ]);
    const relativeValue = group?.items.find((item) => item.label === "Relative Value");
    expect(relativeValue && isNavigationSubmenu(relativeValue)).toBe(true);
    if (!relativeValue || !isNavigationSubmenu(relativeValue)) return;
    expect(relativeValue.items.map((item) => item.label)).toEqual([
      "CETES",
      "TIIE vs M-Bond Relative Value",
      "Test Meny",
    ]);

    expect(navigationLeafItems(group?.items ?? []).filter((item) => item.availability !== "planned")).toEqual([
      expect.objectContaining({
        label: "Bonds",
        href: "/fixed-income-analytics/bonds",
      }),
      expect.objectContaining({
        label: "Bond Comparison",
        href: "/fixed-income-analytics/bond-comparison",
      }),
      expect.objectContaining({
        label: "M-Bond Curve Spreads",
        href: "/fixed-income-analytics/m-bond-spreads",
      }),
      expect.objectContaining({
        label: "CETES",
        href: "/fixed-income-analytics/cete-relative-value",
      }),
      expect.objectContaining({
        label: "TIIE vs M-Bond Relative Value",
        href: "/fixed-income-analytics/tiie-vs-m-bond-relative-value",
      }),
      expect.objectContaining({
        label: "Test Meny",
        href: "/fixed-income-analytics/test-meny",
      }),
      expect.objectContaining({
        label: "Daily Movers",
        href: "/fixed-income-analytics/daily-movers",
      }),
      expect.objectContaining({
        label: "Mexico-US Spread",
        href: "/fixed-income-analytics/mexico-us-spread",
      }),
    ]);
    expect(navigationLeafItems(relativeValue.items)).toContainEqual(expect.objectContaining({
      label: "TIIE vs M-Bond Relative Value",
      href: "/fixed-income-analytics/tiie-vs-m-bond-relative-value",
    }));
    expect(navigationLeafItems(relativeValue.items)).toContainEqual(expect.objectContaining({
      label: "Test Meny",
      href: "/fixed-income-analytics/test-meny",
    }));
  });
});

describe("Direct analytical navigation", () => {
  it("exposes Single Security and Index Studio as first-class entries", () => {
    expect(navigationSections).toContainEqual(expect.objectContaining({
      label: "Single Security",
      href: "/single-security",
      requirement: "none",
    }));
    expect(navigationSections).toContainEqual(expect.objectContaining({
      label: "Index Studio",
      href: "/index-studio",
      requirement: "none",
    }));
  });
});

describe("Data Operations navigation", () => {
  it("keeps planned data tooling while extraction status lives in its own application", () => {
    const group = navigationSections.find((candidate) => candidate.label === "Data Operations");

    expect(group && isNavigationGroup(group)).toBe(true);
    if (!group || !isNavigationGroup(group)) return;

    expect(navigationLeafItems(group.items)).toEqual([
      expect.objectContaining({ label: "Portfolio Factory", availability: "planned" }),
      expect.objectContaining({ label: "Update Runs", availability: "planned" }),
    ]);
    expect(navigationLeafItems(group.items).some(({ label }) => label === "Data Status")).toBe(false);
  });
});
