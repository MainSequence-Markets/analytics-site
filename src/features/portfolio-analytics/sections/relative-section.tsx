import {
  EChart,
  categoricalBarOption,
  correlationHeatmapOption,
} from "@/components/charts/echart";
import { Panel } from "@/components/ui/surfaces";
import { FramePanel } from "@/features/portfolio-analytics/frame-panel";
import type { TabularFrame } from "@/lib/api/types";
import { frameRows } from "@/lib/frames/utils";

export default function RelativeSection({
  frames,
}: {
  frames: Record<string, TabularFrame>;
}) {
  return (
    <>
      <div className="grid-2">
        <Panel title="Rolling leaders">
          <EChart
            option={categoricalBarOption(
              frameRows(frames.rolling_leaders),
              "portfolio_name",
              "trailing_return",
            )}
          />
        </Panel>
        <Panel title="Correlation heatmap">
          <EChart option={correlationHeatmapOption(frameRows(frames.correlation))} />
        </Panel>
      </div>
      <FramePanel title="Rolling leader detail" frame={frames.rolling_leaders} />
      <FramePanel title="Correlation detail" frame={frames.correlation} />
    </>
  );
}
