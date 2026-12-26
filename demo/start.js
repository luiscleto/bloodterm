// Fetches the terminal while the demo's own scripts load.
import { preload } from '../web/preload.js'
preload().catch(() => {})
import('./demo.js')
