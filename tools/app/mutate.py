# Shows that a test can fail: breaks one piece of text in a file, runs a command, and puts the file back.
#
#   python3 tools/app/mutate.py <file> <old> <new> <command...>
#   python3 tools/app/mutate.py js/views/plan.js "sub: where ?" "sub: !where ?" node --test tests/views/plan-page.test.js
#
# <old> must be in the file exactly once. The file is put back as it was whatever the command does, and on Ctrl-C.
# A process killed outright leaves the break in place: `git diff <file>` shows it.
#
# Prints the command's result lines, then one of:
#   CAUGHT    the command failed with the break in place (exit 0): a test guards that text
#   SURVIVED  the command passed (exit 1): nothing that ran guards it
# Exit 2: <old> is missing or not unique, and nothing ran.
#
# One at a time, as any test run is: two at once would break the same tree under each other.
import pathlib
import subprocess
import sys

RESULT = ('✖', 'FAILED', 'ERROR', 'ℹ pass', 'ℹ fail')


def main(args):
    if len(args) < 4:
        print('usage: python3 tools/app/mutate.py <file> <old> <new> <command...>', file=sys.stderr)
        return 2
    path, old, new, *command = args
    file = pathlib.Path(path)
    was = file.read_text()
    if was.count(old) != 1:
        print(f'{path} has <old> {was.count(old)} times, not once: nothing was changed or run', file=sys.stderr)
        return 2
    file.write_text(was.replace(old, new))
    try:
        ran = subprocess.run(command, capture_output=True, text=True)
    finally:
        file.write_text(was)
    lines = [line for line in (ran.stdout + ran.stderr).splitlines() if line.startswith(RESULT) or ' passed' in line or ' failed' in line]
    print('\n'.join(lines[:20]))
    if ran.returncode:
        print(f'CAUGHT: the command failed (exit {ran.returncode}) with the break in place')
        return 0
    print('SURVIVED: the command passed with the break in place')
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
