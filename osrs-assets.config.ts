import { defineConfig } from "osrs-sdk-assets";
import { COX_ASSETS } from "./src/assets";

export default defineConfig({
    cache: { openrs2: 2499 },
    assets: COX_ASSETS,
    outDir: "./public/osrs-assets",
});
