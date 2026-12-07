#!/usr/bin/env python3
"""Generate a WireGuard-compatible Curve25519 key pair using only the Python stdlib.

WireGuard keys are 32-byte Curve25519 scalars in little-endian order, base64-encoded.
This mirrors `wg genkey` / `wg pubkey` exactly, so the output can be pasted into wg-quick
or registered with the AJBOI control plane.

    ./wgkeygen.py            -> "PRIVATE\nPUBLIC\n"
    ./wgkeygen.py --json     -> {"privateKey": "...", "publicKey": "..."}
"""
import base64
import json
import os
import sys

P = 2**255 - 19


def _clamp(raw: bytes) -> bytes:
    b = bytearray(raw)
    b[0] &= 248
    b[31] &= 127
    b[31] |= 64
    return bytes(b)


def _decode_scalar(k: bytes) -> int:
    return int.from_bytes(k, "little")


def _x25519_base(scalar: int) -> bytes:
    """Multiply the Curve25519 base point by the clamped scalar (RFC 7748)."""
    k = _clamp(scalar.to_bytes(32, "little"))
    k_int = _decode_scalar(k)
    x1 = 9
    x2, z2, x3, z3 = 1, 0, x1, 1
    swap = 0
    for t in reversed(range(255)):
        kt = (k_int >> t) & 1
        if swap ^ kt:
            x2, x3 = x3, x2
            z2, z3 = z3, z2
        swap = kt
        a = (x2 + z2) % P
        aa = a * a % P
        b = (x2 - z2) % P
        bb = b * b % P
        e = (aa - bb) % P
        c = (x3 + z3) % P
        d = (x3 - z3) % P
        da = d * a % P
        cb = c * b % P
        x3 = pow((da + cb) % P, 2, P)
        z3 = x1 * pow((da - cb) % P, 2, P) % P
        x2 = aa * bb % P
        z2 = e * ((aa + 121665 * e) % P) % P
    if swap:
        x2, x3 = x3, x2
        z2, z3 = z3, z2
    return (x2 * pow(z2, P - 2, P) % P).to_bytes(32, "little")


def generate() -> dict:
    while True:
        raw = os.urandom(32)
        private = _clamp(raw)
        # Reject the (astronomically unlikely) degenerate all-zero result.
        public = _x25519_base(int.from_bytes(private, "little"))
        if public != b"\x00" * 32:
            break
    return {
        "privateKey": base64.b64encode(private).decode(),
        "publicKey": base64.b64encode(public).decode(),
    }


if __name__ == "__main__":
    keys = generate()
    if "--json" in sys.argv:
        print(json.dumps(keys))
    else:
        print(keys["privateKey"])
        print(keys["publicKey"])
