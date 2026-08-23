import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { Panel } from "@/components/ui/surfaces";
import { FramePanel } from "@/features/portfolio-analytics/frame-panel";
import type { TabularFrame } from "@/lib/api/types";
import { frameRows } from "@/lib/frames/utils";

export default function PerformanceSection({
  frames,
}: {
  frames: Record<string, TabularFrame>;
}) {
  const frame = frames.portfolio_values;
  return (
    <>
      <Panel title="Portfolio value history" note="TradingView Lightweight Charts">
        <TimeSeriesChart
          rows={frameRows(frame)}
          timeKey={findKey(frame, ["time_index", "date", "valuation_date"])}
          valueKey={findKey(frame, ["portfolio_value", "value", "price"])}
          seriesKey={findKey(frame, ["portfolio_name", "portfolio_identifier"])}
        />
      </Panel>
      <FramePanel
        title="Value observations"
        frame={frame}
        filename="portfolio-values.csv"
      />
    </>
  );
}

function findKey(frame: TabularFrame | undefined, candidates: string[]): string {
  return candidates.find((key) => frame?.columns.includes(key)) ?? candidates[0];
}
