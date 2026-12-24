import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style/base.css";

const racine = document.getElementById("racine");
if (!racine) throw new Error("La page n’a pas de racine.");
createRoot(racine).render(<App />);
