import React from "react";
import { createRoot } from "react-dom/client";
import { CATALOG, playUrl } from "./catalog";

function Home() {
    return (
        <ul>
            {CATALOG.map((card) => (
                <li key={card.key}>
                    <a href={playUrl(card)}>{card.name}</a>
                </li>
            ))}
        </ul>
    );
}

const legacy = new URLSearchParams(window.location.search);
if (legacy.has("room") || legacy.has("raid") || legacy.has("toa")) window.location.replace(`play.html${window.location.search}`);
else createRoot(document.getElementById("root")!).render(<Home />);
