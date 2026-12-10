// Runs before play.js: the SDK draws into OffscreenCanvas, which older Safari lacks.
if (!window.OffscreenCanvas) {
    window.OffscreenCanvas = class OffscreenCanvas {
        constructor(width, height) {
            this.canvas = document.createElement("canvas");
            this.canvas.width = width;
            this.canvas.height = height;
            this.canvas.convertToBlob = () => new Promise((resolve) => this.canvas.toBlob(resolve));
            return this.canvas;
        }
    };
}
