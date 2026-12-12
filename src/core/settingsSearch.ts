/** The words of a settings search, lower case; punctuation splits words so "f-keys" finds "F-keys" and "f keys". */
export function searchWords(query: string): string[] {
    return query
        .toLowerCase()
        .split(/[^a-z0-9%]+/)
        .filter((word) => word.length > 0);
}

/** Whether [text] holds every one of [words], each anywhere in it ("tick count" finds "Tick counter"). */
export function matchesWords(text: string, words: string[]): boolean {
    if (words.length === 0) return false;
    const haystack = searchWords(text).join(" ");
    return words.every((word) => haystack.includes(word));
}
