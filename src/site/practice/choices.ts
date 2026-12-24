/** One option a sim can be started with (its mode, where the fight starts, a forced pattern...). */
export interface SetupChoice {
    /** Address key it lives in, e.g. "mode" or "phase". */
    param: string;
    label: string;
    /** The first one is the default, which leaves the key out of the address. */
    options: { value: string; label: string }[];
    /** A non-default pick starts the fight somewhere other than its real start: shown as practice. */
    start?: boolean;
    /** Older address keys that meant the same thing (read for old links, dropped on a new pick). */
    legacy?: { read: (params: URLSearchParams) => string | null; keys: string[] };
    /** Replaces the default pick (set the key, reload) when a choice must also change something else. */
    pick?: (value: string) => void;
}

/** [choice]'s value in [params]: its own key, else an older key, else its default. */
export function choiceValue(choice: SetupChoice, params: URLSearchParams): string {
    const own = params.get(choice.param);
    const value = own ?? choice.legacy?.read(params) ?? null;
    return choice.options.some((option) => option.value === value) ? value! : choice.options[0].value;
}

/** Reloads with [choice] set to [value] (the default clears it), dropping its older keys. */
export function pickChoice(choice: SetupChoice, value: string) {
    if (choice.pick) return choice.pick(value);
    const url = new URL(window.location.href);
    for (const key of choice.legacy?.keys ?? []) url.searchParams.delete(key);
    if (value === choice.options[0].value) url.searchParams.delete(choice.param);
    else url.searchParams.set(choice.param, value);
    window.location.href = url.href;
}

/** The label of [choices]'s start pick when it isn't the default, for the practice banner. */
export function startLabel(choices: SetupChoice[], params: URLSearchParams): string | null {
    for (const choice of choices) {
        if (!choice.start) continue;
        const value = choiceValue(choice, params);
        if (value !== choice.options[0].value) return choice.options.find((option) => option.value === value)!.label;
    }
    return null;
}

/** The usual start-phase choice: key "phase", [options] after the real start. */
export const startChoice = (options: { value: string; label: string }[], legacy?: SetupChoice["legacy"]): SetupChoice => ({
    param: "phase",
    label: "Start at",
    start: true,
    options,
    legacy,
});

/** Post-quest / Awakened, as the DT2 bosses offer it. */
export const DT2_MODE: SetupChoice = {
    param: "mode",
    label: "Mode",
    options: [
        { value: "normal", label: "Post-quest" },
        { value: "awakened", label: "Awakened" },
    ],
};

/** The version of the fight [choices] add up to ("Awakened", "Ball"), "" when all are at their default; where it starts doesn't count (that is practice). */
export function variantLabel(choices: SetupChoice[], params: URLSearchParams): string {
    return choices
        .filter((choice) => !choice.start)
        .map((choice) => ({ choice, value: choiceValue(choice, params) }))
        .filter(({ choice, value }) => value !== choice.options[0].value)
        .map(({ choice, value }) => choice.options.find((option) => option.value === value)!.label)
        .join(", ");
}
