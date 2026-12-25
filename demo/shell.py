"""Runs bash on a terminal of its own: input on 0, output on 1, "columns rows" lines on 3."""
import fcntl, os, pty, select, signal, struct, sys, termios

pid, fd = pty.fork()
if pid == 0:
    os.close(3)
    os.execvp("bash", ["bash", "--noprofile", "--norc", "-i"])

def size(cols, rows):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

size(int(sys.argv[1]), int(sys.argv[2]))
signal.signal(signal.SIGTERM, lambda *_: (os.kill(pid, signal.SIGHUP), sys.exit(0)))
open_ends, sizes = [0, 3, fd], b""
while True:
    for end in select.select(open_ends, [], [])[0]:
        try:
            data = os.read(end, 65536)
        except OSError:
            data = b""
        if not data:
            if end == 3:
                open_ends.remove(3)
                continue
            os.kill(pid, signal.SIGHUP)
            sys.exit(0)
        if end == 0:
            while data:
                data = data[os.write(fd, data):]
        elif end == fd:
            while data:
                data = data[os.write(1, data):]
        else:
            sizes += data
            *lines, sizes = sizes.split(b"\n")
            for line in lines[-1:]:
                size(*map(int, line.split()))
