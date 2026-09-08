import {
  Activity,
  AreaChart,
  ArrowUpDown,
  BarChart3,
  BetweenHorizontalStart,
  Calculator,
  CircleDollarSign,
  Database,
  FastForward,
  FlaskConical,
  Gauge,
  GitBranch,
  Globe2,
  Landmark,
  Layers3,
  LineChart,
  Scale,
  Stethoscope,
  TableProperties,
} from "lucide-react";
import {
  defineNavigationApplication,
  type NavigationDestinationDefinition,
  type NavigationIcon,
} from "@dev-mainsequence/command-center-sdk/navigation";

export type NavigationRequirement = "none" | "group" | "scenario";

export type NavigationItem = {
  label: string;
  href: string;
  icon: NavigationIcon;
  requirement: NavigationRequirement;
  availability?: "planned";
};

export type NavigationSubmenu = {
  label: string;
  icon: NavigationIcon;
  items: NavigationEntry[];
};

export type NavigationEntry = NavigationItem | NavigationSubmenu;

export type NavigationGroup = {
  label: string;
  items: NavigationEntry[];
};

export type NavigationSection = NavigationGroup | NavigationItem;

export const navigationSections: NavigationSection[] = [
  {
    label: "Portfolio Analytics",
    items: [
      { label: "Overview", href: "/portfolio-analytics/overview", icon: Gauge, requirement: "group" },
      { label: "Holdings", href: "/portfolio-analytics/holdings", icon: TableProperties, requirement: "group" },
      { label: "Performance", href: "/portfolio-analytics/performance", icon: AreaChart, requirement: "group" },
      { label: "Exposures", href: "/portfolio-analytics/exposures", icon: BarChart3, requirement: "group" },
      { label: "Relative", href: "/portfolio-analytics/relative", icon: Layers3, requirement: "group" },
      { label: "Shock Studio", href: "/portfolio-analytics/shock-studio", icon: FlaskConical, requirement: "group" },
      { label: "Scenario Impact", href: "/portfolio-analytics/scenario-impact", icon: Activity, requirement: "scenario" },
      { label: "Diagnostics", href: "/portfolio-analytics/diagnostics", icon: Stethoscope, requirement: "group" },
    ],
  },
  {
    label: "Fixed Income Analytics",
    items: [
      { label: "Bonds", href: "/fixed-income-analytics/bonds", icon: Landmark, requirement: "none" },
      { label: "Bond Comparison", href: "/fixed-income-analytics/bond-comparison", icon: Layers3, requirement: "none" },
      { label: "M-Bond Curve Spreads", href: "/fixed-income-analytics/m-bond-spreads", icon: AreaChart, requirement: "none" },
      {
        label: "Relative Value",
        icon: Scale,
        items: [
          { label: "CETES", href: "/fixed-income-analytics/cete-relative-value", icon: LineChart, requirement: "none" },
          { label: "TIIE vs M-Bond Relative Value", href: "/fixed-income-analytics/tiie-vs-m-bond-relative-value", icon: Scale, requirement: "none" },
          { label: "Test Meny", href: "/fixed-income-analytics/test-meny", icon: FlaskConical, requirement: "none" },
        ],
      },
      { label: "Daily Movers", href: "/fixed-income-analytics/daily-movers", icon: ArrowUpDown, requirement: "none" },
      { label: "M-Bond Pair Spreads", href: "/fixed-income-analytics/m-bond-pair-spreads", icon: BetweenHorizontalStart, requirement: "none", availability: "planned" },
      { label: "Mexico-US Spread", href: "/fixed-income-analytics/mexico-us-spread", icon: Globe2, requirement: "none" },
      { label: "IRS Spreads", href: "/fixed-income-analytics/irs-spreads", icon: BarChart3, requirement: "none", availability: "planned" },
      { label: "Forward-Starting Swaps", href: "/fixed-income-analytics/forward-starting-swaps", icon: FastForward, requirement: "none", availability: "planned" },
      { label: "Rate Calculator", href: "/fixed-income-analytics/rate-calculator", icon: Calculator, requirement: "none", availability: "planned" },
    ],
  },
  { label: "Single Security", href: "/single-security", icon: CircleDollarSign, requirement: "none" },
  { label: "Index Studio", href: "/index-studio", icon: GitBranch, requirement: "none" },
  {
    label: "Data Operations",
    items: [
      { label: "Portfolio Factory", href: "/data-operations/portfolio-factory", icon: Layers3, requirement: "none", availability: "planned" },
      { label: "Update Runs", href: "/data-operations/update-runs", icon: Activity, requirement: "none", availability: "planned" },
    ],
  },
];

export function isNavigationGroup(section: NavigationSection): section is NavigationGroup {
  return "items" in section && !("icon" in section);
}

export function isNavigationSubmenu(entry: NavigationEntry): entry is NavigationSubmenu {
  return "items" in entry;
}

export function navigationLeafItems(entries: readonly NavigationEntry[]): NavigationItem[] {
  return entries.flatMap((entry) => (
    isNavigationSubmenu(entry) ? navigationLeafItems(entry.items) : [entry]
  ));
}

export function navigationSectionLeafItems(section: NavigationSection): NavigationItem[] {
  return isNavigationGroup(section) ? navigationLeafItems(section.items) : [section];
}

function destinationFromItem(item: NavigationItem): NavigationDestinationDefinition {
  return {
    id: item.href,
    label: item.label,
    icon: item.icon,
    disabled: item.availability === "planned",
    unavailableReason: item.availability === "planned"
      ? "Planned"
      : undefined,
  };
}

function navigationGroup(label: string): NavigationGroup {
  const section = navigationSections.find((candidate) => candidate.label === label);
  if (!section || !isNavigationGroup(section)) {
    throw new Error(`Navigation group ${label} is not defined.`);
  }
  return section;
}

function navigationItem(label: string): NavigationItem {
  const section = navigationSections.find((candidate) => candidate.label === label);
  if (!section || isNavigationGroup(section)) {
    throw new Error(`Navigation item ${label} is not defined.`);
  }
  return section;
}

const portfolioAnalytics = navigationGroup("Portfolio Analytics");
const fixedIncomeAnalytics = navigationGroup("Fixed Income Analytics");
const relativeValue = fixedIncomeAnalytics.items.find(
  (entry) => isNavigationSubmenu(entry) && entry.label === "Relative Value",
);

if (!relativeValue || !isNavigationSubmenu(relativeValue)) {
  throw new Error("Relative Value navigation is not defined.");
}

const singleSecurity = navigationItem("Single Security");
const indexStudio = navigationItem("Index Studio");
const dataOperations = navigationGroup("Data Operations");

/**
 * Command Center SDK 0.1.10 owns the rendered rail and contextual panels. The
 * local route catalog remains authoritative for routing requirements and availability.
 */
export const analyticsNavigationApplications = [
  defineNavigationApplication({
    id: "portfolio-analytics",
    label: portfolioAnalytics.label,
    icon: Gauge,
    defaultDestinationId: "/portfolio-analytics/overview",
    subApplications: [
      {
        id: "portfolio-analytics-routes",
        label: portfolioAnalytics.label,
        destinations: navigationLeafItems(portfolioAnalytics.items).map(destinationFromItem),
      },
    ],
  }),
  defineNavigationApplication({
    id: "fixed-income-analytics",
    label: fixedIncomeAnalytics.label,
    icon: Landmark,
    defaultDestinationId: "/fixed-income-analytics/bonds",
    subApplications: [
      {
        id: "fixed-income-analytics-routes",
        label: fixedIncomeAnalytics.label,
        destinations: fixedIncomeAnalytics.items
          .filter((entry): entry is NavigationItem => !isNavigationSubmenu(entry))
          .map(destinationFromItem),
      },
      {
        id: "fixed-income-relative-value",
        label: relativeValue.label,
        icon: relativeValue.icon,
        destinations: navigationLeafItems(relativeValue.items).map(destinationFromItem),
      },
    ],
  }),
  defineNavigationApplication({
    id: "single-security",
    label: singleSecurity.label,
    icon: singleSecurity.icon,
    defaultDestinationId: singleSecurity.href,
    subApplications: [
      {
        id: "single-security-routes",
        label: singleSecurity.label,
        destinations: [destinationFromItem(singleSecurity)],
      },
    ],
  }),
  defineNavigationApplication({
    id: "index-studio",
    label: indexStudio.label,
    icon: indexStudio.icon,
    defaultDestinationId: indexStudio.href,
    subApplications: [
      {
        id: "index-studio-routes",
        label: indexStudio.label,
        destinations: [destinationFromItem(indexStudio)],
      },
    ],
  }),
  defineNavigationApplication({
    id: "data-operations",
    label: dataOperations.label,
    icon: Database,
    subApplications: [
      {
        id: "data-operations-routes",
        label: dataOperations.label,
        destinations: navigationLeafItems(dataOperations.items).map(destinationFromItem),
      },
    ],
  }),
] as const;

export const navigationItemsByHref = new Map(
  navigationSections
    .flatMap(navigationSectionLeafItems)
    .map((item) => [item.href, item] as const),
);

export const navigationApplicationIdsByHref = new Map(
  analyticsNavigationApplications.flatMap((application) => (
    application.subApplications.flatMap((subApplication) => (
      subApplication.destinations.map((destination) => [destination.id, application.id] as const)
    ))
  )),
);

export function navigationDestinationIdForPathname(pathname: string): string | null {
  if (navigationItemsByHref.has(pathname)) return pathname;
  return [...navigationItemsByHref.keys()]
    .sort((left, right) => right.length - left.length)
    .find((href) => pathname.startsWith(`${href}/`)) ?? null;
}
