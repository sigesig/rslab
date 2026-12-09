import { useEffect, useState } from "react";

/** Re-renders the caller every [ms], for panels that show game state the engine changes each tick. */
export function usePoll(ms = 100) {
    const [, setN] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => setN((n) => n + 1), ms);
        return () => clearInterval(timer);
    }, [ms]);
}

/** Reloads the page with [key] set to [value] (or removed when null). */
export function setParam(key: string, value: string | null) {
    const url = new URL(window.location.href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    window.location.href = url.href;
}
