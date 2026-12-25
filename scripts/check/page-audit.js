// Runs in the page once the fight is ready: watches the running fight and lists what looks wrong. Everything here is
// about bugs the site has had; docs/CHECKS.md says which. Engine fields are read by name (the build keeps them).
(() => {
    const D = window.simDebug;
    const clock = window.__clock;
    const world = D.trainer.world;
    const viewport = () => D.Viewport.viewport;
    const view = () => viewport().delegate;
    const player = () => D.Trainer.player;
    const region = () => player().region;

    const TICK_MS = 600;
    const CYCLES_PER_TICK = 30;
    /** Frame length while fighting: 12 frames a tick shows every projectile and keeps a fight quick to run. */
    const FRAME_MS = 50;
    const TAU = Math.PI * 2;

    const problems = new Map();
    const facts = { ticks: 0, projectiles: 0, timedHits: 0, graphics: 0, locsFaced: 0, npcs: new Set(), clicked: 0, used: 0, dealt: 0, taken: 0, slowestTickMs: 0, tiles: 0 };
    const flag = (check, what, detail = "") => {
        const key = `${check}|${what}`;
        const seen = problems.get(key);
        if (seen) seen.count++;
        else problems.set(key, { check, what, detail: String(detail), tick: facts.ticks, count: 1 });
    };

    const nameOf = (unit) => {
        try {
            return (unit === player() ? "You" : unit?.mobName?.()) || "unnamed";
        } catch {
            return "unnamed";
        }
    };
    const angleGap = (a, b) => Math.abs(((((a - b) % TAU) + TAU + Math.PI) % TAU) - Math.PI);
    const centre = (unit) => ({ x: unit.location.x + unit.size / 2, y: unit.location.y - unit.size / 2 });
    const modelOf = (renderable) => view().knownActors.get(renderable)?.model ?? null;
    const macrotask = () => new Promise((done) => setTimeout(done, 0));

    // ---- what is on screen ----

    const opaque = (mesh) => {
        const alpha = mesh.geometry.getAttribute("cacheAlpha");
        const colour = mesh.geometry.getAttribute("color");
        const [data, stride, offset] = alpha ? [alpha.array, 1, 0] : colour?.itemSize === 4 ? [colour.array, 4, 3] : [null, 0, 0];
        if (!data) return true;
        for (let i = offset; i < data.length; i += stride) if (data[i] > 0.02) return true;
        return false;
    };
    const triangles = (geometry) => (geometry?.index?.count || geometry?.getAttribute?.("position")?.count || 0) / 3;
    const drawnUnder = (object) => {
        if (!object || !object.visible) return false;
        if (object.isMesh && triangles(object.geometry) > 0 && object.scale.x * object.scale.y !== 0 && opaque(object)) return true;
        return object.children.some(drawnUnder);
    };
    /** Whether [model] puts anything on screen this frame; null while it loads or for a kind of model this can't read. */
    const drawn = (model) => {
        if (!model) return false;
        if ("pool" in model) return model.pool ? model.currentFrame >= 0 && triangles(model.pool.frames[model.currentFrame]?.mesh.geometry) > 0 : null;
        if ("spotPayloads" in model) return model.meshGeneration === model.modelGeneration ? !!model.root.parent && drawnUnder(model.root) : null;
        if (model.loadedModel) return !!model.loadedModel.parent && drawnUnder(model.loadedModel);
        if (model.mesh?.isMesh) return !!model.mesh.parent && drawnUnder(model.mesh);
        return null;
    };

    const failedModels = new WeakSet();
    /** Lets every model that just appeared finish loading, so a fast check never outruns the loader. */
    const settle = async () => {
        for (const [renderable, actor] of view().knownActors) {
            const model = actor.model;
            if (!model || failedModels.has(model)) continue;
            const loading = "spotPayloads" in model ? model.meshGeneration !== model.modelGeneration && model.ready : "pool" in model ? !model.pool && model.ensurePool?.() : null;
            if (!loading) continue;
            try {
                await loading;
            } catch (error) {
                failedModels.add(model);
                flag("assets", `${nameOf(renderable)}: model failed to load`, error.message);
            }
        }
    };

    // ---- projectiles, ground graphics and when hits land ----

    /** Frames something has to be in the air before never having been drawn counts: a spotanim starts a frame or two late. */
    const MIN_FRAMES = 4;
    /** How much sooner than the drawn landing a hit may show, in ticks: the game itself rounds a flight down to whole ticks, a fifth of a second is not seen. */
    const EARLY = 0.34;
    const flights = new Map();
    const graphics = new Map();
    const hits = [];
    const spotName = (graphic) => {
        const visuals = graphic.projectile.options.visuals;
        return visuals.spotAnim ? `spotanim ${visuals.spotAnim.id}` : visuals.model || visuals.models ? "model projectile" : `${graphic.projectile.attackStyle || "plain"} projectile`;
    };

    /** Who threw a projectile that starts from a bare point in front of its thrower: the npc standing there. */
    const thrower = (from) => {
        if (!from?.location || from === player() || region().mobs.includes(from)) return from;
        const off = (mob) => Math.hypot(centre(mob).x - from.location.x - 0.5, centre(mob).y - from.location.y + 0.5) - mob.size / 2;
        const near = region().mobs.filter((mob) => !mob.isDying() && mob.canBeAttacked?.() && off(mob) < 2).sort((a, b) => off(a) - off(b));
        return near[0] ?? from;
    };

    function followProjectiles() {
        for (const graphic of region().projectileGraphics) {
            if (graphic.projectile.options.visuals.hidden || flights.has(graphic)) continue;
            const from = thrower(graphic.projectile.from);
            if (from === graphic.projectile.to) continue; // poison and the like: a hit with no flight
            const melee = graphic.projectile.isMeleeStyle?.() && !graphic.projectile.options.visuals.spotAnim && !graphic.projectile.options.visuals.model;
            if (melee || graphic.projectile.attackStyle === "typeless" || !graphic.projectile.attackStyle) continue;
            flights.set(graphic, { tick: facts.ticks, from, to: graphic.projectile.to, name: `${nameOf(from)}: ${spotName(graphic)}`, inAir: 0, seen: 0, lands: facts.ticks + graphic.endCycle / CYCLES_PER_TICK, own: graphic.projectile.weapon ? graphic.projectile : null });
            facts.projectiles++;
        }
        for (const entity of region().entities) if (entity.spotAnimId !== undefined && !graphics.has(entity)) {
            graphics.set(entity, { seen: 0, frames: 0, delay: entity.options?.delay ?? 0 });
            facts.graphics++;
        }
    }

    /** What is in the air already was not watched from its start (the clock check draws nothing): leave it out. */
    function forgetFlights() {
        for (const flight of flights.values()) flight.done = true;
        for (const graphic of graphics.values()) graphic.done = true;
    }

    function watchFrame() {
        for (const [graphic, flight] of flights) {
            if (flight.done) continue;
            if (graphic.visible()) {
                flight.inAir++;
                const shown = drawn(modelOf(graphic));
                if (shown !== false) flight.seen++;
                const at = graphic.getPerceivedLocation(0);
                const ground = region().groundHeight(at.x, at.y);
                if (![at.x, at.y, at.z].every(Number.isFinite)) flag("projectiles", `${flight.name} flies nowhere (position is not a number)`);
                else if (at.z < ground - 1.5) flag("projectiles", `${flight.name} flies under the floor`, `${(ground - at.z).toFixed(1)} tiles down`);
            } else if (graphic.shouldDestroy()) {
                flight.done = true;
                if (flight.inAir >= MIN_FRAMES && flight.seen === 0) flag("projectiles", `${flight.name} is never drawn`, `${flight.inAir} frames in the air`);
            }
        }
        for (const [entity, seen] of graphics) {
            if (seen.done) continue;
            const shown = drawn(modelOf(entity));
            if (shown) seen.seen++;
            seen.frames++;
            if (entity.shouldDestroy() || !region().entities.includes(entity)) {
                seen.done = true;
                if (seen.seen === 0 && seen.frames * FRAME_MS > seen.delay * 20 + 100) flag("projectiles", `ground graphic: spotanim ${entity.spotAnimId} is never drawn`);
            }
        }
    }

    /** Pairs each hit with what was drawn for it: the same shot, or the one its attacker threw that tick. */
    function timeHit(hit) {
        const same = [...flights.values()].filter((flight) => (flight.own ? flight.own === hit.projectile : flight.from === hit.from && flight.tick === hit.thrown && flight.to === hit.to));
        if (!same.length) return;
        const offs = same.map((flight) => hit.lands - flight.lands);
        const off = offs.reduce((best, next) => (Math.abs(next) < Math.abs(best) ? next : best));
        facts.timedHits++;
        const detail = `${off > 0 ? "+" : ""}${off.toFixed(2)} ticks from the drawn landing`;
        // A flight of under a tick is rounded down to none, in the game too: it hits as it leaves (Jad's fire next to him).
        const atOnce = hit.lands === hit.thrown && same.every((flight) => flight.lands - flight.tick < 1);
        if (off < -EARLY && !atOnce) flag("timing", `${same[0].name} hits before it arrives`, detail);
        else if (off > 1.1) flag("timing", `${same[0].name} hits long after it arrives`, detail);
    }

    // ---- npcs ----

    const npcTruth = window.__cacheTruth?.npcs ?? {};
    const mapLocs = window.__cacheTruth?.locs ?? {};
    const swings = new Map();
    const checkedNpcs = new Set();
    const facedLocs = new Set();
    const unseen = new Map();

    function hookAttacks() {
        const target = player();
        if (target.__audited) return;
        target.__audited = true;
        const add = target.addProjectile.bind(target);
        target.addProjectile = (projectile) => {
            const from = projectile.from;
            if (from && from !== target && from.mobName && !["poison", "venom", "recoil", "heal"].includes(projectile.attackStyle)) {
                hits.push({ projectile, from, to: target, thrown: facts.ticks, facing: true });
            }
            return add(projectile);
        };
    }

    /** One tick after an attack its attacker has had time to turn (a half circle at the default speed). */
    function checkFacing(mob) {
        const truth = npcTruth[modelOf(mob)?.reference?.definitionId];
        if (truth?.turn === 0 || mob.isDying()) return;
        const a = centre(mob);
        const b = centre(player());
        if (Math.hypot(b.x - a.x, b.y - a.y) < mob.size / 2 + 0.4) return;
        const wanted = -Math.atan2(b.y - a.y, b.x - a.x);
        const gap = angleGap(mob.getPerceivedRotation(0), wanted);
        const name = nameOf(mob);
        const tally = swings.get(name) ?? { swings: 0, off: 0, worst: 0 };
        tally.swings++;
        if (gap > Math.PI / 3) tally.off++;
        tally.worst = Math.max(tally.worst, gap);
        swings.set(name, tally);
    }

    /** Some npcs are see-through in the cache itself: a shape to click on over a part of the map (Hueycoatl's body, Vasa's crystals). */
    const seeThrough = (model) => !!model?.root?.visible && model.root.children.some((child) => child.isMesh && child.visible && triangles(child.geometry) > 0);

    let present = [new Map(), new Map()];
    /** Something that is there, gone for a single tick and there again: a room that removes its things and adds new ones, which show a tick late. */
    function checkBlinks() {
        const now = new Map(region().mobs.map((mob) => [`${nameOf(mob)}@${mob.location.x},${mob.location.y}`, mob]));
        const [before, gap] = present;
        const near = (name, { x, y }) => [...gap.values()].some((mob) => nameOf(mob) === name && Math.max(Math.abs(mob.location.x - x), Math.abs(mob.location.y - y)) <= 2);
        for (const [key, mob] of now) if (before.has(key) && !gap.has(key) && !near(nameOf(mob), mob.location)) flag("drawn", `${nameOf(mob)} blinks: gone for one tick, then back`, `at ${mob.location.x},${63 - mob.location.y}`);
        present = [gap, now];
    }

    const onTop = new Map();
    /** Ticks in a row an npc bigger than a tile may cover you: the game shuffles it off within a few, or it can't attack. */
    const MAX_ON_TOP = 8;

    function checkUnits() {
        const floor = region();
        const you = player().location;
        for (const mob of floor.mobs) {
            const name = nameOf(mob);
            const { x, y } = mob.location;
            const covers = mob.size > 1 && mob.canBeAttacked?.() && !mob.isDying() && mob.aggro === player() && you.x >= x && you.x < x + mob.size && you.y <= y && you.y > y - mob.size;
            onTop.set(mob, covers ? (onTop.get(mob) ?? 0) + 1 : 0);
            if (onTop.get(mob) === MAX_ON_TOP) flag("state", `${name} stays standing on top of you`, `${MAX_ON_TOP} ticks and more`);
            if (!Number.isFinite(x) || !Number.isFinite(y)) flag("state", `${name} stands nowhere (position is not a number)`);
            else if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) flag("state", `${name} is outside the map`, `${x},${y}`);
            const hp = mob.currentStats?.hitpoint;
            if (hp !== undefined && !Number.isFinite(hp)) flag("state", `${name}'s hitpoints are not a number`);
            else if (hp > mob.stats.hitpoint && mob.canBeAttacked?.()) flag("state", `${name} has more hitpoints than its maximum`, `${hp} of ${mob.stats.hitpoint}`);

            const model = modelOf(mob);
            const usable = mob.canBeAttacked?.() && !mob.isDying() && mob.visible(0);
            const shown = drawn(model);
            const blank = usable && shown === false && !seeThrough(model) ? (unseen.get(mob) ?? 0) + 1 : 0;
            unseen.set(mob, blank);
            if (blank === 3) flag("drawn", `${name} can be attacked but isn't drawn`, `at ${x},${63 - y}`);

            const id = model?.reference?.kind === "npc" ? model.reference.definitionId : null;
            const truth = id === null ? null : npcTruth[id];
            if (!truth || checkedNpcs.has(id)) continue;
            checkedNpcs.add(id);
            facts.npcs.add(name);
            if (mob.canBeAttacked?.() && truth.size !== mob.size) flag("cache", `${name} is ${mob.size}x${mob.size}, its npc (${id}) is ${truth.size}x${truth.size}`);
            const turn = (truth.turn * TAU) / 2048;
            if (mob.canBeAttacked?.() && Math.abs(mob.turnRate - turn) > 1e-6) flag("cache", `${name} turns at ${Math.round((mob.turnRate * 2048) / TAU)}, its npc (${id}) at ${truth.turn}`);
        }
        checkBlinks();
        checkLocs();
    }

    /** A map object a sim draws itself has to stand the way the map's own copy does. */
    function checkLocs() {
        const room = region().groundRoom;
        const placed = mapLocs[room];
        for (const [renderable, actor] of view().knownActors) {
            const asset = actor.model?.reference?.kind === "asset" ? /^loc-(\d+)$/.exec(actor.model.reference.assetId) : null;
            if (!asset || !actor.model.root.parent) continue;
            const { x, y } = renderable.location ?? {};
            const key = `${room}:${asset[1]}:${x},${y}`;
            if (facedLocs.has(key)) continue;
            facedLocs.add(key);
            const copies = placed?.[`${asset[1]}:${x},${63 - y}`];
            if (!copies) continue;
            facts.locsFaced++;
            const yaw = actor.model.root.rotation.y;
            const right = copies.some(([type, ori]) => angleGap(yaw, -(ori * Math.PI) / 2 - (type === 11 ? Math.PI / 4 : 0)) < 0.02);
            if (!right) flag("facing", `${nameOf(renderable)} (loc ${asset[1]}) is turned the wrong way`, `at ${x},${63 - y}: drawn at ${Math.round((yaw * 180) / Math.PI)} degrees, map orientation ${copies.map((c) => c[1]).join("/")}`);
        }
    }

    const hookedModels = new WeakSet();
    /** An animation or attached graphic the model doesn't have plays as nothing at all, without an error. */
    function hookModels() {
        for (const [renderable, actor] of view().knownActors) {
            const model = actor.model;
            if (!model || !("spotPayloads" in model) || hookedModels.has(model)) continue;
            hookedModels.add(model);
            const change = model.animationChanged.bind(model);
            model.animationChanged = (id, blend) => {
                if (model.meshGeneration === model.modelGeneration && !model.animations[String(model.poseMap[String(id)] ?? id)]) flag("assets", `${nameOf(renderable)} plays animation ${id}, which its model doesn't have`);
                return change(id, blend);
            };
            const spots = model.setActiveSpotAnims.bind(model);
            model.setActiveSpotAnims = (list) => {
                if (model.meshGeneration === model.modelGeneration) for (const spot of list) if (!model.spotPayloads.has(spot.id)) flag("assets", `${nameOf(renderable)} shows spotanim ${spot.id}, which isn't in the asset bundle`);
                return spots(list);
            };
        }
    }

    // ---- painting ----

    // Software rendering takes most of a frame, and nothing here reads pixels: frames only place everything (what the
    // checks look at), and one in a while is painted for real so that a crash or shader error in it still shows.
    const PAINT_EVERY = 60;
    let frame = 0;
    const paint3d = view().render.bind(view());
    const paint = viewport().draw.bind(viewport());
    view().render = () => {};
    viewport().draw = (w) => {
        if (frame++ % PAINT_EVERY === 0) {
            paint3d();
            return paint(w);
        }
        view().draw3dScene(w, region());
        view().scene.updateMatrixWorld();
    };

    // ---- ticks ----

    const tickRegion = world.tickRegion.bind(world);
    world.tickRegion = (at) => {
        const started = clock.realNow();
        hookAttacks();
        for (const hit of hits) if (hit.facing && facts.ticks > hit.thrown) {
            hit.facing = false;
            if (region().mobs.includes(hit.from)) checkFacing(hit.from);
        }
        tickRegion(at);
        facts.ticks++;
        // What was thrown this tick carries this tick's number: a hit [n] ticks later reads n on the same count.
        for (const hit of hits) if (hit.thrown === facts.ticks - 1 && !hit.numbered) {
            hit.numbered = true;
            hit.thrown = facts.ticks;
        }
        followProjectiles();
        for (const mob of [player(), ...region().mobs]) for (const projectile of mob.incomingProjectiles ?? []) if (projectile.remainingDelay === 0 && !projectile.__landed) {
            projectile.__landed = true;
            if (mob === player()) facts.taken++;
            else if (projectile.from === player()) facts.dealt++;
            const thrown = hits.find((hit) => hit.projectile === projectile);
            timeHit({ projectile, from: projectile.from, to: mob, thrown: thrown?.thrown, lands: facts.ticks });
        }
        const cost = clock.realNow() - started;
        if (facts.ticks > 5) facts.slowestTickMs = Math.max(facts.slowestTickMs, cost);
    };

    /** Plays [ticks] game ticks on the check's clock; [each] runs after every one and may end it early by returning true. */
    async function play(ticks, each) {
        const until = facts.ticks + ticks;
        let last = facts.ticks;
        let frames = 0;
        while (facts.ticks < until) {
            clock.frame(FRAME_MS);
            if (world.isPaused) return;
            if (++frames > ticks * 40 + 200) return flag("ticks", "the fight stopped ticking");
            await settle();
            hookModels();
            watchFrame();
            if (facts.ticks === last) continue;
            last = facts.ticks;
            if (world.getReadyTimer <= 0) checkUnits();
            await macrotask();
            if (each && (await each())) return;
        }
    }

    // ---- the clock itself ----

    /** Runs the game's loop over frames with hitches in them: ticks must stay 600 ms apart and make up lost time. */
    async function checkClock() {
        if (D.Settings.tickMs !== TICK_MS) flag("ticks", `a tick is ${D.Settings.tickMs} ms, not ${TICK_MS}`);
        const at = [];
        const draw = viewport().draw;
        viewport().draw = () => {};
        const tick = world.tickWorld.bind(world);
        world.tickWorld = (n) => {
            at.push(clock.now);
            return tick(n);
        };
        const cycles = () => world.clientTickCounter;
        const run = (ms, hitches = []) => {
            const end = clock.now + ms;
            let next = clock.now + 1000;
            let i = 0;
            while (clock.now < end) {
                if (hitches.length && clock.now >= next) {
                    clock.frame(hitches[i++ % hitches.length]);
                    next = clock.now + 2300;
                } else clock.frame(1000 / 60);
            }
        };
        const gaps = () => at.slice(1).map((time, i) => time - at[i]);
        run(4000);

        at.length = 0;
        const smoothStart = cycles();
        const smoothFrom = clock.now;
        run(9000);
        const smooth = gaps();
        const off = smooth.filter((gap) => Math.abs(gap - TICK_MS) > 20);
        if (off.length) flag("ticks", "ticks are uneven on a smooth screen", `${Math.round(Math.min(...off))}-${Math.round(Math.max(...off))} ms`);
        const rate = ((cycles() - smoothStart) / (clock.now - smoothFrom)) * 1000;
        if (Math.abs(rate - 50) > 1.5) flag("ticks", "animations and movement run at the wrong speed", `${rate.toFixed(1)} client cycles a second, not 50`);

        at.length = 0;
        const hitches = [150, 350, 700];
        run(20000, hitches);
        const rough = gaps();
        const mean = (at[at.length - 1] - at[0]) / rough.length;
        if (mean > TICK_MS * 1.04) flag("ticks", "the fight falls behind after slow frames", `${Math.round(mean)} ms a tick on average`);
        if (Math.min(...rough) < TICK_MS / 2) flag("ticks", "ticks bunch up after a slow frame", `${Math.round(Math.min(...rough))} ms apart`);
        world.tickWorld = tick;
        viewport().draw = draw;
        forgetFlights();
        await macrotask();
        await settle();
    }

    // ---- mouse ----

    /** Points the camera at [spot] (tile coordinates) from [yaw]; the returned function puts everything back. */
    function aim(spot, yaw, pitch = -0.8, zoom = 11) {
        const v = view();
        const old = { yaw: v.yaw.rotation.y, pitch: v.pitch.rotation.x, z: v.camera.position.z };
        v.updateCamera = function () {
            this.yaw.rotation.y = yaw;
            this.pitch.rotation.x = pitch;
            this.camera.position.z = zoom;
        };
        v.applyCameraFocalPosition = function () {
            this.pivot.position.set(spot.x, region().groundHeight(spot.x, spot.y), spot.y);
        };
        v.draw3dScene(world, region());
        return () => {
            delete v.updateCamera;
            delete v.applyCameraFocalPosition;
            v.yaw.rotation.y = old.yaw;
            v.pitch.rotation.x = old.pitch;
            v.camera.position.z = old.z;
            v.draw3dScene(world, region());
        };
    }

    const pick = (x, y) => view().translateClick(x, y, world, viewport());

    /** Whether a click on [found], front to back, reaches [mob]: an npc to fight that stands on the same tile hides it, but its right-click menu has to list it. */
    const reaches = (found, mob) => {
        const front = found?.[0];
        if (front === mob) return true;
        if (!front?.canBeAttacked?.() || !found.includes(mob)) return false;
        const { x, y } = front.location;
        return mob.location.x >= x && mob.location.x < x + front.size && mob.location.y <= y && mob.location.y > y - front.size;
    };

    /** Whether some point on [mob]'s body lets the mouse reach that mob, from any of four sides. */
    function canClick(mob) {
        const middle = centre(mob);
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const back = aim(middle, yaw, -0.8, Math.max(9, Math.min(20, 6 + mob.size * 2)));
            try {
                const box = view().projectedClickboxes.get(mob)?.bounds;
                const { width, height } = view().canvasDimensions;
                const area = box ?? { minX: width / 2 - 60, maxX: width / 2 + 60, minY: height / 2 - 120, maxY: height / 2 + 30 };
                const steps = 8;
                for (let i = 0; i <= steps; i++)
                    for (let j = 0; j <= steps; j++) {
                        const x = area.minX + ((area.maxX - area.minX) * i) / steps;
                        const y = area.minY + ((area.maxY - area.minY) * j) / steps;
                        if (x < 0 || y < 0 || x >= width || y >= height) continue;
                        if (reaches(pick(x, y)?.mobs, mob)) return true;
                    }
            } finally {
                back();
            }
        }
        return false;
    }

    const optionsOf = (mob) => {
        try {
            return (mob.contextActions(region(), mob.location.x, mob.location.y) ?? []).map((action) => ({ text: action.text.map((part) => part.text).join("").trim(), act: action.action }));
        } catch (error) {
            flag("clicks", `${nameOf(mob)}: its options crash`, error.message);
            return [];
        }
    };
    const triedClicks = new Set();
    /** Each kind of thing with an option, the first time it shows up. */
    async function checkClickable() {
        for (const mob of [...region().mobs]) {
            if (mob.isDying() || !mob.visible(0)) continue;
            const options = optionsOf(mob);
            if (!options.length) continue;
            const key = `${nameOf(mob)}|${options[0].text}`;
            if (triedClicks.has(key)) continue;
            triedClicks.add(key);
            facts.clicked++;
            if (!canClick(mob)) flag("clicks", `"${options[0].text}" can't be clicked`, `at ${mob.location.x},${63 - mob.location.y}`);
        }
    }

    /** The tile under the mouse is the tile the game walks to, on slopes and steps too. */
    function checkTiles() {
        const at = player().location;
        const terrain = [];
        view().scene.traverseVisible((object) => object.userData.terrain && terrain.push(object));
        const Vector = view().camera.position.constructor;
        const Raycaster = view().raycaster.constructor;
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const back = aim({ x: at.x + 0.5, y: at.y - 0.5 }, yaw, -0.9);
            try {
                const { width, height } = view().canvasDimensions;
                const eye = view().camera.getWorldPosition(new Vector());
                for (let dx = -6; dx <= 6; dx += 2)
                    for (let dy = -6; dy <= 6; dy += 2) {
                        const tile = { x: at.x + dx, y: at.y + dy };
                        if (region().isMapBlocked?.(tile.x, tile.y, 1)) continue;
                        const x = tile.x + 0.4;
                        const z = tile.y - 0.5;
                        const spot = new Vector(x, region().groundHeight(x, z) - 0.5, z);
                        const screen = spot.clone().project(view().camera);
                        if (screen.z > 1 || Math.abs(screen.x) > 0.95 || Math.abs(screen.y) > 0.95) continue;
                        const first = new Raycaster(eye, spot.clone().sub(eye).normalize()).intersectObjects(terrain, false)[0];
                        if (first && Math.abs(first.distance - eye.distanceTo(spot)) > 0.35) continue;
                        const got = pick(((screen.x + 1) / 2) * width, ((1 - screen.y) / 2) * height)?.location;
                        facts.tiles++;
                        if (!got || Math.floor(got.x) !== tile.x || Math.floor(got.y) !== tile.y) flag("clicks", "clicking the floor picks another tile", `${tile.x},${63 - tile.y} gave ${got ? `${Math.floor(got.x)},${63 - Math.floor(got.y)}` : "nothing"}`);
                    }
            } finally {
                back();
            }
        }
    }

    const standStill = () => {
        const p = player();
        p.interruptCombat();
        p.autoRetaliate = false;
    };

    /** Drops an item, walks off, finds it under the mouse and picks it up again. */
    async function checkPickup() {
        // Practice starts move the player to their phase a few ticks after a restart.
        await play(6);
        const p = player();
        standStill();
        const item = p.inventory.find((held) => held?.contextActions?.(p).some((option) => option.text[0].text.trim() === "Drop"));
        if (!item) return;
        const drop = item.contextActions(p).find((option) => option.text[0].text.trim() === "Drop");
        drop.action();
        await play(2);
        const lying = () => region().groundItemsAtLocation(item.groundLocation?.x, item.groundLocation?.y)?.includes(item);
        if (p.inventory.includes(item)) return flag("pickup", "Drop does nothing", item.itemName);
        if (!lying()) return flag("pickup", "a dropped item vanishes", item.itemName);
        const spot = item.groundLocation;
        const back = aim({ x: spot.x + 0.5, y: spot.y - 0.5 }, 0);
        const sprite = view().groundItemSprites?.get(item);
        let under = false;
        if (sprite) {
            const { width, height } = view().canvasDimensions;
            const at = sprite.position.clone();
            at.y += 0.15;
            at.project(view().camera);
            under = !!pick(((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height)?.groundItems?.includes(item);
        }
        back();
        if (!sprite) flag("pickup", "a dropped item isn't drawn", item.itemName);
        else if (!under) flag("pickup", "a dropped item can't be clicked", item.itemName);
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
            if (region().isMapBlocked?.(spot.x + dx, spot.y + dy, 1)) continue;
            p.moveTo(spot.x + dx, spot.y + dy);
            break;
        }
        await play(3);
        standStill();
        // Clicked again each tick: a stun or a knockback in the middle of the fight drops the walk.
        await play(12, () => {
            if (p.inventory.includes(item)) return true;
            p.setSeekingItem(item);
            return false;
        });
        const buried = region().isMapBlocked?.(spot.x, spot.y, 1); // a boulder fell on it
        if (!p.inventory.includes(item) && !buried) flag("pickup", "a dropped item can't be picked up again", item.itemName);
    }

    /** Uses each kind of object once: the player has to be able to walk up to it and do it. */
    async function checkOptions(limit = 12) {
        const tried = new Set();
        const runners = () => Object.values(region().controller ?? {}).filter((value) => value && typeof value.start === "function" && typeof value.cancel === "function" && "busy" in value);
        if (!runners().length) return;
        for (let n = 0; n < limit; n++) {
            const p = player();
            const gap = (mob) => Math.max(Math.abs(mob.location.x - p.location.x), Math.abs(mob.location.y - p.location.y));
            const next = region()
                .mobs.filter((mob) => !mob.canBeAttacked?.() && !mob.isDying() && mob.visible(0))
                .sort((a, b) => gap(a) - gap(b))
                .map((mob) => ({ mob, option: optionsOf(mob)[0] }))
                .find(({ option }) => option && !tried.has(option.text));
            if (!next) return;
            tried.add(next.option.text);
            standStill();
            let started = false;
            let done = false;
            const undo = runners().map((runner) => {
                const start = runner.start;
                runner.start = function (...args) {
                    started = true;
                    const wrap = (act) => (...a) => {
                        done = true;
                        return act(...a);
                    };
                    if (typeof args[1] === "function") args[1] = wrap(args[1]);
                    else if (args[0]?.act) args[0] = { ...args[0], act: wrap(args[0].act) };
                    return start.apply(this, args);
                };
                return () => {
                    if (Object.prototype.hasOwnProperty.call(runner, "start")) delete runner.start;
                };
            });
            next.option.act();
            await play(60, () => {
                standStill();
                return done || !started || !runners().some((runner) => runner.busy);
            });
            undo.forEach((put) => put());
            if (!started) continue;
            facts.used++;
            if (!done) flag("clicks", `"${next.option.text}" does nothing: the player never gets to it`, `at ${next.mob.location.x},${63 - next.mob.location.y}`);
            runners().forEach((runner) => runner.cancel());
        }
    }

    // ---- the fight ----

    /** A simple player: attacks the nearest thing it can, from wherever it ends up. Invincible, so the fight goes on. */
    function fightOn() {
        const p = player();
        if (p.isDying?.()) return;
        const gap = (mob) => Math.max(Math.abs(mob.location.x - p.location.x), Math.abs(mob.location.y - p.location.y));
        const open = region().mobs.filter((mob) => mob.canBeAttacked?.() && !mob.isDying() && mob.currentStats.hitpoint > 0);
        if (open.length && !open.includes(p.aggro)) p.setAggro(open.sort((a, b) => gap(a) - gap(b))[0]);
        idle = open.length ? 0 : idle + 1;
        if (idle % 5 !== 4) return;
        // Nothing to fight yet: take what the sim offers, use what starts it, else walk up to the biggest thing around.
        const offer = document.querySelector(".colo-modifier");
        if (offer) return offer.click();
        const wake = region()
            .mobs.map((mob) => optionsOf(mob)[0])
            .find((option) => option && /^(Poke|Wake|Disturb|Start|Begin|Challenge|Awaken|Ring|Light)\b/i.test(option.text));
        if (wake) return wake.act();
        const boss = region().mobs.filter((mob) => mob.size >= 3 && !mob.isDying() && !optionsOf(mob).length).sort((a, b) => gap(a) - gap(b))[0];
        if (boss) p.moveTo(boss.location.x + (boss.size >> 1), boss.location.y + 1);
    }
    let idle = 0;

    /** [quiet]: a puzzle room, where a simple player has nothing to hit. */
    async function fight(ticks, quiet) {
        await play(ticks, async () => {
            fightOn();
            if (facts.ticks % 25 === 3) await checkClickable();
        });
        if (!quiet && !facts.dealt) flag("fight", "no attack of yours ever landed: nothing about this fight was checked");
        if (!quiet && !facts.taken) flag("fight", "nothing ever attacked you");
    }

    async function restart() {
        const before = region().mobs.length + region().newMobs.length;
        // How long the page took to load is in the clock and the dice: start both afresh, or no two runs are the same.
        clock.roll(window.__seed ?? 1);
        world.tickTimer = clock.now;
        world.nextTickTimer = clock.now + TICK_MS;
        world.clientTickTimer = clock.now;
        world.clientTickAccumulator = 0;
        D.Trainer.reset();
        forgetFlights();
        present = [new Map(), new Map()];
        world.getReadyTimer = 0;
        const empty = () => region().mobs.length + region().newMobs.length === 0;
        await play(4);
        // Some bosses take a while to come out (Araxxor's web).
        if (before > 0) await play(20, () => fightOn() || !empty());
        const p = player();
        if (p.isDying?.() || p.currentStats.hitpoint <= 0) flag("restart", "the player is still dead after a restart");
        if (before > 0 && empty()) flag("restart", "the room is empty after a restart");
    }

    /** Dies for real and checks that the death screen comes up; Try again is pressed by the runner. */
    async function die() {
        const p = player();
        D.practice.invincible = false;
        p.currentStats.hitpoint = 0;
        p.detectDeath();
        await play(8).catch((error) => flag("restart", "dying crashes the page", error.message));
    }

    /** Opens one of the game's own tabs (null: none) and paints it for real; returns where its middle is on the page. */
    function openTab(name) {
        const panel = D.ControlPanelController.controller;
        const shown = D.ControlPanelController.controls[name ?? "PRAYER"];
        panel.selectedControl = name ? shown : null;
        paint(world);
        const box = viewport().canvas.getBoundingClientRect();
        const at = panel.controlPosition(shown);
        const scale = D.Settings.controlPanelScale;
        return { x: box.x + at.x + 102 * scale, y: box.y + at.y + 137 * scale };
    }
    const tabNames = () => Object.keys(D.ControlPanelController.controls);
    const openTabName = () => tabNames().find((name) => D.ControlPanelController.controls[name] === D.ControlPanelController.controller.selectedControl) ?? null;
    const unarm = () => player().equipment.weapon?.unequip(player());

    function summary() {
        for (const [name, { swings: n, off, worst }] of swings) if (n >= 5 && off / n > 0.5) flag("facing", `${name} attacks without facing you`, `${off} of ${n} attacks, up to ${Math.round((worst * 180) / Math.PI)} degrees off`);
        swings.clear();
        for (const error of clock.errors.splice(0)) flag("errors", `crash in the game loop: ${error.split("\n")[0]}`, error.split("\n")[1]?.trim());
        return { problems: [...problems.values()], facts: { ...facts, npcs: facts.npcs.size } };
    }

    window.__audit = { openTab, openTabName, tabNames, unarm, play, fight, checkClock, checkClickable, checkTiles, checkPickup, checkOptions, restart, die, settle, summary, flag, facts, fightOn, canClick };
})();
