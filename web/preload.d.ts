/** Fetches all that a terminal needs, so that the first one opens at once. For pages that serve this folder as it is. */
export function preload(options?: { wasm?: string | URL }): Promise<void>
