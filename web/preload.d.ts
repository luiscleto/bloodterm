/** Fetch `terminal.js` and `bloodterm.wasm` in parallel so the first terminal opens sooner. Intended for pages serving `web/` directly. */
export function preload(options?: { wasm?: string | URL }): Promise<void>
