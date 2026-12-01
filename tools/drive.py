"""Run a list of steps on the device in one go, for flow tests.

python drive.py "t:Accounts" "xy:540,1200" "type:Lunch" "key:BACK" "wait:1" "shot:name" "texts"

t:LABEL     tap the element whose text, content-desc or hint matches (exact first, then contains);
            t:LABEL#2 taps the second match, t:LABEL#-1 the last
xy:X,Y      tap a point
long:X,Y    long-press a point
swipe:X1,Y1,X2,Y2
type:TEXT   type into the focused field (spaces allowed)
key:NAME    BACK, ENTER, DEL, ...
wait:S      sleep S seconds
shot:NAME   screenshot to tools/shots/NAME.png
texts       print visible texts
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding="utf-8")
ADB = os.path.expandvars(r"%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe")
SERIAL = os.environ.get("SERIAL", "emulator-5560")
HERE = os.path.dirname(os.path.abspath(__file__))


def adb(*args, binary=False):
    out = subprocess.run([ADB, "-s", SERIAL] + list(args), capture_output=True)
    return out.stdout if binary else out.stdout.decode("utf-8", "replace")


def nodes():
    xml = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    xml = xml[xml.find("<?xml"): xml.rfind(">") + 1]
    root = ET.fromstring(xml)
    out = []
    for n in root.iter("node"):
        label = n.get("text") or n.get("content-desc") or n.get("hint") or ""
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
        if not m or not label:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        out.append((label, ((x1 + x2) // 2, (y1 + y2) // 2)))
    return out


def tap_label(spec):
    idx = 0
    if "#" in spec:
        spec, i = spec.rsplit("#", 1)
        idx = int(i)
    ns = nodes()
    hits = [p for l, p in ns if l == spec] or [p for l, p in ns if spec.lower() in l.lower()]
    if not hits:
        print(f"NOT FOUND: {spec}")
        return
    if idx > 0:
        idx -= 1
    x, y = hits[idx]
    adb("shell", "input", "tap", str(x), str(y))
    print(f"tap {spec} {x},{y}")


def main():
    for step in sys.argv[1:]:
        kind, _, arg = step.partition(":")
        if kind == "t":
            tap_label(arg)
            time.sleep(0.6)
        elif kind == "xy":
            x, y = arg.split(",")
            adb("shell", "input", "tap", x, y)
            time.sleep(0.25)
        elif kind == "long":
            x, y = arg.split(",")
            adb("shell", "input", "swipe", x, y, x, y, "700")
            time.sleep(0.4)
        elif kind == "swipe":
            adb("shell", "input", "swipe", *arg.split(","), "250")
            time.sleep(0.6)
        elif kind == "type":
            adb("shell", "input", "text", arg.replace(" ", "%s"))
            time.sleep(0.4)
        elif kind == "key":
            adb("shell", "input", "keyevent", "KEYCODE_" + arg)
            time.sleep(0.5)
        elif kind == "wait":
            time.sleep(float(arg))
        elif kind == "shot":
            png = adb("exec-out", "screencap", "-p", binary=True)
            path = os.path.join(HERE, "shots", arg + ".png")
            with open(path, "wb") as f:
                f.write(png)
            print(path)
        elif kind == "texts":
            print(" | ".join(l for l, _ in nodes()))


if __name__ == "__main__":
    main()
