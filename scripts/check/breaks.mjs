// Old bugs, put back into a running page one at a time (npm run check -- --selftest): the check has to find each one,
// or it has stopped guarding against it. [finds] and [says] are the check and the words that have to come up.
export const BREAKS = [
    {
        name: "a late frame pushes every later tick back",
        scene: "zulrah",
        finds: "ticks", says: /falls behind after slow frames/,
        // The schedule before patches/osrs-sdk-ticks.patch made up lost time: the next tick is a full tick after a late one.
        apply: () => {
            const { world } = window.simDebug.trainer;
            const tick = world.tickWorld.bind(world);
            world.tickWorld = (n) => {
                if (performance.now() - world.nextTickTimer > 100 - 600) world.nextTickTimer = performance.now() + 600;
                return tick(n);
            };
        },
    },
    {
        name: "a boss never turns to its target",
        scene: "graardor",
        finds: "facing", says: /General Graardor attacks without facing you/,
        apply: () => {
            const watch = () => window.simDebug.Trainer.player.region.mobs.forEach((mob) => (mob.getPerceivedRotation = () => Math.PI / 2));
            setInterval(watch, 5);
        },
    },
    {
        name: "map objects are drawn a quarter turn off",
        scene: "toa:scabaras",
        finds: "facing", says: /is turned the wrong way/,
        apply: () => {
            const view = window.simDebug.Viewport.viewport.delegate;
            const draw = view.draw3dScene.bind(view);
            view.draw3dScene = (world, region) => {
                draw(world, region);
                for (const { model } of view.knownActors.values()) if (model?.reference?.kind === "asset") model.root.rotation.y += Math.PI / 2;
            };
        },
    },
    {
        name: "npc hits land before their projectile",
        scene: "zulrah",
        finds: "timing", says: /hits before it arrives/,
        apply: () => {
            // On the class: a restart makes a new player.
            const player = window.simDebug.Trainer.player;
            let owner = player;
            while (!Object.prototype.hasOwnProperty.call(owner, "addProjectile") || owner === player) owner = Object.getPrototypeOf(owner);
            const add = owner.addProjectile;
            owner.addProjectile = function (projectile) {
                if (this.isPlayer && projectile.remainingDelay > 2) projectile.remainingDelay -= 1;
                return add.call(this, projectile);
            };
        },
    },
    {
        name: "projectiles are invisible",
        scene: "zulrah",
        finds: "projectiles", says: /^Zulrah.*is never drawn/,
        apply: () => {
            const view = window.simDebug.Viewport.viewport.delegate;
            const draw = view.draw3dScene.bind(view);
            view.draw3dScene = (world, region) => {
                draw(world, region);
                for (const [renderable, { model }] of view.knownActors) if (renderable.projectile && model?.root) model.root.visible = false;
            };
        },
    },
    {
        name: "an object with an option can't be clicked",
        scene: "toa:scabaras",
        finds: "clicks", says: /can't be clicked/,
        // The objects lose their model, as the Path of Scabaras' barriers had none: the map still shows them, no click finds them.
        apply: () => {
            const thing = window.simDebug.Trainer.player.region.mobs.find((mob) => !mob.canBeAttacked() && mob.spec?.use);
            Object.getPrototypeOf(thing).create3dModel = () => null;
        },
    },
    {
        name: "dropped items can't be picked up",
        scene: "zulrah",
        finds: "pickup", says: /a dropped item can't be clicked/,
        apply: () => {
            const view = window.simDebug.Viewport.viewport.delegate;
            const pick = view.translateClick.bind(view);
            view.translateClick = (...at) => {
                const hit = pick(...at);
                return hit && { ...hit, groundItems: [] };
            };
        },
    },
    { name: "a model file is missing", scene: "zulrah", finds: "assets", says: /missing file/, missing: true },
    {
        name: "the game loop crashes",
        scene: "zulrah",
        finds: "errors", says: /crash in the game loop/,
        apply: () => {
            const { trainer } = window.simDebug;
            const tick = trainer.world.tickWorld.bind(trainer.world);
            let n = 0;
            trainer.world.tickWorld = (count) => {
                tick(count);
                if (++n === 30) throw new Error("put back by the self-test");
            };
        },
    },
    {
        name: "something invisible lies over the buttons",
        scene: "zulrah",
        finds: "ui", says: /covered by/,
        apply: () => {
            const sheet = document.createElement("div");
            sheet.style.cssText = "position:fixed;inset:0 0 0 60%;z-index:99999";
            document.body.append(sheet);
        },
    },
    {
        name: "a toggle doesn't show that it is on",
        scene: "zulrah",
        finds: "ui", says: /looks the same on and off/,
        apply: () => {
            const style = document.createElement("style");
            style.textContent = ".choice-button *, .choice-button { color: #fff !important; background: none !important; border-image: none !important; box-shadow: none !important; opacity: 1 !important; filter: none !important }";
            document.head.append(style);
        },
    },
];
