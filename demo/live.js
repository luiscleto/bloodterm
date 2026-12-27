// A real shell on this computer: only there when serve.mjs was started with --shell, and only with its key.
export function liveShell(term, key, note) {
  let id, last = Promise.resolve()
  const post = (path, body) => { last = last.then(() => fetch(`${path}?key=${key}&id=${id}`, { method: 'POST', body })).catch(() => {}) }
  const size = ({ cols, rows }) => { if (id) post('/size', `${cols} ${rows}`) }
  void (async () => {
    const { cols, rows } = term.size, out = await fetch(`/shell?key=${key}&cols=${cols}&rows=${rows}`)
    if (!out.ok) return note('No live shell here.')
    id = out.headers.get('x-shell')
    // The size can have changed while the shell was being opened.
    if (term.size.cols !== cols || term.size.rows !== rows) size(term.size)
    try { for (let r; (r = await fetch(`/output?key=${key}&id=${id}`)).ok;) { const b = await r.arrayBuffer(); term.write(new Uint8Array(b)) } } catch { /* the page is being left, or the server went */ }
    note('The shell ended.')
  })()
  return { input: (text) => { if (id) post('/input', text) }, size }
}
