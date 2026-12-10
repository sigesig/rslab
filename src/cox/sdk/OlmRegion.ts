import { CardinalDirection, InvisibleMovementBlocker, Player, Region, Settings, TileMarker } from "osrs-sdk";
import { randomSeed } from "../../core/rng";
import type { Loadout } from "osrs-sdk";
import { OLM_ARENA } from "../olm/olm";
import { OLM_ROOM_REGION } from "../../assets";
import { chat } from "../../app/chat";
import type { TileFrame } from "../../core/tilePacks";
import { toTrainer } from "./coords";
import { OlmController } from "./OlmController";
import { RegionScene } from "./RegionScene";
import { olmLoadout } from "./CoxLoadout";
import { applyRoomCollision } from "./mapCollision";

const START = { x: 33, z: OLM_ARENA.minZ + 1 };

/** The Great Olm's chamber, played solo. */
export class OlmRegion extends Region {
    controller: OlmController | null = null;
    seed = randomSeed();

    constructor(loadouts: Loadout[] = [olmLoadout]) {
        super(loadouts);
    }

    getName() {
        return "Chambers of Xeric: Great Olm";
    }

    readonly room = "olm";

    get tileFrame(): TileFrame {
        return { region: OLM_ROOM_REGION, planes: [0] };
    }

    get width() {
        return 64;
    }

    get height() {
        return 64;
    }

    get initialFacing() {
        return CardinalDirection.NORTH;
    }

    drawDefaultFloor() {
        return !Settings.use3dView;
    }

    initialiseRegion() {
        chat.clear();
        const player = new Player(this, toTrainer(START));
        this.addPlayer(player);
        applyRoomCollision(this, "olm");
        this.blockOutsideArena();
        if (Settings.use3dView) this.addEntity(new RegionScene(this, `region:${OLM_ROOM_REGION}`));
        const controller = new OlmController(this, player, this.seed);
        this.controller = controller;
        this.addEntity(controller);
        controller.start();
        if (new URLSearchParams(window.location.search).has("debug")) this.markArena();
        return { player };
    }

    private markArena() {
        const corners = [
            { x: OLM_ARENA.minX, z: OLM_ARENA.minZ, color: "#ff0000" },
            { x: OLM_ARENA.maxX, z: OLM_ARENA.minZ, color: "#00ff00" },
            { x: OLM_ARENA.minX, z: OLM_ARENA.maxZ, color: "#0000ff" },
            { x: OLM_ARENA.maxX, z: OLM_ARENA.maxZ, color: "#ffff00" },
        ];
        for (const c of corners) this.addEntity(new TileMarker(this, toTrainer(c), c.color, 1, false));
    }

    /** The raid seals both passages once the fight starts. */
    private blockOutsideArena() {
        for (let x = OLM_ARENA.minX - 1; x <= OLM_ARENA.maxX + 1; x++) {
            for (let z = OLM_ARENA.minZ - 1; z <= OLM_ARENA.maxZ + 1; z++) {
                const edge = x < OLM_ARENA.minX || x > OLM_ARENA.maxX || z < OLM_ARENA.minZ || z > OLM_ARENA.maxZ;
                if (edge) this.addEntity(new InvisibleMovementBlocker(this, toTrainer({ x, z })));
            }
        }
    }
}
