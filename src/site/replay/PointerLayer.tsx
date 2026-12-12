import React, { useEffect, useRef, useState } from "react";
import { clicksShowing, pointerAt } from "../../core/replayPointer";
import type { PointerTrack } from "./recorder";

const SHOW_KEY = "rs-lab-replay-mouse";
const CLICK_COLOURS = { left: "255, 255, 0", right: "255, 58, 42" } as const;

/** The replay's "Mouse" toggle, on by default and remembered. */
export function useShowPointer(): [boolean, (show: boolean) => void] {
    const [show, setShow] = useState(() => {
        try {
            return localStorage.getItem(SHOW_KEY) !== "0";
        } catch {
            return true;
        }
    });
    return [
        show,
        (next: boolean) => {
            setShow(next);
            try {
                localStorage.setItem(SHOW_KEY, next ? "1" : "0");
            } catch {
                // not remembered
            }
        },
    ];
}

/** The part of the <video> box the picture fills (it is letterboxed when the box has another shape). */
function pictureBox(element: HTMLVideoElement) {
    const boxWidth = element.clientWidth;
    const boxHeight = element.clientHeight;
    const ratio = element.videoWidth > 0 && element.videoHeight > 0 ? element.videoWidth / element.videoHeight : boxWidth / Math.max(1, boxHeight);
    const width = Math.min(boxWidth, boxHeight * ratio);
    const height = width / ratio;
    return { left: element.offsetLeft + (boxWidth - width) / 2, top: element.offsetTop + (boxHeight - height) / 2, width, height };
}

function drawArrow(context: CanvasRenderingContext2D, x: number, y: number, scale: number) {
    const points = [
        [0, 0],
        [0, 17],
        [4, 13],
        [7, 20],
        [10, 19],
        [7, 12],
        [12, 12],
    ];
    context.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? context.moveTo(x + px * scale, y + py * scale) : context.lineTo(x + px * scale, y + py * scale)));
    context.closePath();
    context.fillStyle = "#ffffff";
    context.strokeStyle = "#000000";
    context.lineWidth = Math.max(1, 1.5 * scale);
    context.fill();
    context.stroke();
}

/** Draws the recorded mouse and its clicks over the replay video, following its playback. */
export function PointerLayer({ video, pointer }: { video: React.RefObject<HTMLVideoElement>; pointer: PointerTrack }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        let frame = 0;
        const draw = () => {
            frame = requestAnimationFrame(draw);
            const element = video.current;
            const layer = canvas.current;
            if (!element || !layer) return;
            const box = pictureBox(element);
            const ratio = window.devicePixelRatio || 1;
            const width = Math.round(box.width * ratio);
            const height = Math.round(box.height * ratio);
            if (layer.width !== width || layer.height !== height) {
                layer.width = width;
                layer.height = height;
            }
            Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
            const context = layer.getContext("2d");
            if (!context) return;
            context.clearRect(0, 0, width, height);
            const time = element.currentTime * 1000;
            const scale = ratio * Math.max(0.7, Math.min(1.2, box.width / 760));
            for (const { click, age } of clicksShowing(pointer.clicks, time)) {
                const x = click.x * width;
                const y = click.y * height;
                const colour = CLICK_COLOURS[click.button];
                const grow = 1 - (1 - age) ** 3;
                context.beginPath();
                context.arc(x, y, (6 + 14 * grow) * scale, 0, Math.PI * 2);
                context.lineWidth = 3 * scale;
                context.strokeStyle = `rgba(${colour}, ${0.9 * (1 - age)})`;
                context.stroke();
                context.beginPath();
                context.arc(x, y, 3.5 * scale, 0, Math.PI * 2);
                context.fillStyle = `rgba(${colour}, ${1 - age * age})`;
                context.fill();
            }
            const at = pointerAt(pointer, time);
            if (at) drawArrow(context, at.x * width, at.y * height, scale);
        };
        draw();
        return () => cancelAnimationFrame(frame);
    }, [video, pointer]);
    return <canvas ref={canvas} className="replay-pointer" />;
}
