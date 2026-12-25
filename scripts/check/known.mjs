// Findings that were looked at and are fine, or are waiting on something: they print under "known" and don't fail the
// check. Give each a reason; one that no longer turns up is listed at the end of a full run so it can go.
/** @type {{ scene?: RegExp, check: string, what: RegExp, why: string }[]} */
export const KNOWN = [
    { check: "errors", what: /When using "avc1" for mp4 encoding/, why: "Chromium's word on the check resizing the window while the replay records" },
    { scene: /^source$/, check: "ticks", what: /src\/boss-kit\/hooks\.ts/, why: "a sidebar panel redrawing itself, not game time" },
    { scene: /^source$/, check: "ticks", what: /src\/bosses\/vardorvis\/VardorvisRegion\.ts.*performance\.now/, why: "when his leap was last drawn, as the engine times its own movement; the leap itself counts client cycles" },
    { scene: /^homescreen$/, check: "assets", what: /model-sprites\/room-.*(at|wave)=/, why: "waves and brothers have no picture; the page leaves it out" },
    { scene: /^kril$/, check: "timing", what: /^Balfrug Kreeyath/, why: "his damage lands as he casts (wiki: an abnormal projectile)" },
    { scene: /^cox/, check: "clicks", what: /^"Take Keystone crystal" does nothing/, why: "it lies across the tightrope" },
    { scene: /^cox/, check: "facing", what: /^Vasa Nistirio attacks without facing you/, why: "he throws his boulders on the walk to a crystal and faces where he is going" },
    { scene: /^toa:apmeken$/, check: "clicks", what: /^"Take (Hammers|Potions)" does nothing/, why: "they are behind the entrance barrier" },
    { scene: /^colosseum/, check: "timing", what: /^Shockwave Colossus: spotanim 2520 hits before/, why: "recorded fights: its hit comes up to a tick before the flight ends" },
    { scene: /^vardorvis/, check: "timing", what: /spotanim 2521 hits before/, why: "his melee swing lands a tick after it starts, while the head's shot launched with it is still in the air" },
    { scene: /^inferno/, check: "timing", what: /^JalTok-Jad: spotanim 451/, why: "his falling rock is drawn on past its hit so that it finishes breaking" },
];
