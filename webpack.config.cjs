const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");
const webpack = require("webpack");

module.exports = (env, argv) => ({
    mode: argv.mode ?? "development",
    entry: "./src/index.ts",
    output: { filename: "main.js", path: path.resolve(__dirname, "dist"), publicPath: "" },
    devtool: "source-map",
    devServer: { contentBase: path.join(__dirname, "dist"), compress: true, port: 8000, host: "127.0.0.1" },
    resolve: {
        extensions: [".tsx", ".ts", ".js"],
        extensionAlias: { ".js": [".ts", ".tsx", ".js"] },
        alias: {
            react: path.resolve(__dirname, "node_modules/react"),
            "react-dom": path.resolve(__dirname, "node_modules/react-dom"),
            three: path.resolve(__dirname, "node_modules/three"),
        },
    },
    plugins: [
        new CopyPlugin({
            patterns: [
                { from: "public/osrs-assets", to: "osrs-assets", noErrorOnMissing: true },
                { from: "public/item-icons", to: "item-icons", noErrorOnMissing: true },
                { from: "index.html", to: "", context: "src/" },
                { from: "*.png", to: "", context: "node_modules/osrs-sdk/_bundles/", noErrorOnMissing: true },
                { from: "*.ogg", to: "", context: "node_modules/osrs-sdk/_bundles/", noErrorOnMissing: true },
            ],
        }),
        new webpack.DefinePlugin({
            __OSRS_CACHE_RENDER_MANIFEST_URL__: JSON.stringify(""),
            __OSRS_ASSET_BASE_URL__: JSON.stringify("./legacy-assets"),
        }),
    ],
    module: {
        rules: [
            { test: /\.tsx?$/, use: { loader: "ts-loader", options: { configFile: "tsconfig.app.json" } }, exclude: /node_modules/ },
            { test: /\.(png|svg|jpg|jpeg|gif|ogg|gltf|glb)$/i, type: "asset/resource" },
            { test: /\.html$/i, loader: "html-loader" },
        ],
    },
});
