import type { TabularFrame } from "@/lib/api/types";

export type FrameRow = Record<string, unknown>;

export function frameRows(frame?: TabularFrame | null): FrameRow[] {
  return frame?.rows ?? [];
}

export function frameMetricMap(frame?: TabularFrame | null): Record<string, number> {
  return Object.fromEntries(
    frameRows(frame)
      .filter((row) => typeof row.metric === "string")
      .map((row) => [String(row.metric), Number(row.value ?? 0)]),
  );
}

export function frameToCsv(frame?: TabularFrame | null): string {
  if (!frame) return "";
  const columns = frame.columns;
  return [
    columns.map(csvCell).join(","),
    ...frame.rows.map((row) => columns.map((key) => csvCell(row[key])).join(",")),
  ].join("\n");
}

export function downloadFrame(frame: TabularFrame, filename: string): void {
  const blob = new Blob([frameToCsv(frame)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: unknown): string {
  if (value == null) return "";
  const stringValue = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${stringValue.replaceAll('"', '""')}"`;
}
