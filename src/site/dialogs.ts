import { useEffect } from "react";

/** Every blocking window open now (settings, guide, stats, loadout, death screen...), oldest first. */
function openDialogs(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')).filter(
        (dialog) => getComputedStyle(dialog).pointerEvents !== "none",
    );
}

/** Whether a blocking window covers the game, so the game's keys should leave it alone. */
export const dialogOpen = () => openDialogs().length > 0;

/** Whether [child]'s window is the only one open. */
export const onlyDialog = (child: Element | null) => openDialogs().every((dialog) => !!child && dialog.contains(child));

/** Whether [target] uses its own keys: a field that is typed in, or a control Enter and Space press. */
export function takesKeys(target: EventTarget | null) {
    const element = target as HTMLElement | null;
    return !!element && (element.isContentEditable || ["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"].includes(element.tagName));
}

/** Calls [close] on Escape while [open]. */
export function useEscape(open: boolean, close: () => void) {
    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, close]);
}
