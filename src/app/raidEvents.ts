/** Rooms announce here when they are done, so a chained raid knows to move on. */
class RaidEvents {
    private readonly listeners = new Set<() => void>();

    cleared() {
        this.listeners.forEach((l) => l());
    }

    readonly onCleared = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };
}

export const raidEvents = new RaidEvents();
