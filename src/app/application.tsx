import { Suspense } from "react";
import { Outlet } from "react-router-dom";

import { Providers } from "@/app/providers";
import { AppShell } from "@/app/app-shell";

export function Application() {
  return (
    <Providers>
      <AppShell>
        <Suspense fallback={<div className="empty">Preparing the analytical workspace...</div>}>
          <Outlet />
        </Suspense>
      </AppShell>
    </Providers>
  );
}
