/**
 * The game's hover box for item names: hovering anything with a `data-tip` (an item name) shows it at once beside
 * the mouse, in item orange on the client's see-through brown box, with `data-tip-hint` (what a click does) under
 * it in white. Native title tooltips wait a second and never show on touch, so setups use this instead.
 */
const OFFSET = 14;

let box: HTMLDivElement | null = null;

function boxOf(): HTMLDivElement {
    if (box) return box;
    box = document.createElement("div");
    box.setAttribute("role", "tooltip");
    Object.assign(box.style, {
        position: "fixed",
        zIndex: "10001",
        pointerEvents: "none",
        display: "none",
        padding: "2px 5px 3px",
        background: "rgba(70, 61, 50, 0.85)",
        border: "1px solid #000",
        boxShadow: "inset 0 0 0 1px rgba(56, 48, 35, 0.9)",
        font: "16px 'OSRS', monospace",
        lineHeight: "16px",
        textShadow: "1px 1px 0 #000",
        whiteSpace: "nowrap",
    } satisfies Partial<CSSStyleDeclaration>);
    document.body.append(box);
    return box;
}

function show(target: HTMLElement, x: number, y: number) {
    const tip = boxOf();
    tip.replaceChildren();
    const name = document.createElement("div");
    name.style.color = "#ff9040";
    name.textContent = target.dataset.tip ?? "";
    tip.append(name);
    if (target.dataset.tipHint) {
        const hint = document.createElement("div");
        hint.style.color = "#ffffff";
        hint.style.font = "16px 'Plain12', monospace";
        hint.textContent = target.dataset.tipHint;
        tip.append(hint);
    }
    tip.style.display = "block";
    place(tip, x, y);
}

/** Beside the mouse, flipped left or up where it would leave the window. */
function place(tip: HTMLDivElement, x: number, y: number) {
    const { width, height } = tip.getBoundingClientRect();
    const left = x + OFFSET + width > window.innerWidth ? x - OFFSET - width : x + OFFSET;
    const top = y + OFFSET + height > window.innerHeight ? y - OFFSET - height : y + OFFSET;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${Math.max(0, top)}px`;
}

/** Starts the hover box on this page (once). */
export function installHoverTips() {
    if (box) return;
    boxOf();
    let last: { target: Element | null; x: number; y: number } = { target: null, x: 0, y: 0 };
    const update = () => {
        const target = last.target?.isConnected ? last.target.closest<HTMLElement>("[data-tip]") : null;
        if (target?.dataset.tip) show(target, last.x, last.y);
        else boxOf().style.display = "none";
    };
    document.addEventListener("pointermove", (event) => {
        last = { target: event.target instanceof Element ? event.target : null, x: event.clientX, y: event.clientY };
        update();
    });
    // A click can change what is under the mouse (wearing, removing): read it again once the page has redrawn.
    document.addEventListener("click", () => requestAnimationFrame(() => {
        last.target = document.elementFromPoint(last.x, last.y);
        update();
    }));
    document.addEventListener("contextmenu", () => requestAnimationFrame(() => {
        last.target = document.elementFromPoint(last.x, last.y);
        update();
    }));
    const hide = () => {
        last.target = null;
        boxOf().style.display = "none";
    };
    document.documentElement.addEventListener("pointerleave", hide);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("dragstart", hide);
}
