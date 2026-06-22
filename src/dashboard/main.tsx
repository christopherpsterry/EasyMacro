import React from "react";
import { createRoot } from "react-dom/client";
import { Dashboard } from "./Dashboard";
import "../styles/dashboard.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Dashboard />
  </React.StrictMode>
);
