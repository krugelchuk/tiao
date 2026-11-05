import React from "react";
import { z } from "zod";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import "./styles.css";
z.config(z.locales.ru());
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
