import { matchesWords } from "../core/settingsSearch";

/**
 * What a settings search shows or hides as one piece. Rows of the stock panels are listed here; anything
 * else (a new tab's own rows) can opt in with a data-setting attribute, whose value also counts as words
 * to search ("audio volume"). Plain controls, labels and notes are pieces of their own.
 */
const UNIT = "[data-setting], .ovl-row, .tab-key, .sound-level, .choice, .choice-button, button, select, input, textarea, label, p, a";
export const MISS = "data-search-miss";

/** Undoes a search: every piece of [root] shows again. */
export function showAll(root: Element) {
    root.querySelectorAll(`[${MISS}]`).forEach((element) => element.removeAttribute(MISS));
}

/** The text a person reads in [element], plus its hover and spoken labels; a select counts only its picked option. */
export function searchText(element: Element): string {
    const parts: string[] = [];
    const walk = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            parts.push(node.textContent ?? "");
            return;
        }
        if (!(node instanceof Element)) return;
        if (node instanceof HTMLOptionElement && !node.selected) return;
        for (const attribute of ["title", "aria-label", "data-setting", "placeholder"]) {
            const value = node.getAttribute(attribute);
            if (value) parts.push(value);
        }
        node.childNodes.forEach(walk);
    };
    walk(element);
    return parts.join(" ");
}

/** Hides every piece of [root] that doesn't hold all of [words]; a section whose legend matches shows whole. */
export function filterSettings(root: Element, words: string[]): boolean {
    showAll(root);
    const visit = (element: Element): boolean => {
        let show: boolean;
        if (element.matches(UNIT) || element.children.length === 0) {
            show = matchesWords(searchText(element), words);
        } else if (element instanceof HTMLFieldSetElement && element.querySelector(":scope > legend") && matchesWords(searchText(element.querySelector(":scope > legend")!), words)) {
            show = true;
        } else {
            show = false;
            for (const child of Array.from(element.children)) {
                if (child instanceof HTMLLegendElement) continue;
                if (visit(child)) show = true;
            }
        }
        if (!show) element.setAttribute(MISS, "");
        return show;
    };
    let any = false;
    for (const child of Array.from(root.children)) if (visit(child)) any = true;
    return any;
}
