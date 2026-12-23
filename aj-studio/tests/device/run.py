"""Drives the installed app on an emulator with real catalogues and real files.

Usage: python3 tests/device/run.py path/to/app.apk
Needs a rootable emulator (google_apis image) and `pip install uiautomator2`.
"""

import re
import subprocess
import sys
import time
import traceback
from pathlib import Path

import uiautomator2

PACKAGE = "com.ajstudio.music"
MUSIC = f"/data/data/{PACKAGE}/files/music"
SHOTS = Path("out/screenshots")


def adb(*args, check=True):
    result = subprocess.run(["adb", *args], capture_output=True, text=True, timeout=180)
    if check and result.returncode:
        raise AssertionError(f"adb {args}: {result.stdout}{result.stderr}")
    return result.stdout


def shell(command, check=False):
    return adb("shell", command, check=check)


def annotate(level, title, text):
    text = text[-3500:].replace("%", "%25").replace("\r", "").replace("\n", "%0A")
    print(f"::{level} title={title}::{text}", flush=True)


def wait(what, ready, seconds=60):
    until = time.time() + seconds
    while time.time() < until:
        value = ready()
        if value:
            return value
        time.sleep(0.5)
    raise AssertionError(f"timed out waiting for {what}")


def view(name, seconds=30):
    element = device(resourceId=name)
    assert element.wait(timeout=seconds), f"{name} is not on screen"
    return element


def tap(name, seconds=30):
    view(name, seconds).click()
    time.sleep(0.8)


def launch():
    shell(f"am start -W -n {PACKAGE}/.MainActivity", check=True)
    # A slow emulator can report its own launcher as frozen, on top of the app.
    def ready():
        frozen = device(textContains="Launcher isn't responding")
        if frozen.exists:
            device(resourceId="android:id/aerr_wait").click_exists(timeout=2)
            shell(f"am start -n {PACKAGE}/.MainActivity")
        return device(resourceId="tab-Home").exists

    wait("the home screen", ready, 150)


def search(text, availability=None):
    tap("tab-Search")
    tap("search-input")
    view("search-input").set_text(text)
    # The first opening is slow, and a key sent before the keyboard is up is lost.
    wait("the keyboard", lambda: "mInputShown=true" in shell("dumpsys input_method"), 30)
    time.sleep(1)
    device.press("enter")
    if availability:
        if not device(resourceId=f"availability-{availability}").exists:
            tap("filters")
        tap(f"availability-{availability}")


def music_files():
    names = shell(f"ls {MUSIC}").split()
    return [name for name in names if re.search(r"\.(mp3|ogg|m4a|flac|wav|opus)$", name)]


def network(on):
    state = "enable" if on else "disable"
    shell(f"svc wifi {state}")
    shell(f"svc data {state}")
    if on:
        wait("the network", lambda: "1 received" in shell("ping -c 1 -W 2 8.8.8.8 || true") or
             "VALIDATED" in shell("dumpsys connectivity | grep NetworkAgentInfo"), 90)
    else:
        time.sleep(4)


def session():
    dump = shell("dumpsys media_session")
    match = re.search(rf"package={PACKAGE}.*?state=PlaybackState {{state=(\w+)", dump, re.S)
    state = match.group(1) if match else ""
    return {"3": "PLAYING", "2": "PAUSED"}.get(state, state)  # Numbers before Android 13.


def sounding():
    """True while Android itself reports this app's audio player as started."""
    uid = re.search(r"(?:userId|uid)[=:](\d+)", shell(f"dumpsys package {PACKAGE}")).group(1)
    return any(
        f"u/pid:{uid}/" in line
        for line in shell("dumpsys audio").splitlines()
        if "state:started" in line
    )


def seconds_played():
    minutes, seconds = view("position").get_text().split(":")
    return int(minutes) * 60 + int(seconds)


def app_starts():
    launch()
    for name in ["Discover", "Search", "Downloads", "Library", "Home"]:
        tap(f"tab-{name}")
    assert device(resourceId="tab-Home").exists


def search_is_real():
    search("guitar")
    view("track-row", 60)
    return view("track-row").info["contentDescription"]


def download_short_song():
    """Some results are hour-long mixes; pick an ordinary song to save time."""
    for _ in range(12):
        song = device(textMatches=r".*·\s+[1-7]:[0-5]\d$")
        for index in range(song.count):
            _, y = song[index].center()
            for button in device(resourceId="download-button"):
                if abs(button.center()[1] - y) < 90:
                    button.click()
                    return
        device.swipe_ext("up", scale=0.6)
        time.sleep(1)
    raise AssertionError("no ordinary song in the results")


def track_downloads():
    download_short_song()
    view("downloaded-mark", 240)
    files = wait("the file", music_files, 20)
    path = f"{MUSIC}/{files[0]}"
    size = int(shell(f"stat -c %s {path}"))
    head = shell(f"od -An -tx1 -N3 {path}").split()
    assert size > 50_000, size
    assert head == ["49", "44", "33"] or head[0] == "ff", head
    assert not [name for name in shell(f"ls {MUSIC}").split() if name.endswith(".part")]
    return f"{files[0]}, {size} bytes"


def preview_cannot_download():
    search("dead", "preview")
    if device(text="See albums").wait(timeout=60):
        device(text="See albums").click()
    else:
        tap("view-albums")
    view("release-row", 60).click()
    view("track-row", 60)
    assert not device(resourceId="download-button").exists
    assert device(text="Preview").exists
    before = len(music_files())
    tap("track-menu")
    assert not device(text="Download").exists
    tap("menu-details")
    device(text="Download").click()
    time.sleep(2)
    assert len(music_files()) == before
    device.press("back")
    device.press("back")
    tap("availability-download")
    tap("filters")


def playlist_is_made():
    tap("tab-Downloads")
    tap("track-menu")
    tap("menu-playlist")
    tap("new-playlist")
    view("playlist-name").set_text("Road trip")
    tap("save-playlist")
    tap("tab-Library")
    assert device(text="Road trip").wait(timeout=10)


def pick(name):
    """Chooses a file in Android's own file picker."""
    tap("import-songs")
    wait("the file picker", lambda: device.app_current()["package"] != PACKAGE, 30)
    entry = device(textContains=name)
    if not entry.wait(timeout=15):
        device(description="Show roots").click()
        time.sleep(1.5)
        device(text="Downloads", packageName=entry_package()).click()
        assert entry.wait(timeout=20), "the song is not in the file picker"
    # The picker is still sliding in at first, and drops a tap made too early.
    for _ in range(4):
        time.sleep(2)
        if entry.exists:
            entry.click()
        confirm = device(textMatches="(?i)select|open", clickable=True)
        if not device(resourceId="tab-Downloads").wait(timeout=6) and confirm.exists:
            confirm.click()
        if device(resourceId="tab-Downloads").wait(timeout=6):
            time.sleep(3)
            return
    nodes = re.findall(r"<node [^>]*Picked song[^>]*>", device.dump_hierarchy())
    raise AssertionError(f"the picker didn't return the song: {nodes}")


def entry_package():
    return device.app_current()["package"]


def adds_song_from_phone():
    source = f"{MUSIC}/{music_files()[0]}"
    copy = "/sdcard/Download/Picked song.mp3"
    # One extra byte makes it a different file from the download.
    shell(f"cp {source} '{copy}' && echo x >> '{copy}'", check=True)
    shell("content call --uri content://media --method scan_volume --arg external_primary")
    expected = shell(f"md5sum '{copy}'").split()[0]
    tap("tab-Downloads")
    pick("Picked song")
    wait("the added song", lambda: f"phone-{expected}.mp3" in music_files(), 60)
    assert device(textContains="Added from phone").wait(timeout=20)
    pick("Picked song")
    names = music_files()
    assert len([name for name in names if name.startswith("phone-")]) == 1, names
    # Everything after this plays the app's copy, not the original.
    shell(f"rm '{copy}'", check=True)
    return "copied once, original then deleted"


def survives_restart_offline():
    network(False)
    shell(f"am force-stop {PACKAGE}")
    launch()
    tap("tab-Library")
    assert device(text="Road trip").wait(timeout=10), "the playlist is gone"
    tap("tab-Downloads")
    view("downloaded-mark")


def plays_offline():
    tap("tab-Downloads")
    first = view("track-row")
    assert first.child(textContains="Added from phone").exists, "the added song is not first"
    first.click()
    wait("sound", lambda: session().startswith("PLAYING") and sounding(), 30)
    tap("open-player")
    before = seconds_played()
    time.sleep(6)
    after = seconds_played()
    assert after >= before + 4, f"position went from {before} to {after}"
    return f"position moved from {before}s to {after}s with no network"


def plays_in_background():
    before = seconds_played()
    device.press("home")
    time.sleep(8)
    assert sounding(), "silent after leaving the app"
    device.screen_off()
    time.sleep(15)
    assert sounding(), "silent with the screen off"
    assert "MediaStyle" in shell("dumpsys notification --noredact"), "no media notification"
    # Android drops injected keys while the screen is off.
    device.screen_on()
    device.unlock()
    device.press("home")
    shell("input keyevent KEYCODE_MEDIA_PAUSE")
    wait("pause", lambda: session().startswith("PAUSED") and not sounding(), 10)
    shell("input keyevent KEYCODE_MEDIA_PLAY")
    wait("play", lambda: session().startswith("PLAYING") and sounding(), 10)
    launch_again()
    after = seconds_played()
    assert after >= before + 18, f"position went from {before} to {after}"
    shell("input keyevent KEYCODE_MEDIA_PAUSE")
    return f"position moved from {before}s to {after}s, media keys worked"


def launch_again():
    shell(f"am start -W -n {PACKAGE}/.MainActivity", check=True)
    view("position")


def failures_are_explained():
    tap("close-player")
    search("guitar")
    # Offline, so these come from the earlier search.
    download_short_song()
    tap("tab-Downloads")
    message = device(textMatches=".*(internet connection|connection was lost|too slow).*")
    assert message.wait(timeout=90), "no error shown"
    text = message.get_text()
    before = len(music_files())
    network(True)
    wait("the retry to finish", lambda: len(music_files()) > before, 240)
    return f"“{text}” then finished once online"


STEPS = [
    app_starts,
    search_is_real,
    track_downloads,
    preview_cannot_download,
    playlist_is_made,
    adds_song_from_phone,
    survives_restart_offline,
    plays_offline,
    plays_in_background,
    failures_are_explained,
]


results = []


def main():
    global device
    SHOTS.mkdir(parents=True, exist_ok=True)
    # A new emulator can drop its connection just after it reports ready.
    wait("a root connection", lambda: "uid=0" in adb("root", check=False) + adb("shell", "id", check=False), 120)
    adb("wait-for-device")
    wait("Android to start", lambda: shell("getprop sys.boot_completed").strip() == "1", 120)
    adb("install", "-r", sys.argv[1])
    shell(f"pm grant {PACKAGE} android.permission.POST_NOTIFICATIONS")
    shell("settings put global hide_error_dialogs 1")
    shell("settings put secure immersive_mode_confirmations confirmed")
    device = uiautomator2.connect()
    device.settings["wait_timeout"] = 20
    failed = False
    for step in STEPS:
        name = step.__name__.replace("_", " ")
        try:
            detail = step()
            results.append(f"PASS {name}" + (f": {detail}" if detail else ""))
        except Exception:
            failed = True
            results.append(f"FAIL {name}")
            print(traceback.format_exc()[-300:], flush=True)
            texts = re.findall(r'(?:text|resource-id|content-desc)="([^"]+)"', device.dump_hierarchy())
            crash = shell("logcat -d -s AndroidRuntime:E ReactNativeJS:E ExoPlayerImplInternal:E | cut -c32- | head -40")
            device.screenshot(str(SHOTS / f"{len(results):02d}-{step.__name__}.png"))
            annotate("error", name, traceback.format_exc()[-900:] + "\nSCREEN " + " | ".join(t for t in texts if "systemui" not in t)[:800] + "\n" + crash[:1700])
        else:
            device.screenshot(str(SHOTS / f"{len(results):02d}-{step.__name__}.png"))
        print(results[-1], flush=True)
        if results[-1].startswith("FAIL"):
            if step is app_starts:
                break
            # Later steps still say something useful from a clean start.
            try:
                network(True)
                shell("input keyevent KEYCODE_WAKEUP")
                shell(f"am force-stop {PACKAGE}")
                launch()
            except Exception:
                results.append("STOPPED: " + traceback.format_exc()[-400:])
                break
    annotate("notice", "Device test", "\n".join(results))
    sys.exit(failed)


try:
    main()
except Exception:
    host = subprocess.run(
        "adb devices; pgrep -a qemu | cut -c1-200; free -m; nproc; sudo dmesg | tail -8",
        shell=True, capture_output=True, text=True).stdout
    annotate("error", "Device test stopped", "\n".join(results) + "\n" + traceback.format_exc()[-600:] + "\n" + host)
    raise
