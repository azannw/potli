"""Drive the app on a device over adb, for flow tests.

python ui.py tap "Start a group"      tap the element whose text or content-desc matches (exact, then contains)
python ui.py type "Flat 4B"            type into the focused field
python ui.py key BACK|ENTER|DEL
python ui.py shot name                 screenshot to tools/shots/name.png
python ui.py texts                     list visible texts
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ADB = os.path.expandvars(r"%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe")
SERIAL = os.environ.get("SERIAL")
HERE = os.path.dirname(os.path.abspath(__file__))


def adb(*args, binary=False):
    cmd = [ADB] + (["-s", SERIAL] if SERIAL else []) + list(args)
    out = subprocess.run(cmd, capture_output=True)
    return out.stdout if binary else out.stdout.decode("utf-8", "replace")


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    xml = adb("shell", "cat", "/sdcard/ui.xml")
    xml = xml[xml.find("<?xml"):]
    root = ET.fromstring(xml)
    for n in root.iter("node"):
        label = (n.get("text") or "") or (n.get("content-desc") or "") or (n.get("hint") or "")
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
        if not m:
            continue
        x1, y1, x2, y2 = map(int, m.groups())
        desc = (n.get("content-desc") or "") or (n.get("hint") or "")
        yield label, n.get("text") or "", desc, ((x1 + x2) // 2, (y1 + y2) // 2), n


def tap(target, nth=0):
    for attempt in range(6):
        found = [(l, c) for l, t, d, c, n in nodes() if t == target or d == target]
        if not found:
            found = [(l, c) for l, t, d, c, n in nodes() if target.lower() in (t + " " + d).lower()]
        if len(found) > nth:
            x, y = found[nth][1]
            adb("shell", "input", "tap", str(x), str(y))
            time.sleep(0.9)
            print(f"tapped {found[nth][0]!r} at {x},{y}")
            return
        time.sleep(0.8)
    print(f"NOT FOUND: {target}")
    sys.exit(2)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == "tap":
        tap(args[0], int(args[1]) if len(args) > 1 else 0)
    elif cmd == "type":
        text = args[0].replace(" ", "%s")
        adb("shell", "input", "text", text)
    elif cmd == "key":
        adb("shell", "input", "keyevent", "KEYCODE_" + args[0])
    elif cmd == "shot":
        os.makedirs(os.path.join(HERE, "shots"), exist_ok=True)
        png = adb("exec-out", "screencap", "-p", binary=True)
        path = os.path.join(HERE, "shots", args[0] + ".png")
        with open(path, "wb") as f:
            f.write(png)
        print(path)
    elif cmd == "texts":
        seen = []
        for l, t, d, c, n in nodes():
            if l and l not in seen:
                seen.append(l)
        print(" | ".join(seen))


if __name__ == "__main__":
    main()
