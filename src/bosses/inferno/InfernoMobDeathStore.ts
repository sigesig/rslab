import { Mob, Region } from "osrs-sdk";

import { shuffle, remove } from "lodash";

export class InfernoMobDeathStore {
  static mobDeathStore = new InfernoMobDeathStore();
  static deadMobs: Mob[] = [];
  static npcDied(mob: Mob) {
    if (!mob.hasResurrected) {
      InfernoMobDeathStore.deadMobs.push(mob);
    }
  }

  /** A random fallen monster, once its body is gone. */
  static selectMobToResurect(region: Region) {
    const gone = InfernoMobDeathStore.deadMobs.filter((mob) => !region.hasUnit(mob));
    if (gone.length) {
      const mobToResurrect = shuffle(gone)[0];
      mobToResurrect.hasResurrected = true;
      remove(InfernoMobDeathStore.deadMobs, mobToResurrect);
      return mobToResurrect;
    }
    return null;
  }

  static clearDeadMobs() {
    InfernoMobDeathStore.deadMobs = [];
  }
}