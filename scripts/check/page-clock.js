// Runs in the page before anything else: a clock the check can take over. Until start() everything runs in real time
// (loading); after it, performance.now and requestAnimationFrame stand still until frame(ms) moves them, so the game's own
// loop runs the same fight on any machine, slow or fast.
(() => {
    const realNow = performance.now.bind(performance);
    const realFrame = window.requestAnimationFrame.bind(window);
    const realCancel = window.cancelAnimationFrame.bind(window);
    let queue = [];
    let nextId = 1e9;
    const clock = (window.__clock = { on: false, now: 0, realNow, errors: [] });
    const enqueue = (cb) => {
        queue.push({ id: ++nextId, cb });
        return nextId;
    };
    performance.now = () => (clock.on ? clock.now : realNow());
    window.requestAnimationFrame = (cb) => (clock.on ? enqueue(cb) : realFrame((time) => (clock.on ? enqueue(cb) : cb(time))));
    window.cancelAnimationFrame = (id) => {
        queue = queue.filter((entry) => entry.id !== id);
        realCancel(id);
    };
    clock.start = async () => {
        clock.now = realNow();
        clock.on = true;
        // The callbacks still waiting on the browser's own frames hand over to the queue on the next one.
        await new Promise((done) => realFrame(() => realFrame(done)));
    };
    clock.frame = (ms) => {
        clock.now += ms;
        const due = queue;
        queue = [];
        for (const { cb } of due) {
            try {
                cb(clock.now);
            } catch (error) {
                clock.errors.push(error.stack ?? String(error));
            }
        }
    };
})();
