interface WebpackContext {
    <T = unknown>(request: string): T;
    keys(): string[];
}

interface ImportMeta {
    webpackContext(
        directory: string,
        options: { recursive?: boolean; regExp?: RegExp; mode?: "sync" | "eager" | "lazy" | "weak" | "lazy-once" },
    ): WebpackContext;
}

declare module "*.png" {
    const url: string;
    export default url;
}

declare module "*.jpg" {
    const url: string;
    export default url;
}
