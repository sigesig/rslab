import React from "react";
import { createRoot } from "react-dom/client";
import { CoxApp } from "./app/CoxApp";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(React.createElement(CoxApp));
