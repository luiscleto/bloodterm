// The files of the pretended computer. A folder is a Map, a file is its text.
const folder = (entries) => new Map(Object.entries(entries))
export const HOME = '/home/you'
export const makeFiles = () => folder({
  home: folder({ you: folder({
    'readme.txt': `A terminal in a web page, written in Blood.

It works like a real one because its inside is a real one: the engine reads what programs send, byte by byte. Only this shell is pretended. It runs in your browser, and nothing you type leaves it.

To put it in a page of your own:
npm install github:luiscleto/bloodterm

https://github.com/luiscleto/bloodterm
`,
    'touch.txt': `Things to try with a finger

- Swipe up and down. It glides, as everywhere else on your phone.
- Press a word for a moment, then pull the handles.
- Tap a link. You see where it leads before it opens.
- Run mines, and tap the field.
- Run theme, and tap through the themes.
- Hold your phone the other way round.
- Tap ctrl below, then a letter: ctrl and c stops things.
`,
    'poem.txt': `The cursor waits, a steady pulse,
a prompt, a breath, a line.
You type a word. The word runs down.
The stain it leaves is mine.

The log goes by, ten thousand deep,
and nothing there is lost:
swipe back to where the error was,
and see what it has cost.
`,
    'drop.blood': `struct Drop {
    row: i32
    speed: i32
}

fn fall(d: mut Drop, floor: i32) -> bool {
    d.row += d.speed
    return d.row < floor
}
`,
    notes: folder({
      'todo.txt': 'bleed\ncompile\nbleed again\n',
      'words.txt': 'artery\nbandage\ncapillary\nclot\nhaemoglobin\nplasma\nplatelet\npulse\nscab\nvein\n',
    }),
    '.vault': 'You looked under the bandage. Try: rain\n',
  }) }),
  etc: folder({ motd: 'Do not feed the terminal.\n' }),
})
