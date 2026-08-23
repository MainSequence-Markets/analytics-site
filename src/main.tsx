import { createRoot } from "react-dom/client";

import { ApplicationBootstrap } from "@/app/application-bootstrap";
import { initializeCommandCenterEmbed } from "@/lib/embed/bridge";
import {
  DEFAULT_APPLICATION_THEME_ID,
  applyApplicationTheme,
} from "@/themes/command-center-theme";

import "@/app/globals.css";

applyApplicationTheme(DEFAULT_APPLICATION_THEME_ID);
const disposeCommandCenterEmbed = initializeCommandCenterEmbed();
if (import.meta.hot) import.meta.hot.dispose(disposeCommandCenterEmbed);

const root = document.getElementById("root");
if (!root) throw new Error("Application root element was not found");

createRoot(root).render(
  <ApplicationBootstrap />,
);
