import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { DexieRepository } from "./data/dexieRepository";
import { withWriteReporting } from "./data/reportingRepository";

const repo = withWriteReporting(new DexieRepository());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App repo={repo} />
  </StrictMode>,
);
