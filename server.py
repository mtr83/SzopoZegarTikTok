#!/usr/bin/env python3
"""
Local server for SzopoZegar (TikTok Live timer overlay).
Serves the overlay files, persists configuration to config.json, and synchronizes
live timer state across browser control panels and TikTok LIVE Studio / OBS sources.
"""
import base64
import json
import os
import re
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(BASE_DIR, "config.json")
V2_CONFIG_PATH = os.path.join(BASE_DIR, "config-v2.json")
PACKS_DIR = os.path.join(BASE_DIR, "packs")
SAFE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,62}$")
SAFE_ASSET_RE = re.compile(r"^[a-z0-9][a-z0-9_.-]{1,62}\.(png|webp|svg)$")
ARGS = [a for a in sys.argv[1:] if not a.startswith("-")]
AUTO_OPEN = "--open" in sys.argv[1:]
PORT = int(ARGS[0]) if ARGS else 8765
HOST = "127.0.0.1"

STATE_LOCK = threading.Lock()
LIVE_STATE = {
    "version": 0,
    "configVersion": 0,
    "hasStarted": False,
    "running": False,
    "currentSeconds": 600,
    "maxSeconds": 600,
    "bankedCoins": 0,
    "updatedAtMs": int(time.time() * 1000),
    "lastEvent": None,
    "events": [],
    "radio": None,
}
RECENT_EVENT_KEYS = {}
LAST_OVERLAY_SEEN_MS = 0

V2_STATE = {
    "serverVersion": 0,
    "v2State": None,
    "events": [],
    "lastEvent": None,
    "telemetry": {},
}
if os.path.isfile(V2_CONFIG_PATH):
    try:
        with open(V2_CONFIG_PATH, "r", encoding="utf-8") as _f:
            V2_STATE["v2State"] = json.load(_f)
            V2_STATE["serverVersion"] = 1
    except Exception:
        pass


def get_effective_state():
    """Return a snapshot of LIVE_STATE with elapsed seconds projected if running."""
    with STATE_LOCK:
        st = dict(LIVE_STATE)
        st["events"] = list(LIVE_STATE["events"])
        now_ms = int(time.time() * 1000)
        if st["running"] and st["currentSeconds"] > 0:
            elapsed = max(0, (now_ms - st["updatedAtMs"]) // 1000)
            st["effectiveSeconds"] = max(0, int(st["currentSeconds"]) - int(elapsed))
        else:
            st["effectiveSeconds"] = max(0, int(st["currentSeconds"]))
        st["serverNowMs"] = now_ms
        st["overlayConnected"] = (now_ms - LAST_OVERLAY_SEEN_MS) < 4500
        return st


def materialize_running_time(now_ms):
    """Fold elapsed running time into currentSeconds (call with STATE_LOCK held)."""
    if LIVE_STATE["running"] and LIVE_STATE["currentSeconds"] > 0:
        elapsed = max(0, (now_ms - LIVE_STATE["updatedAtMs"]) // 1000)
        LIVE_STATE["currentSeconds"] = max(0, int(LIVE_STATE["currentSeconds"]) - int(elapsed))
        # Keep sub-second remainder so the countdown stays smooth
        LIVE_STATE["updatedAtMs"] = LIVE_STATE["updatedAtMs"] + int(elapsed) * 1000
    else:
        LIVE_STATE["updatedAtMs"] = now_ms


class TimerRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def _send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/v2/packs":
            packs = []
            if os.path.isdir(PACKS_DIR):
                for entry in sorted(os.listdir(PACKS_DIR)):
                    if not SAFE_ID_RE.match(entry):
                        continue
                    manifest_path = os.path.join(PACKS_DIR, entry, "pack.json")
                    if os.path.isfile(manifest_path):
                        try:
                            with open(manifest_path, "r", encoding="utf-8") as f:
                                packs.append(json.load(f))
                        except Exception:
                            pass
            packs.sort(key=lambda p: p.get("updatedAtMs", 0), reverse=True)
            self._send_json(200, {"packs": packs})
            return

        if parsed.path.startswith("/api/v2/packs/"):
            pack_id = parsed.path[len("/api/v2/packs/"):].strip("/")
            if SAFE_ID_RE.match(pack_id):
                manifest_path = os.path.join(PACKS_DIR, pack_id, "pack.json")
                if os.path.isfile(manifest_path):
                    try:
                        with open(manifest_path, "r", encoding="utf-8") as f:
                            self._send_json(200, json.load(f))
                        return
                    except Exception as exc:
                        self._send_json(500, {"error": str(exc)})
                        return
            self._send_json(404, {"error": "Pack not found"})
            return

        if parsed.path == "/api/v2/state":
            with STATE_LOCK:
                self._send_json(200, {
                    "serverVersion": V2_STATE["serverVersion"],
                    "v2State": V2_STATE["v2State"],
                    "events": list(V2_STATE["events"]),
                    "lastEvent": V2_STATE["lastEvent"],
                    "telemetry": dict(V2_STATE["telemetry"]),
                })
            return

        if parsed.path == "/api/state":
            if "role=overlay" in (parsed.query or ""):
                global LAST_OVERLAY_SEEN_MS
                LAST_OVERLAY_SEEN_MS = int(time.time() * 1000)
            self._send_json(200, get_effective_state())
            return

        if parsed.path == "/api/config":
            if os.path.isfile(CONFIG_PATH):
                try:
                    with open(CONFIG_PATH, "rb") as f:
                        data = f.read()
                    json.loads(data.decode("utf-8"))
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                except Exception as exc:
                    self._send_json(500, {"error": str(exc)})
            else:
                self._send_json(404, {"exists": False})
            return

        if parsed.path == "/":
            self.path = "/config.html"
        elif parsed.path in ("/overlay", "/overlay.html"):
            self.path = "/raccoon-cake-timer.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/v2/packs":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 50 * 1024 * 1024:
                    self.send_error(413, "Payload size out of bounds")
                    return
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                manifest = body.get("manifest")
                assets = body.get("assets") or {}
                if not isinstance(manifest, dict):
                    self._send_json(400, {"ok": False, "error": "Missing manifest object"})
                    return
                pack_id = str(manifest.get("id") or "").strip().lower()
                if not SAFE_ID_RE.match(pack_id):
                    self._send_json(400, {"ok": False, "error": "Invalid pack id"})
                    return
                pack_dir = os.path.join(PACKS_DIR, pack_id)
                os.makedirs(pack_dir, exist_ok=True)
                saved_assets = {}
                if isinstance(assets, dict):
                    for fname, data_url in assets.items():
                        fname_clean = str(fname).strip().lower()
                        if not SAFE_ASSET_RE.match(fname_clean):
                            continue
                        if isinstance(data_url, str) and "," in data_url:
                            _, b64 = data_url.split(",", 1)
                            raw_bytes = base64.b64decode(b64)
                            out_path = os.path.join(pack_dir, fname_clean)
                            with open(out_path, "wb") as f:
                                f.write(raw_bytes)
                            saved_assets[fname_clean] = f"packs/{pack_id}/{fname_clean}"
                manifest["updatedAtMs"] = int(time.time() * 1000)
                manifest_path = os.path.join(pack_dir, "pack.json")
                tmp_path = manifest_path + ".tmp"
                with open(tmp_path, "wb") as f:
                    f.write(json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"))
                os.replace(tmp_path, manifest_path)
                self._send_json(200, {"ok": True, "manifest": manifest, "savedAssets": saved_assets})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/v2/packs/delete":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                pack_id = str(body.get("id") or "").strip().lower()
                if not SAFE_ID_RE.match(pack_id):
                    self._send_json(400, {"ok": False, "error": "Invalid pack id"})
                    return
                pack_dir = os.path.join(PACKS_DIR, pack_id)
                if os.path.isdir(pack_dir):
                    shutil.rmtree(pack_dir)
                self._send_json(200, {"ok": True, "deleted": pack_id})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/v2/gemini/generate":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 4 * 1024 * 1024:
                    self._send_json(400, {"ok": False, "error": "Invalid payload"})
                    return
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                api_key = str(body.get("apiKey") or os.environ.get("GEMINI_API_KEY") or "").strip()
                task = str(body.get("task") or "image").strip().lower()
                prompt = str(body.get("prompt") or "").strip()
                if not api_key:
                    self._send_json(400, {"ok": False, "fallbackToManual": True, "error": "Brak klucza Google AI Studio API."})
                    return
                if not prompt:
                    self._send_json(400, {"ok": False, "error": "Brak promptu."})
                    return

                if task == "plan":
                    model = str(body.get("model") or "gemini-2.5-flash")
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
                    payload = {
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.6}
                    }
                else:
                    model = str(body.get("model") or "gemini-2.5-flash-image")
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
                    payload = {
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]}
                    }

                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST"
                )
                try:
                    with urllib.request.urlopen(req, timeout=60) as resp:
                        res_data = json.loads(resp.read().decode("utf-8"))
                except urllib.error.HTTPError as he:
                    err_txt = ""
                    try:
                        err_txt = he.read().decode("utf-8", errors="replace")[:400]
                    except Exception:
                        pass
                    self._send_json(200, {
                        "ok": False,
                        "fallbackToManual": True,
                        "statusCode": he.code,
                        "error": f"Google AI Studio zwróciło kod {he.code}. Użyj darmowego trybu Asystenta Nano Banana (kopiuj prompt → wklej obrazek). Szczegóły: {err_txt}"
                    })
                    return
                except Exception as exc:
                    self._send_json(200, {
                        "ok": False,
                        "fallbackToManual": True,
                        "error": f"Błąd połączenia z Google AI Studio: {exc}"
                    })
                    return

                candidates = res_data.get("candidates") or []
                parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
                if task == "plan":
                    text_out = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
                    self._send_json(200, {"ok": True, "text": text_out})
                    return

                for p in parts:
                    inline = p.get("inlineData") or p.get("inline_data") if isinstance(p, dict) else None
                    if isinstance(inline, dict) and inline.get("data"):
                        mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                        self._send_json(200, {"ok": True, "imageDataUrl": f"data:{mime};base64,{inline['data']}"})
                        return

                self._send_json(200, {
                    "ok": False,
                    "fallbackToManual": True,
                    "error": "Model nie zwrócił obrazu (limit darmowego tieru lub filtr bezpieczeństwa). Użyj darmowego trybu Asystenta Nano Banana."
                })
            except Exception as exc:
                self._send_json(400, {"ok": False, "fallbackToManual": True, "error": str(exc)})
            return

        if parsed.path == "/api/v2/telemetry":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if 0 < length <= 256 * 1024:
                    msg = json.loads(self.rfile.read(length).decode("utf-8"))
                    if isinstance(msg, dict) and msg.get("type"):
                        with STATE_LOCK:
                            V2_STATE["telemetry"][str(msg["type"])] = msg
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/v2/packs":
            packs = []
            if os.path.isdir(PACKS_DIR):
                for entry in sorted(os.listdir(PACKS_DIR)):
                    if not SAFE_ID_RE.match(entry):
                        continue
                    manifest_path = os.path.join(PACKS_DIR, entry, "pack.json")
                    if os.path.isfile(manifest_path):
                        try:
                            with open(manifest_path, "r", encoding="utf-8") as f:
                                packs.append(json.load(f))
                        except Exception:
                            pass
            packs.sort(key=lambda p: p.get("updatedAtMs", 0), reverse=True)
            self._send_json(200, {"packs": packs})
            return

        if parsed.path.startswith("/api/v2/packs/"):
            pack_id = parsed.path[len("/api/v2/packs/"):].strip("/")
            if SAFE_ID_RE.match(pack_id):
                manifest_path = os.path.join(PACKS_DIR, pack_id, "pack.json")
                if os.path.isfile(manifest_path):
                    try:
                        with open(manifest_path, "r", encoding="utf-8") as f:
                            self._send_json(200, json.load(f))
                        return
                    except Exception as exc:
                        self._send_json(500, {"error": str(exc)})
                        return
            self._send_json(404, {"error": "Pack not found"})
            return

        if parsed.path == "/api/v2/state":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 50 * 1024 * 1024:
                    self.send_error(413, "Payload size out of bounds")
                    return
                patch = json.loads(self.rfile.read(length).decode("utf-8"))
                now_ms = int(time.time() * 1000)
                with STATE_LOCK:
                    if isinstance(patch.get("v2State"), dict):
                        V2_STATE["v2State"] = patch["v2State"]
                        V2_STATE["serverVersion"] += 1
                        tmp = V2_CONFIG_PATH + ".tmp"
                        with open(tmp, "wb") as f:
                            f.write(json.dumps(patch["v2State"], ensure_ascii=False, indent=2).encode("utf-8"))
                        os.replace(tmp, V2_CONFIG_PATH)
                    ev = patch.get("event")
                    if isinstance(ev, dict):
                        ev_out = dict(ev)
                        ev_out["id"] = (V2_STATE["lastEvent"]["id"] + 1) if V2_STATE["lastEvent"] else 1
                        ev_out["ts"] = now_ms
                        V2_STATE["lastEvent"] = ev_out
                        V2_STATE["events"].append(ev_out)
                        if len(V2_STATE["events"]) > 30:
                            V2_STATE["events"] = V2_STATE["events"][-30:]
                    resp = {
                        "ok": True,
                        "serverVersion": V2_STATE["serverVersion"],
                        "lastEvent": V2_STATE["lastEvent"],
                    }
                self._send_json(200, resp)
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/state":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 2 * 1024 * 1024:
                    self.send_error(413, "Payload size out of bounds")
                    return
                raw = self.rfile.read(length)
                patch = json.loads(raw.decode("utf-8"))
                if not isinstance(patch, dict):
                    self.send_error(400, "State must be a JSON object")
                    return

                now_ms = int(time.time() * 1000)
                with STATE_LOCK:
                    # Deduplicate identical gift events broadcast by multiple open tabs within 2.5s
                    ev = patch.get("event")
                    if isinstance(ev, dict) and ev.get("dedupeKey"):
                        dk = str(ev["dedupeKey"])
                        # Prune old keys
                        cutoff = now_ms - 5000
                        for old_k in [k for k, ts in RECENT_EVENT_KEYS.items() if ts < cutoff]:
                            del RECENT_EVENT_KEYS[old_k]
                        if dk in RECENT_EVENT_KEYS:
                            # Duplicate gift already processed by another tab; return current state without bumping
                            st = dict(LIVE_STATE)
                            st["duplicate"] = True
                            st["serverNowMs"] = now_ms
                            self._send_json(200, st)
                            return
                        RECENT_EVENT_KEYS[dk] = now_ms

                    time_changed = any(k in patch for k in ("running", "currentSeconds", "addSeconds"))
                    if time_changed:
                        materialize_running_time(now_ms)

                    if "hasStarted" in patch:
                        LIVE_STATE["hasStarted"] = bool(patch["hasStarted"])
                    if "running" in patch:
                        LIVE_STATE["running"] = bool(patch["running"])
                    if "currentSeconds" in patch:
                        LIVE_STATE["currentSeconds"] = max(0, int(patch["currentSeconds"]))
                        LIVE_STATE["updatedAtMs"] = now_ms
                    if "maxSeconds" in patch:
                        LIVE_STATE["maxSeconds"] = max(1, int(patch["maxSeconds"]))
                    if "addSeconds" in patch:
                        add = max(0, int(patch["addSeconds"]))
                        new_val = int(LIVE_STATE["currentSeconds"]) + add
                        if patch.get("allowExceed", True):
                            if new_val > LIVE_STATE["maxSeconds"]:
                                LIVE_STATE["maxSeconds"] = new_val
                        else:
                            new_val = min(new_val, int(LIVE_STATE["maxSeconds"]))
                        LIVE_STATE["currentSeconds"] = new_val
                    if "bankedCoins" in patch:
                        LIVE_STATE["bankedCoins"] = max(0, int(patch["bankedCoins"]))
                    if "radio" in patch and (patch["radio"] is None or isinstance(patch["radio"], dict)):
                        LIVE_STATE["radio"] = patch["radio"]
                    if isinstance(ev, dict):
                        LIVE_STATE["lastEvent"] = {
                            "id": LIVE_STATE["version"] + 1,
                            "giftName": ev.get("giftName", "Prezent"),
                            "sender": ev.get("sender", ""),
                            "coins": int(ev.get("coins", 1)),
                            "count": int(ev.get("count", 1)),
                            "addedSeconds": int(ev.get("addedSeconds", 0)),
                            "originId": ev.get("originId", ""),
                            "ts": now_ms,
                        }
                        LIVE_STATE["events"].append(LIVE_STATE["lastEvent"])
                        if len(LIVE_STATE["events"]) > 25:
                            LIVE_STATE["events"] = LIVE_STATE["events"][-25:]
                    LIVE_STATE["version"] += 1

                self._send_json(200, get_effective_state())
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path != "/api/config":
            self.send_error(404, "Not found")
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 50 * 1024 * 1024:
                self.send_error(413, "Payload size out of bounds")
                return
            raw = self.rfile.read(length)
            obj = json.loads(raw.decode("utf-8"))
            if not isinstance(obj, dict):
                self.send_error(400, "Config must be a JSON object")
                return

            formatted = json.dumps(obj, ensure_ascii=False, indent=2).encode("utf-8")
            tmp_path = CONFIG_PATH + ".tmp"
            with open(tmp_path, "wb") as f:
                f.write(formatted)
            os.replace(tmp_path, CONFIG_PATH)

            with STATE_LOCK:
                LIVE_STATE["configVersion"] += 1
                cfg_ver = LIVE_STATE["configVersion"]

            self._send_json(200, {"ok": True, "path": "config.json", "bytes": len(formatted), "configVersion": cfg_ver})
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), TimerRequestHandler)
    app_url = f"http://localhost:{PORT}/config.html"
    obs_url = f"http://localhost:{PORT}/layer-border-alerts.html"
    print("========================================================")
    print("              SZOPOZEGAR - URUCHOMIONY!                 ")
    print("========================================================")
    print(f"  Panel sterowania (przeglądarka): {app_url}")
    print(f"  Link do TikTok LIVE Studio / OBS: {obs_url}")
    print(f"  Plik ustawień:                    {CONFIG_PATH}")
    print("  Nie zamykaj tego okna podczas transmisji.")
    print("========================================================")
    if AUTO_OPEN:
        threading.Timer(0.6, lambda: webbrowser.open(app_url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nZatrzymywanie serwera...")
        server.server_close()
