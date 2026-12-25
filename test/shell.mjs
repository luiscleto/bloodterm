// The demo's shell, typed at on a computer: files, pipes, the line, and what must not break it.
import { CTRL } from './browser.mjs'
export default async ({ open, ok }) => {
  const p = await open('/', { width: 900, height: 640 }), { run, does, type, key } = p
  const gives = async (line, want, what = line) => { const got = await does(line); ok(what, typeof want === 'string' ? got === want : want.test(got), got) }
  await p.click(await p.middle('.bt-pane'))
  await gives('ls', /^(?!.*\.vault).*poem\.txt/s, 'files'); await gives('ls -a', /\.vault/, 'hidden ones too')
  await gives('cat notes/words.txt | grep a | head -5 | sort | wc', '5 lines, 5 words', 'pipes')
  await gives('echo "one  two" > x; echo three >> x && cat x', 'one  two\nthree', 'writing and adding to a file')
  await gives('mkdir new; cd new; pwd; cd ..; rm new', '/home/you/new', 'folders')
  await gives('cat nothing && echo no', 'cat: nothing: no such file', 'a mistake is told, and stops what depends on it')
  for (const word of ['constructor', '__proto__', 'toString x']) await gives(word, /not found/, `${word} is no command`)
  await gives('echo "open', 'a quote is still open'); await gives('echo ok', 'ok', 'and it lives on')
  await gives('bench', /MB a second/); await does('build'); ok('a build ends with a link', await p.shows('src/main.blood:12:3', 6000))

  const line = async (what, want) => ok(what, await p.soon(`shell.line === ${JSON.stringify(want)}`, 1500), await run('return shell.line'))
  await type('ca'); await key('Tab'); await type('no'); await key('Tab'); await type('w'); await key('Tab')
  await line('Tab completes a command, a folder and a file', 'cat notes/words.txt ')
  await key('Home'); await type('é日👩‍💻'); await line('typing in the middle', 'é日👩‍💻cat notes/words.txt ')
  for (let i = 0; i < 3; i++) await key('Backspace')
  await line('Backspace takes whole characters', 'cat notes/words.txt ')
  await key('End'); await key('w', CTRL); await line('Ctrl+W takes a word', 'cat '); await key('u', CTRL); await line('Ctrl+U takes all', '')
  await does('echo first'); await does('ls'); await type('ec'); await key('ArrowUp'); await line('the arrows find what began the same', 'echo first')
  await key('ArrowDown'); await line('and come back', 'ec'); await key('c', CTRL); await line('Ctrl+C starts anew', '')
  const long = `echo ${'abcdefghi '.repeat(16)}`
  await does('true'); await type(long); await key('Home'); await type('#')
  ok('a line longer than the screen wraps, and can be changed at its start', (await p.text()).replace(/\s/g, '').endsWith(`#${long}`.replace(/\s/g, '')), await p.text())
  await key('c', CTRL); await does('true'); await run(`term.paste('echo a\\necho b\\n')`)
  ok('pasted lines run one by one', await p.shows('› echo a\na\n› echo b\nb\n›'), await p.text())
}
