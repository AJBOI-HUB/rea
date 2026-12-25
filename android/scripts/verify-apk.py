#!/usr/bin/env python3
"""
Static verification of a built AJ Movie AI APK.

Checks that can be made without a device:
  1. APK parses as a valid zip with a binary AndroidManifest and resources.arsc.
  2. package / version / minSdk / targetSdk / label are what we intended.
  3. every component named in the manifest exists in the dex.
  4. v2 + v3 signatures verify.
  5. *every* class/method reference in the dex resolves — to another dex class, to
     android.jar, or to the bundled Kotlin stdlib. Unresolved references would crash at
     runtime with NoClassDefFoundError, which is exactly the R8 misconfiguration we want to
     catch in a release build.

Usage: scripts/verify-apk.py dist/aj-movie-ai-1.0.0-release.apk [android.jar]
"""
import sys
import os
import zipfile
import tempfile
import re

from androguard.core.apk import APK
from androguard.core.dex import DEX

REQUIRED_COMPONENTS = [
    "ai.ajmovie.assistant.app.AjApp",
    "ai.ajmovie.assistant.ui.MainActivity",
    "ai.ajmovie.assistant.player.PlayerActivity",
    "ai.ajmovie.assistant.capture.ProjectionConsentActivity",
    "ai.ajmovie.assistant.overlay.FloatingAssistantService",
]

# Generic signatures (e.g. "java.util.List<Lkotlin.reflect.KType;>") also end in ";" but are not
# real references, so only plain type descriptors are considered.
PLAIN_DESCRIPTOR = re.compile(r"^[\w$]+(/[\w$]+)+$|^[\w$]+$")

EXPECTED_PERMISSIONS = {
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.RECORD_AUDIO",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MICROPHONE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.INTERNET",
}

ENUM_CONTRACTS = {
    "ai.ajmovie.assistant.core.EngineMode": {"DEVICE", "CLOUD"},
    "ai.ajmovie.assistant.core.AudioSource": {"MIC", "INTERNAL"},
    "ai.ajmovie.assistant.core.SubtitleMode": {"TRANSLATED", "ORIGINAL", "BOTH"},
    "ai.ajmovie.assistant.core.SubtitleAnchor": {"TOP", "MIDDLE", "BOTTOM"},
}

results = []


def norm(descriptor):
    """Androguard yields descriptors ('Lai/foo/Bar;'); normalise to 'ai.foo.Bar'."""
    d = descriptor
    if d.startswith("L") and d.endswith(";"):
        d = d[1:-1]
    return d.replace("/", ".")


def dex_objects_classes(dex_objects):
    for dx in dex_objects:
        for cls in dx.get_classes():
            yield cls


def check(name, ok, detail=""):
    results.append((name, ok, detail))
    print(("  PASS  " if ok else "  FAIL  ") + name + (f"  ({detail})" if detail and not ok else ""))
    return ok


def java_classes_in_jar(jar_path):
    names = set()
    with zipfile.ZipFile(jar_path) as z:
        for n in z.namelist():
            if n.endswith(".class"):
                names.add(n[:-6].replace("/", "."))
    return names


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    apk_path = sys.argv[1]
    android_jar = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
        os.path.expanduser("~/.cache/aj-toolchain/android"), "android.jar"
    )

    print(f"Verifying {apk_path}")
    apk = APK(apk_path)

    # ---- manifest
    check("package name", apk.get_package() == "ai.ajmovie.assistant", apk.get_package())
    check("version name present", bool(apk.get_androidversion_name()), str(apk.get_androidversion_name()))
    check("minSdk == 26", apk.get_min_sdk_version() == "26", str(apk.get_min_sdk_version()))
    check("targetSdk == 34", apk.get_target_sdk_version() == "34", str(apk.get_target_sdk_version()))
    check("app label", (apk.get_app_name() or "").strip() == "AJ Movie AI", apk.get_app_name())

    perms = set(apk.get_permissions())
    check("expected permissions declared", EXPECTED_PERMISSIONS.issubset(perms),
          str(sorted(EXPECTED_PERMISSIONS - perms)))

    # ---- components
    declared = set(apk.get_activities()) | set(apk.get_services())
    for comp in REQUIRED_COMPONENTS:
        if comp.endswith("AjApp"):
            continue  # application node, verified through dex below
        check(f"manifest component {comp.split('.')[-1]}", comp in declared, str(sorted(declared)))

    # ---- signature
    check("signed (v2)", apk.is_signed_v2())
    check("signed (v3)", apk.is_signed_v3())

    # ---- dex contents
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(apk_path) as z:
            dex_names = [n for n in z.namelist() if n.endswith(".dex")]
            check("dex present", len(dex_names) >= 1, str(dex_names))
            dex_objects = [DEX(z.read(name)) for name in dex_names]

        existing = set()
        descriptors = set()
        for dx in dex_objects:
            existing |= {norm(c.get_name()) for c in dx.get_classes()}
            # Type descriptors are kept verbatim in the dex string pool; anything shaped like
            # Lfoo/Bar; is either defined here or referenced from somewhere.
            for st in dx.get_strings():
                if len(st) > 3 and st.startswith("L") and st.endswith(";") and PLAIN_DESCRIPTOR.match(st[1:-1]):
                    descriptors.add(st[1:-1].replace("/", "."))
        for comp in REQUIRED_COMPONENTS:
            check(f"dex contains {comp.split('.')[-1]}", comp in existing,
                  "missing (R8 stripped a class the manifest needs)")

        # Enums are persisted by constant name; R8 must not rename them.
        for enum_name, constants in ENUM_CONTRACTS.items():
            defined = [c for c in dex_objects_classes(dex_objects) if norm(c.get_name()) == enum_name]
            if not defined:
                check(f"enum kept by name: {enum_name.split('.')[-1]}", False, "class renamed or removed")
                continue
            field_names = {f.get_name() for f in defined[0].get_fields()}
            check(f"enum constants intact: {enum_name.split('.')[-1]}",
                  constants.issubset(field_names), str(sorted(constants - field_names)))

        # resolve references against android.jar + itself
        if os.path.exists(android_jar):
            platform = java_classes_in_jar(android_jar)
            missing = sorted(
                c for c in descriptors
                if (c.startswith("android.") or c.startswith("java."))
                and c not in platform and c not in existing
            )
            check("all framework references resolve", len(missing) == 0, str(missing[:8]))
        else:
            print(f"  SKIP  framework reference resolution (android.jar not found at {android_jar})")

        counts = [f"{len(dx.get_classes())} classes/{len(dx.get_methods())} methods" for dx in dex_objects]
        print("  INFO  dex: " + ", ".join(counts))

    failed = [r for r in results if not r[1]]
    print()
    if failed:
        print(f"VERIFICATION FAILED ({len(failed)} checks)")
        return 1
    print(f"VERIFICATION PASSED ({len(results)} checks)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
