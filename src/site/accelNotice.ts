const DISMISSED_KEY = "rs-lab-accel-notice";
const SOFTWARE_RENDERERS = [/swiftshader/i, /llvmpipe/i, /softpipe/i, /software/i, /microsoft basic render/i, /mesa offscreen/i];

type Browser = "chrome" | "edge" | "firefox";

const STEPS: Record<Browser, { name: string; steps: string[] }> = {
    chrome: {
        name: "Chrome",
        steps: ["Open Settings, then System.", "Turn on \"Use graphics acceleration when available\".", "Press Relaunch."],
    },
    edge: {
        name: "Edge",
        steps: ["Open Settings, then System and performance.", "Turn on \"Use graphics acceleration when available\".", "Press Restart."],
    },
    firefox: {
        name: "Firefox",
        steps: [
            "Open Settings, General, then scroll to Performance.",
            "Untick \"Use recommended performance settings\".",
            "Tick \"Use hardware acceleration when available\", then restart Firefox.",
        ],
    },
};

const GPU_PAGES: Record<Browser, string> = { chrome: "chrome://gpu", edge: "edge://gpu", firefox: "about:support" };

const CSS = `
.accel-notice {
    position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 3000; width: min(440px, calc(100% - 24px));
    border-style: solid; border-width: 30px 25px; border-image: url(site-sprites/steel-border.png) 30 25 fill / 30px 25px repeat;
    background: url(site-sprites/backing-dark.png) repeat; padding: 0 4px 2px; image-rendering: pixelated;
    color: #ffffff; text-shadow: 1px 1px 0 #000; font: 16px 'Plain12', 'Stats_12', monospace; text-align: left;
}
.accel-title { position: absolute; top: -24px; left: 0; right: 0; text-align: center; color: #ff981f; font: 16px 'OSRS', monospace; }
.accel-close {
    position: absolute; top: -27px; right: -20px; width: 22px; height: 22px; margin: 0; padding: 0; line-height: 20px; cursor: pointer;
    font: 14px 'OSRS', monospace; color: #ff981f; text-shadow: 1px 1px 0 #000; background: #3e3529; border: 1px solid #000; box-shadow: inset 1px 1px 0 #5a4d3c;
}
.accel-close:hover { color: #ffff00; }
.accel-text { margin: 0 0 6px; }
.accel-renderer { color: #9f9f9f; }
.accel-browser { color: #ff981f; margin: 0 0 2px; }
.accel-steps { margin: 0; padding: 4px 8px 4px 26px; background: rgba(0, 0, 0, 0.28); box-shadow: inset 1px 1px 0 #0e0c09, inset -1px -1px 0 #4b4135; }
.accel-steps li { margin: 1px 0; }
.accel-other { margin-top: 6px; }
.accel-other summary { color: #ffff00; cursor: pointer; }
.accel-other summary:hover { color: #ffffff; }
.accel-other .accel-browser { margin-top: 6px; }
.accel-hint { margin: 6px 0 0; color: #9f9f9f; font: 16px 'Plain11', 'Stats_11', monospace; }
`;

/** A short renderer name when WebGL runs on the CPU, "" when it has a graphics card, undefined when WebGL is missing. */
function softwareRenderer(): string | undefined {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return undefined;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    for (const pattern of SOFTWARE_RENDERERS) {
        const match = renderer.match(pattern);
        if (match) return match[0];
    }
    const strict = document.createElement("canvas").getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!strict) return "software renderer";
    strict.getExtension("WEBGL_lose_context")?.loseContext();
    return "";
}

function browser(): Browser {
    const agent = navigator.userAgent;
    if (/Edg\//.test(agent)) return "edge";
    if (/Firefox\//.test(agent)) return "firefox";
    return "chrome";
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function stepsFor(key: Browser): HTMLElement[] {
    const list = el("ol", "accel-steps");
    for (const step of STEPS[key].steps) list.append(el("li", "", step));
    return [el("p", "accel-browser", STEPS[key].name), list];
}

function show(renderer: string | undefined) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);

    const box = el("aside", "accel-notice");
    box.setAttribute("role", "status");
    box.append(el("div", "accel-title", "Hardware acceleration recommended"));
    const close = el("button", "accel-close", "✕");
    close.type = "button";
    close.title = "Dismiss";
    close.addEventListener("click", () => {
        window.localStorage.setItem(DISMISSED_KEY, "dismissed");
        box.remove();
    });
    box.append(close);

    const text = el("p", "accel-text");
    if (renderer === undefined) {
        text.textContent = "Your browser has WebGL turned off, so the fights can't draw.";
    } else {
        text.append("Your browser is drawing the game without your graphics card, so fights will lag and ticks may stutter. ");
        text.append(el("span", "accel-renderer", `(${renderer})`));
    }
    box.append(text);

    const mine = browser();
    box.append(...stepsFor(mine));
    const other = el("details", "accel-other");
    other.append(el("summary", "", "Other browsers"));
    for (const key of Object.keys(STEPS) as Browser[]) if (key !== mine) other.append(...stepsFor(key));
    box.append(other);
    box.append(el("p", "accel-hint", `Still showing after a restart? Update your graphics driver, or check ${GPU_PAGES[mine]}.`));
    document.body.append(box);
}

/**
 * Warns, once per browser until dismissed, when WebGL runs in software. Automated browsers (Playwright, the
 * banner-art script) render with SwiftShader on purpose, so they never see it; `?accel=show` forces it.
 */
export function installAccelNotice(params = new URLSearchParams(window.location.search)) {
    const forced = params.get("accel") === "show";
    if (!forced && (navigator.webdriver || window.localStorage.getItem(DISMISSED_KEY))) return;
    const renderer = softwareRenderer();
    if (renderer === "" && !forced) return;
    show(renderer === "" ? "forced preview" : renderer);
}
