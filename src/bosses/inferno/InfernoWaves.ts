"use strict";

import { Random, Region, Player, Entity, Mob, Collision, UnitOptions, Location, Unit } from "osrs-sdk";

import { shuffle } from "lodash";
import { SPAWN_POINTS, WAVES } from "./waves";

import { JalMejRah } from "./mobs/JalMejRah";
import { JalAk } from "./mobs/JalAk";
import { JalZek } from "./mobs/JalZek";
import { JalImKot } from "./mobs/JalImKot";
import { JalNib } from "./mobs/JalNib";
import { JalXil } from "./mobs/JalXil";

export class InfernoWaves {
  static spawns = SPAWN_POINTS;
  static shuffle(array) {
    let currentIndex = array.length,
      randomIndex;

    // While there remain elements to shuffle...
    while (currentIndex != 0) {
      // Pick a remaining element...
      randomIndex = Math.floor((Random.get() || Math.random()) * currentIndex);
      currentIndex--;

      // And swap it with the current element.
      [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
    }

    return array;
  }

  static getRandomSpawns() {
    // Deep copy to prevent shared object references from corrupting the static array
    const originalSpawns = InfernoWaves.spawns.map(spawn => ({ x: spawn.x, y: spawn.y }));
    return InfernoWaves.shuffle(originalSpawns);
  }

  static spawn(region: Region, player: Player, randomPillar: Entity, spawns: Location[], wave: number) {
    const mobCounts = InfernoWaves.waves[wave - 1];
    let mobs: Mob[] = [];
    let i = 0;
    Array(mobCounts[5])
      .fill(0)
      .forEach(() => {
        const spawnLocation = spawns[i++];
        mobs.push(new JalZek(region, spawnLocation, { aggro: player }));
      });
    Array(mobCounts[4])
      .fill(0)
      .forEach(() => {
        const spawnLocation = spawns[i++];
        mobs.push(new JalXil(region, spawnLocation, { aggro: player }));
      });
    Array(mobCounts[3])
      .fill(0)
      .forEach(() => {
        const spawnLocation = spawns[i++];
        mobs.push(new JalImKot(region, spawnLocation, { aggro: player }));
      });
    Array(mobCounts[2])
      .fill(0)
      .forEach(() => {
        const spawnLocation = spawns[i++];
        mobs.push(new JalAk(region, spawnLocation, { aggro: player }));
      });
    Array(mobCounts[1])
      .fill(0)
      .forEach(() => {
        const spawnLocation = spawns[i++];
        mobs.push(new JalMejRah(region, spawnLocation, { aggro: player }));
      });

    mobs = mobs.concat(InfernoWaves.spawnNibblers(mobCounts[0], region, randomPillar));
    return mobs;
  }

  static spawnNibblers(n: number, region: Region, pillar: Entity) {
    const mobs: Mob[] = [];
    const nibblerSpawns = shuffle([
      { x: 8 + 11, y: 13 + 14 },
      { x: 9 + 11, y: 13 + 14 },
      { x: 10 + 11, y: 13 + 14 },
      { x: 8 + 11, y: 12 + 14 },
      { x: 9 + 11, y: 12 + 14 },
      { x: 10 + 11, y: 12 + 14 },
      { x: 8 + 11, y: 11 + 14 },
      { x: 9 + 11, y: 11 + 14 },
      { x: 10 + 11, y: 11 + 14 },
    ]);

    // Nibblers go for a pillar; with every pillar down they go for the player.
    const options: UnitOptions = { aggro: (pillar as unknown as Unit | undefined) ?? region.players[0] };

    Array(n)
      .fill(0)
      .forEach(() => mobs.push(new JalNib(region, nibblerSpawns.shift()!, options)));
    return mobs;
  }

  static waves = WAVES;
}
