import type { ReactNode } from "react";

import { ActiveUniverseControl } from "./active-universe-control";

export function ActiveUniverseShell({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="portfolio-universe-toolbar">
        <ActiveUniverseControl />
      </div>
      {children}
    </>
  );
}
