// Runs in the page: looks over the buttons and text on show, and presses the toggles. Found problems come back as text.
(() => {
    const label = (el) => (el.getAttribute("aria-label") || el.innerText || el.value || el.title || el.className || el.tagName).toString().trim().replace(/\s+/g, " ").slice(0, 50);
    const shown = (el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const CONTROLS = "button, a[href], select, input, textarea, [role=button], [role=radio], [role=tab], [role=option]";
    const topLayer = () => {
        const open = [...document.querySelectorAll(".settings-window, .guide-window, [role=dialog], [open]")].filter(shown);
        return open[open.length - 1] ?? document.body;
    };

    const scrolls = (box) => /auto|scroll/.test(getComputedStyle(box).overflowY + getComputedStyle(box).overflowX);
    /** Whether a player can scroll to [el]: something around it scrolls, or the page itself does. */
    const reachable = (el) => {
        for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
            if (scrolls(box)) return true;
            if (getComputedStyle(box).position === "fixed") return false;
        }
        const hidden = (box) => /hidden|clip/.test(getComputedStyle(box).overflowY);
        return document.documentElement.scrollHeight > window.innerHeight && !hidden(document.body) && !hidden(document.documentElement);
    };
    /** Scrolls [el] into view the way a player could: scripts can also scroll boxes that hide what doesn't fit. */
    const bringIntoView = (el) => {
        if (reachable(el)) el.scrollIntoView({ block: "nearest", inline: "nearest" });
        for (let box = el.parentElement; box; box = box.parentElement) if (!scrolls(box) && box !== document.documentElement && box !== document.body) box.scrollTop = box.scrollLeft = 0;
    };

    /** Every control in [root] can be seen whole and is what the mouse hits; no text is cut off. */
    function audit(root = topLayer()) {
        const found = [];
        const say = (what, el) => found.push(`${what}: "${label(el)}"`);
        const width = window.innerWidth;
        const height = window.innerHeight;
        if (document.documentElement.scrollWidth > width + 1) found.push(`the page is wider than the window (${document.documentElement.scrollWidth} of ${width})`);
        for (const el of root.querySelectorAll(CONTROLS)) {
            if (!shown(el) || el.disabled || el.closest("[aria-hidden=true]")) continue;
            bringIntoView(el);
            const box = el.getBoundingClientRect();
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            if (box.left < -1 || box.top < -1 || box.right > width + 1 || box.bottom > height + 1) {
                say("off the screen", el);
                continue;
            }
            const top = document.elementFromPoint(x, y);
            if (!top || !(el.contains(top) || top.contains(el) || top.closest("label")?.contains(el))) say(`covered by ${top ? label(top) || top.tagName : "nothing"}`, el);
        }
        for (const el of root.querySelectorAll("button, a[href], label, p, span, td, th, h1, h2, h3, option, .choice-text")) {
            if (!shown(el) || ![...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim())) continue;
            const style = getComputedStyle(el);
            const clips = (value) => value === "hidden" || value === "clip";
            const at = el.getBoundingClientRect();
            if (!reachable(el) && (at.left < -1 || at.top < -1 || at.right > width + 1 || at.bottom > height + 1)) say("text off the screen", el);
            if (style.overflowX === "visible" && style.display !== "inline" && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) say("text spills out of its box", el);
            if ((clips(style.overflowX) && el.scrollWidth > el.clientWidth + 1 && !el.title) || (clips(style.overflowY) && el.scrollHeight > el.clientHeight + 2)) say("text cut off", el);
            const button = el.closest("button");
            if (button) {
                const range = document.createRange();
                range.selectNodeContents(el);
                const text = range.getBoundingClientRect();
                const frame = button.getBoundingClientRect();
                if (text.left < frame.left - 2 || text.right > frame.right + 2 || (el.innerText.trim().length > 2 && (text.top < frame.top - 4 || text.bottom > frame.bottom + 4))) say("text runs out of its button", button);
            }
        }
        for (const el of root.querySelectorAll("*")) {
            if (!shown(el) || el.tagName === "VIDEO") continue;
            if (/auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1) found.push(`scrolls sideways: ${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : el.tagName.toLowerCase()}`);
            if (el.tagName === "SELECT") {
                const pen = document.createElement("canvas").getContext("2d");
                pen.font = getComputedStyle(el).font;
                const text = el.selectedOptions[0]?.text ?? "";
                if (pen.measureText(text).width > el.clientWidth - 18) found.push(`choice cut off in its list: "${text}"`);
            }
        }
        for (const image of root.querySelectorAll("img")) if (shown(image) && image.complete && image.naturalWidth === 0) found.push(`broken picture: ${image.getAttribute("src")?.slice(0, 80)}`);
        return [...new Set(found)];
    }

    /** A shift of a pixel or two doesn't show that something is on; a switch's knob moves further. */
    const moved = (transform) => {
        const { a, b, c, d, e, f } = new DOMMatrix(transform);
        return [a, b, c, d, Math.abs(e) > 2 ? e : 0, Math.abs(f) > 2 ? f : 0].join(",");
    };
    const look = (el) => [el, ...el.querySelectorAll("*")].map((part) => {
        const own = (pseudo) => {
            const style = getComputedStyle(part, pseudo);
            return [style.color, style.backgroundColor, style.backgroundImage, style.borderColor, style.borderImageSource, style.boxShadow, style.opacity, style.filter, style.content, moved(style.transform)].join(";");
        };
        return `${own()}|${own("::before")}|${own("::after")}|${part.tagName === "IMG" ? part.src : ""}|${part.checked ?? ""}`;
    }).join("\n");
    const settle = () => new Promise((done) => setTimeout(done, 60));

    /** Presses every on/off control in the open tab twice: it has to change, look different, and change back. */
    async function toggles() {
        const found = [];
        let pressed = 0;
        const root = topLayer();
        const find = () => [...root.querySelectorAll("[aria-pressed], input[type=checkbox]")].filter((el) => shown(el) && !el.disabled);
        const state = (el) => (el.type === "checkbox" ? String(el.checked) : el.getAttribute("aria-pressed"));
        const names = find().map(label);
        for (let i = 0; i < names.length; i++) {
            const at = () => find().find((el) => label(el) === names[i]) ?? find()[i];
            const el = at();
            if (!el) continue;
            const before = [state(el), look(el)];
            el.click();
            await settle();
            const now = at();
            pressed++;
            if (!now) continue;
            // One of a set of presets: pressing the one that is on keeps it on.
            const oneOf = before[0] === "true" && now.parentElement.querySelectorAll("[aria-pressed]").length > 1;
            if (state(now) === before[0] && oneOf) continue;
            if (state(now) === before[0]) found.push(`pressing it changes nothing: "${names[i]}"`);
            else if (look(now) === before[1]) found.push(`looks the same on and off: "${names[i]}"`);
            now.click();
            await settle();
        }
        return { found, pressed };
    }
    window.__ui = { audit, toggles };
})();
