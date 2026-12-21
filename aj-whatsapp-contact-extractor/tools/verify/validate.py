#!/usr/bin/env python3
"""
Reference validator for AJ WhatsApp Contact Extractor.

WHY THIS EXISTS
---------------
The sandbox where the app is built cannot compile an Android APK (no JDK/SDK,
Android download hosts blocked, GitHub Actions disabled). To still *prove* the
core guarantee -- that exported files contain ONLY confirmed WhatsApp contacts
and never an unverified number -- this script reproduces the app's exact pure
logic in Python and executes it against a synthetic address book.

It uses `phonenumbers`, the official Python port of Google's libphonenumber --
the SAME library the Android app uses (com.googlecode.libphonenumber) -- so the
normalization behaviour is identical. The classifier / de-duplicator / exporter
logic mirrors the Kotlin implementation under app/src/main/java/.../domain/util.

This is a reference harness, NOT the app. The app source of truth is the Kotlin
code; this validates the algorithm's correctness.
"""

import json
import os
import re
import sys

try:
    import phonenumbers
except ImportError:
    sys.exit("Install dependency with: pip install phonenumbers")


def normalize(raw: str, default_region: str):
    """Mirror of domain.util.PhoneNormalizer.normalize()."""
    if not raw or not raw.strip():
        return None
    cleaned = re.sub(r"[^0-9+]", "", raw)
    if not cleaned:
        return None
    try:
        number = phonenumbers.parse(cleaned, default_region)
        return phonenumbers.format_number(number, phonenumbers.PhoneNumberFormat.E164)
    except Exception:
        return cleaned if cleaned.startswith("+") else None


def dedupe(items, key_of):
    seen = set()
    out = []
    removed = 0
    for it in items:
        k = key_of(it)
        if k in seen:
            removed += 1
        else:
            seen.add(k)
            out.append(it)
    return out, removed


def classify_confirmed(device_contacts, confirmed_numbers, kind_by_number):
    out = []
    for dc in device_contacts:
        for phone in dc["phones"]:
            norm = phone["normalized"]
            if norm and norm in confirmed_numbers:
                out.append({
                    "contact_id": dc["id"],
                    "display_name": dc["display_name"],
                    "normalized_phone": norm,
                    "kind": kind_by_number.get(norm, "UNKNOWN"),
                    "status": "CONFIRMED",
                })
    return out


def classify_unverified(device_contacts, confirmed_numbers):
    out = []
    emitted = set()
    for dc in device_contacts:
        if dc["id"] in emitted:
            continue
        has_confirmed = any(
            p["normalized"] and p["normalized"] in confirmed_numbers
            for p in dc["phones"]
        )
        if not has_confirmed:
            emitted.add(dc["id"])
            first = next((p["normalized"] for p in dc["phones"] if p["normalized"]), "")
            out.append({
                "contact_id": dc["id"],
                "display_name": dc["display_name"],
                "normalized_phone": first,
                "kind": "UNKNOWN",
                "status": "UNVERIFIED",
            })
    return out


def to_csv(rows, include_names):
    lines = []
    lines.append("Name,Phone,Kind,Status" if include_names else "Phone,Kind,Status")
    for r in rows:
        phone = r["normalized_phone"]
        kind = r["kind"]
        status = r["status"]
        if include_names:
            safe = (r["display_name"] or "").replace('"', '""')
            lines.append(f'"{safe}",{phone},{kind},{status}')
        else:
            lines.append(f"{phone},{kind},{status}")
    return "\n".join(lines) + "\n"


def to_txt(rows, include_names):
    lines = []
    for r in rows:
        if include_names and r["display_name"]:
            lines.append(f"{r['display_name']}: {r['normalized_phone']}")
        else:
            lines.append(r["normalized_phone"])
    return "\n".join(lines) + "\n"


def to_vcf(rows, include_names):
    lines = []
    for r in rows:
        lines.append("BEGIN:VCARD")
        lines.append("VERSION:3.0")
        if include_names and r["display_name"]:
            lines.append(f"FN:{r['display_name']}")
            lines.append(f"N:{r['display_name']};;;;")
        else:
            lines.append(f"FN:{r['normalized_phone']}")
        lines.append(f"TEL;TYPE=CELL;TYPE=WHATSAPP:{r['normalized_phone']}")
        lines.append("END:VCARD")
    return "\n".join(lines) + "\n"


def main():
    region = "US"
    # Synthetic local address book.
    raw_contacts = [
        ("Alice", ["+1 415 555 2671", "415-555-0000"]),
        ("Bob",   ["+1 555 000 9999"]),
        ("Carol", ["+14155552671"]),                       # same number as Alice (duplicate)
        ("Dave",  ["+234 801 234 5678"]),                  # Nigerian number, WhatsApp Business
        ("Eve",   ["not a number"]),                       # unparseable -> dropped
    ]
    device_contacts = []
    for i, (name, phones) in enumerate(raw_contacts, start=1):
        device_contacts.append({
            "id": i,
            "display_name": name,
            "phones": [{"raw": p, "normalized": normalize(p, region)} for p in phones],
        })

    # WhatsApp-detector output: numbers Android exposes via ContactsContract
    # Data rows with the WhatsApp profile MIME type. (Synthetic stand-in.)
    confirmed_numbers = {
        "+14155552671": "PERSONAL",
        "+2348012345678": "BUSINESS",
    }

    confirmed = classify_confirmed(device_contacts, confirmed_numbers, confirmed_numbers)
    unverified = classify_unverified(device_contacts, set(confirmed_numbers))
    deduped, removed = dedupe(confirmed, lambda r: r["normalized_phone"])

    report = {
        "total_scanned": len(device_contacts),
        "confirmed": len(deduped),
        "unverified": len(unverified),
        "duplicates_removed": removed,
        "confirmed_phones": [r["normalized_phone"] for r in deduped],
        "unverified_names": [r["display_name"] for r in unverified],
    }

    out_dir = os.path.join(os.path.dirname(__file__), "output")
    os.makedirs(out_dir, exist_ok=True)

    csv_with = to_csv(deduped, True)
    csv_without = to_csv(deduped, False)
    txt = to_txt(deduped, True)
    vcf = to_vcf(deduped, True)

    with open(os.path.join(out_dir, "whatsapp_contacts.csv"), "w") as f:
        f.write(csv_with)
    with open(os.path.join(out_dir, "whatsapp_contacts_no_names.csv"), "w") as f:
        f.write(csv_without)
    with open(os.path.join(out_dir, "whatsapp_contacts.txt"), "w") as f:
        f.write(txt)
    with open(os.path.join(out_dir, "whatsapp_contacts.vcf"), "w") as f:
        f.write(vcf)
    with open(os.path.join(out_dir, "validation_report.json"), "w") as f:
        json.dump(report, f, indent=2)

    # ---- THE KEY INVARIANT: exports must contain ONLY confirmed numbers ----
    unverified_phones = {"+15550009999", "+14155550000"}  # Bob, Alice's other line
    all_exported = csv_with + txt + vcf
    leaked = [p for p in unverified_phones if p in all_exported]

    print("=== AJ WhatsApp Contact Extractor - reference validation ===")
    print(json.dumps(report, indent=2))
    print("\n--- sample CSV (with names) ---")
    print(csv_with)
    print("--- sample VCF ---")
    print(vcf)

    assert not leaked, f"VIOLATION: unverified numbers leaked into export: {leaked}"
    assert report["confirmed"] == 2, f"expected 2 confirmed, got {report['confirmed']}"
    assert report["duplicates_removed"] >= 1, "expected at least one duplicate removed"
    print("\nRESULT: PASS - exported files contain ONLY confirmed WhatsApp contacts.")
    print(f"Artifacts written to: {out_dir}")


if __name__ == "__main__":
    main()
