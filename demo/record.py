"""Records demo/nvim.json: nvim on a small file, in an empty folder, with nothing of this computer in it."""
import base64, fcntl, json, os, pty, select, struct, tempfile, termios, time

COLS, ROWS = 80, 24
TEXT = "namespace hello\n\n/// Greets everybody in `names`.\npub fn greet(names: Vec<str>) needs { std.sys.Stdio } {\n    for n in names {\n        println(\"hello, $n\")\n    }\n}\n" + "".join(f"\n// line {i} of a longer file" for i in range(60)) + "\n"
KEYS = ["", "j", "j", "j", "j", "f\"", "a", "o", "h", ",", " ", "\x1b", "o", "// 日本語 too", "\x1b", "V", "k", "k", "k", "\x1b", "\x04", "\x04", "\x15", "\x15", "/names\r", "n", "n", ":set number\r", ":split\r", "\x17j", "G", "gg", ":q!\r", ":q!\r"]

# What a terminal answers when asked for its state and its background colour.
ANSWERS = {b"\x1b[5n": b"\x1b[0n", b"\x1b[c": b"\x1b[?62;22c", b"\x1b]11;?": b"\x1b]11;rgb:0f0f/1111/1616\x07"}

with tempfile.TemporaryDirectory() as folder:
    with open(f"{folder}/hello.rs", "w") as f:
        f.write(TEXT)
    pid, fd = pty.fork()
    if pid == 0:
        os.chdir(folder)
        time.sleep(0.2)
        os.execvpe("nvim", ["nvim", "--clean", "-n", "hello.rs"],
                   {"PATH": "/usr/bin:/bin", "HOME": folder, "TERM": "xterm-256color", "LANG": "C.UTF-8"})
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", ROWS, COLS, 0, 0))
    steps = []
    def listen(seconds):
        until = time.time() + seconds
        while (left := until - time.time()) > 0:
            if select.select([fd], [], [], left)[0]:
                try:
                    data = os.read(fd, 65536)
                except OSError:
                    return
                for ask, answer in ANSWERS.items():
                    for _ in range(data.count(ask)):
                        os.write(fd, answer)
                steps.append([0, base64.b64encode(data).decode()])
    listen(1.2)
    for k in KEYS:
        n = len(steps)
        os.write(fd, k.encode())
        listen(0.15)
        if len(steps) > n:
            steps[n][0] = 260
    os.close(fd)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nvim.json"), "w") as f:
    json.dump({"cols": COLS, "rows": ROWS, "steps": steps}, f)
print(len(steps), "steps")
