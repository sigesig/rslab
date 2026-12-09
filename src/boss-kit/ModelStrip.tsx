import React from "react";

/** One entry of a src/bosses/<key>/sprites.json, drawn by scripts/gen-model-sprites.mjs. */
export interface ModelSprite {
    name: string;
    width: number;
    height: number;
    frames?: number;
    /** Client ticks (20 ms) between frames. */
    step?: number;
}

const KEYFRAMES = "boss-kit-model-strip";
const FADE_IN = "boss-kit-fade-in";

function injectKeyframes() {
    if (document.getElementById(KEYFRAMES)) return;
    const style = document.createElement("style");
    style.id = KEYFRAMES;
    style.textContent =
        `@keyframes ${KEYFRAMES} { from { background-position-x: 0% } to { background-position-x: 100% } }\n` +
        `@keyframes ${FADE_IN} { from { opacity: 0 } to { opacity: 1 } }`;
    document.head.appendChild(style);
}

export function spriteNamed(sprites: ModelSprite[], name: string): ModelSprite {
    const sprite = sprites.find((s) => s.name === name);
    if (!sprite) throw new Error(`No model sprite ${name} in sprites.json`);
    return sprite;
}

/**
 * A cache model as the client draws it in an interface; an animated one loops its frames at the game's
 * speed. [fadeInMs] fades it in like a cs2 timer stepping if_settrans down to 0.
 */
export function ModelStrip({
    sprite,
    fadeInMs,
    style,
    ...rest
}: { sprite: ModelSprite; fadeInMs?: number; style?: React.CSSProperties } & React.HTMLAttributes<HTMLDivElement>) {
    injectKeyframes();
    const frames = sprite.frames ?? 1;
    const ms = frames * (sprite.step ?? 1) * 20;
    const animations = [
        frames > 1 ? `${KEYFRAMES} ${ms}ms steps(${frames}, jump-none) infinite` : null,
        fadeInMs ? `${FADE_IN} ${fadeInMs}ms linear` : null,
    ].filter(Boolean);
    return (
        <div
            {...rest}
            style={{
                backgroundImage: `url(model-sprites/${sprite.name}.png)`,
                backgroundSize: `${frames * 100}% 100%`,
                backgroundRepeat: "no-repeat",
                animation: animations.length ? animations.join(", ") : undefined,
                ...style,
            }}
        />
    );
}
