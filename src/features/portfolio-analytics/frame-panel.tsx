import { FrameGrid } from "@/components/data-grid/frame-grid";
import { Panel } from "@/components/ui/surfaces";
import type { TabularFrame } from "@/lib/api/types";

export type FramePanelProps = {
  title: string;
  frame?: TabularFrame;
  filename?: string;
  height?: number;
};

export function FramePanel({
  title,
  frame,
  filename,
  height,
}: FramePanelProps) {
  return (
    <Panel title={title}>
      <FrameGrid frame={frame} filename={filename} height={height} />
    </Panel>
  );
}
