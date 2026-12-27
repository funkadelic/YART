import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ServerPage } from "./features/ServerPage/ServerPage";
import "yet-another-react-table/styles.css";
import "./index.css";

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root container is missing from server.html");
}

createRoot(container).render(
  <StrictMode>
    <ServerPage />
  </StrictMode>,
);
