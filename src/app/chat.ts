export interface ChatLine {
    readonly id: number;
    readonly text: string;
    readonly colour?: string;
}

const MAX_LINES = 8;

class ChatStore {
    private lines: ChatLine[] = [];
    private nextId = 1;
    private readonly listeners = new Set<() => void>();

    push(text: string, colour?: string) {
        this.lines = [...this.lines, { id: this.nextId++, text, colour }].slice(-MAX_LINES);
        this.listeners.forEach((l) => l());
    }

    clear() {
        this.lines = [];
        this.listeners.forEach((l) => l());
    }

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    readonly snapshot = () => this.lines;
}

export const chat = new ChatStore();
