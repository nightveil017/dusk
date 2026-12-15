import ctypes
import ctypes.wintypes
import io
import json
import sys
import os
import queue
import re
import threading
import time
import urllib.request
import uvicorn
import webview
import subprocess
import socket
import traceback

from app import app, APP_DATA_DIR, API_TOKEN, resource_path, close_discord_rpc


def ensure_stdio():
    """В PyInstaller с console=False sys.stdout/sys.stderr равны None, что ломает uvicorn/logging."""
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")


ensure_stdio()

try:
    import tkinter as tk
except Exception:
    tk = None

try:
    import pystray
    from PIL import Image, ImageDraw, ImageTk
except Exception:
    pystray = None
    Image = None
    ImageDraw = None
    ImageTk = None

HOST = "127.0.0.1"
PORT = 18765
WINDOW_STATE_PATH = os.path.join(APP_DATA_DIR, "window_state.json")
LANG_PATH = os.path.join(APP_DATA_DIR, "lang.json")

TRAY_I18N = {
    "ru": {
        "idle": "Ничего не играет",
        "open": "Открыть",
        "mini": "Мини-плеер",
        "quit": "Выход",
    },
    "en": {
        "idle": "Nothing playing",
        "open": "Open",
        "mini": "Mini-player",
        "quit": "Exit",
    },
}


def load_app_lang() -> str:
    try:
        with open(LANG_PATH, "r", encoding="utf-8") as f:
            lang = json.load(f).get("lang", "ru")
            return "en" if lang == "en" else "ru"
    except Exception:
        return "ru"


def save_app_lang(lang: str):
    try:
        with open(LANG_PATH, "w", encoding="utf-8") as f:
            json.dump({"lang": "en" if lang == "en" else "ru"}, f)
    except Exception:
        pass
_INSTANCE_MUTEX = None


def find_own_hwnd(title: str = "Dusk"):
    """Находит HWND окна, принадлежащего именно текущему процессу Dusk."""
    user32 = ctypes.windll.user32
    my_pid = os.getpid()
    found = [0]

    WNDENUMPROC = ctypes.WINFUNCTYPE(ctypes.wintypes.BOOL, ctypes.wintypes.HWND, ctypes.wintypes.LPARAM)

    def _cb(hwnd, _lparam):
        pid = ctypes.wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value == my_pid:
            length = user32.GetWindowTextLengthW(hwnd)
            if length > 0:
                buf = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buf, length + 1)
                if buf.value == title:
                    found[0] = hwnd
                    return False
        return True

    try:
        user32.EnumWindows(WNDENUMPROC(_cb), 0)
    except Exception:
        pass
    return found[0] or user32.FindWindowW(None, title)


def acquire_single_instance():
    if "--restarting" in sys.argv:
        deadline = time.time() + 5.0
        while time.time() < deadline:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                if s.connect_ex((HOST, PORT)) != 0:
                    break
            time.sleep(0.1)
        time.sleep(0.2)
    global _INSTANCE_MUTEX
    kernel32 = ctypes.windll.kernel32
    _INSTANCE_MUTEX = kernel32.CreateMutexW(None, False, "Local\\DuskMusicPlayer_SingleInstance")
    if kernel32.GetLastError() == 183:
        try:
            req = urllib.request.Request(f"http://{HOST}:{PORT}/api/system/wakeup", method="POST")
            with urllib.request.urlopen(req, timeout=1.5):
                pass
        except Exception:
            hwnd = ctypes.windll.user32.FindWindowW(None, "Dusk")
            if hwnd:
                ctypes.windll.user32.ShowWindow(hwnd, 9)
                ctypes.windll.user32.SetForegroundWindow(hwnd)
        sys.exit(0)


def load_window_state() -> dict:
    state = {"width": 1320, "height": 840, "x": None, "y": None, "maximized": False}
    try:
        with open(WINDOW_STATE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        w = int(data.get("width", 1320))
        h = int(data.get("height", 840))
        if 640 <= w <= 5000:
            state["width"] = w
        if 480 <= h <= 3000:
            state["height"] = h
        state["maximized"] = bool(data.get("maximized", False))

        x, y = data.get("x"), data.get("y")
        if isinstance(x, int) and isinstance(y, int):
            u32 = ctypes.windll.user32
            vx, vy = u32.GetSystemMetrics(76), u32.GetSystemMetrics(77)
            vw, vh = u32.GetSystemMetrics(78), u32.GetSystemMetrics(79)
            if vx - 100 <= x <= vx + vw - 160 and vy - 40 <= y <= vy + vh - 120:
                state["x"] = x
                state["y"] = y
    except Exception:
        pass
    return state


ERROR_LOG_PATH = os.path.join(APP_DATA_DIR, "error.log")
_server_error = None


def run_server():
    global _server_error
    try:
        ensure_stdio()
        uvicorn.run(
            app,
            host=HOST,
            port=PORT,
            log_level="warning",
            log_config=None,
            access_log=False,
        )
    except Exception as e:
        _server_error = f"{type(e).__name__}: {e}"
        try:
            with open(ERROR_LOG_PATH, "a", encoding="utf-8") as f:
                f.write(f"\n--- {time.strftime('%Y-%m-%d %H:%M:%S')} ---\n")
                f.write(traceback.format_exc())
        except Exception:
            pass


def wait_for_server(timeout: float = 10.0) -> bool:
    deadline = time.time() + timeout
    req = urllib.request.Request(
        f"http://{HOST}:{PORT}/api/integrations",
        headers={"X-Dusk-Token": API_TOKEN},
    )
    while time.time() < deadline:
        if _server_error:
            return False
        try:
            with urllib.request.urlopen(req, timeout=0.5):
                return True
        except Exception:
            time.sleep(0.15)
    return False


def load_tray_image():
    ico_path = resource_path("dusk.ico")
    if os.path.exists(ico_path):
        try:
            return Image.open(ico_path)
        except Exception:
            pass

    img = Image.new("RGBA", (64, 64), (5, 6, 8, 255))
    draw = ImageDraw.Draw(img)
    draw.ellipse((14, 14, 50, 50), fill=(251, 191, 36, 255))
    draw.ellipse((24, 10, 56, 42), fill=(5, 6, 8, 255))
    return img


def _norm_hex(color: str, fallback: str = "#ef4444") -> str:
    if not color:
        return fallback
    c = color.strip()
    if re.fullmatch(r"#[0-9a-fA-F]{6}", c):
        return c
    m = re.match(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", c)
    if m:
        r, g, b = (max(0, min(255, int(x))) for x in m.groups())
        return f"#{r:02x}{g:02x}{b:02x}"
    return fallback


if pystray is not None:
    class DuskTrayIcon(pystray.Icon):
        def __init__(self, *args, on_left=None, on_right=None, **kwargs):
            super().__init__(*args, **kwargs)
            self._on_left = on_left
            self._on_right = on_right

        def _on_notify(self, wparam, lparam):
            if lparam == 0x0202 and self._on_left:   # WM_LBUTTONUP
                self._on_left()
                return 0
            if lparam == 0x0205 and self._on_right:  # WM_RBUTTONUP
                self._on_right()
                return 0
            return super()._on_notify(wparam, lparam)


class TrayWidget:
    """Компактный тёмный виджет трея в отдельном Tk-потоке (без второго WebView2)."""

    WIDTH = 296
    HEIGHT = 188

    def __init__(self, api):
        self.api = api
        self._q = queue.Queue()
        self._lang = load_app_lang()
        self._t = TRAY_I18N.get(self._lang, TRAY_I18N["ru"])
        self._state = {
            "title": "Dusk",
            "artist": self._t["idle"],
            "cover": "",
            "playing": False,
            "volume": 0.8,
            "accent": "#ef4444",
        }
        self._last_cover_url = None
        self._shown_at = 0.0
        self._vol_pct = 80
        self._accent = "#ef4444"
        self._photo = None
        self._fallback_photo = None
        if tk is not None:
            threading.Thread(target=self._run, daemon=True).start()

    def show(self):
        self._q.put(("show", None))

    def hide(self):
        self._q.put(("hide", None))

    def update_state(self, state: dict):
        if state:
            self._q.put(("state", dict(state)))

    def set_language(self, lang: str):
        self._q.put(("lang", "en" if lang == "en" else "ru"))

    def stop(self):
        self._q.put(("stop", None))

    def _make_placeholder(self):
        if Image is None or ImageTk is None:
            return None
        img = Image.new("RGBA", (46, 46), (20, 23, 34, 255))
        draw = ImageDraw.Draw(img)
        draw.ellipse((11, 11, 35, 35), fill=(251, 191, 36, 170))
        draw.ellipse((18, 8, 39, 29), fill=(20, 23, 34, 255))
        return ImageTk.PhotoImage(img)

    def _fetch_cover_async(self, url: str):
        if not url or Image is None or ImageTk is None:
            self._q.put(("cover", None))
            return

        def _worker():
            try:
                is_local = url.startswith("/") or url.startswith(f"http://{HOST}:{PORT}/")
                full_url = f"http://{HOST}:{PORT}{url}" if url.startswith("/") else url
                headers = {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                    "Referer": "https://music.youtube.com/",
                }
                if is_local:
                    headers["X-Dusk-Token"] = API_TOKEN
                req = urllib.request.Request(full_url, headers=headers)
                with urllib.request.urlopen(req, timeout=5) as resp:
                    data = resp.read()
                img = Image.open(io.BytesIO(data)).convert("RGBA").resize((46, 46), Image.LANCZOS)
                self._q.put(("cover", img))
            except Exception:
                self._q.put(("cover", None))

        threading.Thread(target=_worker, daemon=True).start()

    def _run(self):
        root = tk.Tk()
        root.withdraw()
        root.overrideredirect(True)
        root.attributes("-topmost", True)
        root.configure(bg="#242836")

        card = tk.Frame(root, bg="#0b0d13", padx=12, pady=11)
        card.pack(fill="both", expand=True, padx=1, pady=1)

        # Верх: обложка + текст + кнопки управления
        top = tk.Frame(card, bg="#0b0d13")
        top.pack(fill="x")

        self._fallback_photo = self._make_placeholder()
        cover_lbl = tk.Label(top, bg="#141722", bd=0, image=self._fallback_photo)
        cover_lbl.pack(side="left")

        ctrls = tk.Frame(top, bg="#0b0d13")
        ctrls.pack(side="right")

        def make_ctrl(text, cmd, bg="#171a24", fg="#e2e8f0", w=3):
            b = tk.Button(
                ctrls, text=text, command=cmd, width=w,
                bg=bg, fg=fg, activebackground="#242938", activeforeground="#ffffff",
                bd=0, relief="flat", cursor="hand2", font=("Segoe UI", 10, "bold"), pady=4
            )
            b.pack(side="left", padx=2)
            return b

        make_ctrl("⏮", lambda: self.api.tray_action("prev"))
        play_btn = make_ctrl("▶", lambda: self.api.tray_action("playPause"), bg=self._accent, fg="#ffffff")
        make_ctrl("⏭", lambda: self.api.tray_action("next"))

        meta = tk.Frame(top, bg="#0b0d13")
        meta.pack(side="left", fill="both", expand=True, padx=(10, 6))

        title_lbl = tk.Label(
            meta, text="Dusk", bg="#0b0d13", fg="#f8fafc",
            font=("Segoe UI", 10, "bold"), anchor="w"
        )
        title_lbl.pack(fill="x", pady=(4, 0))

        artist_lbl = tk.Label(
            meta, text=self._t["idle"], bg="#0b0d13", fg="#94a3b8",
            font=("Segoe UI", 9), anchor="w"
        )
        artist_lbl.pack(fill="x")

        # Середина: громкость
        vol_row = tk.Frame(card, bg="#0b0d13")
        vol_row.pack(fill="x", pady=(12, 10))

        mute_btn = tk.Button(
            vol_row, text="🔊", command=lambda: self.api.tray_action("mute"),
            bg="#0b0d13", fg="#94a3b8", activebackground="#0b0d13", activeforeground="#ffffff",
            bd=0, relief="flat", cursor="hand2", font=("Segoe UI", 9)
        )
        mute_btn.pack(side="left")

        slider_w = 196
        slider = tk.Canvas(vol_row, width=slider_w, height=18, bg="#0b0d13", highlightthickness=0, cursor="hand2")
        slider.pack(side="left", padx=6)

        vol_val = tk.Label(vol_row, text="80%", width=4, bg="#0b0d13", fg="#94a3b8", font=("Segoe UI", 9), anchor="e")
        vol_val.pack(side="right")

        def draw_slider(pct):
            slider.delete("all")
            pct = max(0, min(100, int(pct)))
            x = int((pct / 100.0) * (slider_w - 12)) + 6
            slider.create_line(6, 9, slider_w - 6, 9, fill="#242836", width=4, capstyle="round")
            if pct > 0:
                slider.create_line(6, 9, x, 9, fill=self._accent, width=4, capstyle="round")
            slider.create_oval(x - 5, 4, x + 5, 14, fill=self._accent, outline="#ffffff", width=1)
            vol_val.config(text=f"{pct}%")

        def on_slider(event):
            pct = max(0, min(100, int(((event.x - 6) / max(1, slider_w - 12)) * 100)))
            self._vol_pct = pct
            draw_slider(pct)
            self.api.tray_action("volume", pct / 100.0)

        slider.bind("<Button-1>", on_slider)
        slider.bind("<B1-Motion>", on_slider)
        draw_slider(self._vol_pct)

        # Прогресс-бар трека
        prog_w = 266
        prog_bar = tk.Canvas(card, width=prog_w, height=6, bg="#0b0d13", highlightthickness=0)
        prog_bar.pack(fill="x", pady=(0, 8))

        def draw_progress(ratio):
            prog_bar.delete("all")
            r = max(0.0, min(1.0, float(ratio or 0.0)))
            prog_bar.create_line(2, 3, prog_w - 2, 3, fill="#242836", width=3, capstyle="round")
            if r > 0.005:
                prog_bar.create_line(2, 3, max(4, int(r * (prog_w - 4)) + 2), 3, fill=self._accent, width=3, capstyle="round")

        draw_progress(0.0)

        # Низ: кнопки действий
        actions = tk.Frame(card, bg="#0b0d13")
        actions.pack(fill="x")

        def make_action(text, cmd, hover="#232838", danger=False):
            b = tk.Button(
                actions, text=text, command=cmd,
                bg="#151822", fg="#fca5a5" if danger else "#e2e8f0",
                activebackground=hover, activeforeground="#ffffff",
                bd=0, relief="flat", cursor="hand2", font=("Segoe UI", 9, "bold"), pady=6
            )
            b.pack(side="left", fill="x", expand=True, padx=3)
            b.bind("<Enter>", lambda _e: b.config(bg=hover))
            b.bind("<Leave>", lambda _e: b.config(bg="#151822"))
            return b

        btn_open = make_action(self._t["open"], lambda: self.api.tray_action("open"))
        btn_mini = make_action(self._t["mini"], lambda: self.api.tray_action("mini"))
        btn_quit = make_action(self._t["quit"], lambda: self.api.tray_action("quit"), hover="#7f1d1d", danger=True)

        def on_focus_out(_event):
            if time.time() - self._shown_at > 0.25:
                root.withdraw()

        root.bind("<FocusOut>", on_focus_out)

        def apply_state(s):
            self._state.update(s)
            self._accent = _norm_hex(self._state.get("accent"), self._accent)
            t = self._state.get("title") or "Dusk"
            raw_a = self._state.get("artist")
            a = self._t["idle"] if (not raw_a or raw_a in ("Ничего не играет", "Nothing playing")) else raw_a
            title_lbl.config(text=t if len(t) <= 14 else t[:13] + "…")
            artist_lbl.config(text=a if len(a) <= 17 else a[:16] + "…")
            play_btn.config(
                text="⏸" if self._state.get("playing") else "▶",
                bg=self._accent,
                activebackground=self._accent,
            )
            if isinstance(self._state.get("volume"), (int, float)):
                self._vol_pct = int(round(self._state["volume"] * 100))
                draw_slider(self._vol_pct)
            if isinstance(self._state.get("progress"), (int, float)):
                draw_progress(self._state["progress"])
            cover_url = self._state.get("cover") or ""
            if cover_url != self._last_cover_url:
                self._last_cover_url = cover_url
                self._fetch_cover_async(cover_url)

        def show_near_cursor():
            pt = ctypes.wintypes.POINT()
            ctypes.windll.user32.GetCursorPos(ctypes.byref(pt))
            sw = ctypes.windll.user32.GetSystemMetrics(0)
            sh = ctypes.windll.user32.GetSystemMetrics(1)
            w, h = self.WIDTH, self.HEIGHT
            x = max(8, min(pt.x - w // 2, sw - w - 12))
            y = max(8, pt.y - h - 14) if pt.y > h + 24 else min(sh - h - 12, pt.y + 14)
            root.geometry(f"{w}x{h}+{int(x)}+{int(y)}")
            self._shown_at = time.time()
            root.deiconify()
            root.lift()
            root.update_idletasks()
            try:
                hwnd = root.winfo_id()
                corner = ctypes.c_int(2)
                ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 33, ctypes.byref(corner), ctypes.sizeof(corner))
                GWL_EXSTYLE = -20
                WS_EX_TOOLWINDOW = 0x00000080
                WS_EX_APPWINDOW = 0x00040000
                style = ctypes.windll.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
                ctypes.windll.user32.SetWindowLongW(hwnd, GWL_EXSTYLE, (style | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW)
                ctypes.windll.user32.SetForegroundWindow(hwnd)
            except Exception:
                pass
            root.focus_force()

        def poll():
            try:
                while True:
                    cmd, payload = self._q.get_nowait()
                    if cmd == "show":
                        show_near_cursor()
                    elif cmd == "hide":
                        root.withdraw()
                    elif cmd == "state":
                        apply_state(payload)
                    elif cmd == "lang":
                        self._lang = payload
                        self._t = TRAY_I18N.get(self._lang, TRAY_I18N["ru"])
                        btn_open.config(text=self._t["open"])
                        btn_mini.config(text=self._t["mini"])
                        btn_quit.config(text=self._t["quit"])
                        apply_state({})
                    elif cmd == "cover":
                        if payload is not None and ImageTk is not None:
                            self._photo = ImageTk.PhotoImage(payload)
                            cover_lbl.config(image=self._photo)
                        elif self._fallback_photo is not None:
                            cover_lbl.config(image=self._fallback_photo)
                    elif cmd == "stop":
                        root.destroy()
                        return
            except queue.Empty:
                pass
            root.after(30, poll)

        root.after(30, poll)
        root.mainloop()


WM_HOTKEY = 0x0312
WM_RELOAD_HOTKEYS = 0x0401
MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_NOREPEAT = 0x4000

VK_MAP = {
    "Space": 0x20, "ArrowLeft": 0x25, "ArrowUp": 0x26,
    "ArrowRight": 0x27, "ArrowDown": 0x28,
    "Equal": 0xBB, "Minus": 0xBD,
    "MediaPlayPause": 0xB3, "MediaNextTrack": 0xB0,
    "MediaPrevTrack": 0xB1, "MediaStop": 0xB2,
}
MEDIA_KEYS = {"MediaPlayPause", "MediaNextTrack", "MediaPrevTrack", "MediaStop"}

GLOBAL_ACTIONS = {
    "playPause": "togglePlay()",
    "nextTrack": "nextTrack()",
    "prevTrack": "prevTrack()",
    "volUp": "changeVolume(0.1)",
    "volDown": "changeVolume(-0.1)",
    "mute": "toggleMute()",
    "duck": "toggleDuck()",
}


def parse_hotkey_combo(combo: str):
    if not combo:
        return None
    mods = MOD_NOREPEAT
    vk = None
    for part in combo.split("+"):
        p = part.strip()
        if p == "Ctrl":
            mods |= MOD_CONTROL
        elif p == "Alt":
            mods |= MOD_ALT
        elif p == "Shift":
            mods |= MOD_SHIFT
        elif p in VK_MAP:
            vk = VK_MAP[p]
        elif p.startswith("Key") and len(p) == 4:
            vk = ord(p[3].upper())
        elif p.startswith("Digit") and len(p) == 6:
            vk = ord(p[5])
        elif p.startswith("F") and p[1:].isdigit():
            num = int(p[1:])
            if 1 <= num <= 12:
                vk = 0x6F + num
    if vk is None:
        return None
    is_media = any(p.strip() in MEDIA_KEYS for p in combo.split("+"))
    if mods == MOD_NOREPEAT and not is_media:
        return None
    return mods, vk


class WindowAPI:
    def __init__(self):
        self._window = None
        self._tray = None
        self._tray_widget = None
        self._maximized = False
        self._normal_rect = None
        self._normal_style = None
        self._mini_mode = False
        self._mini_pinned = True
        self._hk_thread_id = None
        self._hk_enabled = True
        self._hk_bindings = {
            "playPause": "Ctrl+Alt+Space",
            "nextTrack": "Ctrl+Alt+ArrowRight",
            "prevTrack": "Ctrl+Alt+ArrowLeft",
            "volUp": "Ctrl+Alt+ArrowUp",
            "volDown": "Ctrl+Alt+ArrowDown",
            "mute": "Ctrl+Alt+KeyM",
            "duck": "Ctrl+Alt+KeyD",
        }

    def sync_tray_state(self, state):
        if self._tray_widget:
            self._tray_widget.update_state(state or {})

    def show_tray_widget(self):
        if self._window:
            threading.Thread(
                target=lambda: self._window.evaluate_js("window.pushTrayWidgetState && window.pushTrayWidgetState()"),
                daemon=True,
            ).start()
        if self._tray_widget:
            self._tray_widget.show()

    def hide_tray_widget(self):
        if self._tray_widget:
            self._tray_widget.hide()

    def tray_action(self, action, val=None):
        mw = self._window
        if action == "open":
            self.hide_tray_widget()
            self.show_window()
        elif action == "mini":
            self.hide_tray_widget()
            if mw:
                self.show_window()
                threading.Thread(target=lambda: mw.evaluate_js("toggleMiniMode(true)"), daemon=True).start()
        elif action == "quit":
            self.hide_tray_widget()
            threading.Thread(target=self.quit_app, daemon=True).start()
        elif mw:
            js_map = {
                "playPause": "togglePlay()",
                "next": "nextTrack()",
                "prev": "prevTrack()",
                "mute": "toggleMute()",
            }
            code = f"setVolume({float(val):.2f})" if (action == "volume" and val is not None) else js_map.get(action)
            if code:
                threading.Thread(target=lambda: mw.evaluate_js(code), daemon=True).start()

    def set_global_hotkeys(self, enabled: bool, bindings: dict):
        self._hk_enabled = bool(enabled)
        self._hk_bindings = dict(bindings or {})
        if self._hk_thread_id:
            ctypes.windll.user32.PostThreadMessageW(
                self._hk_thread_id, WM_RELOAD_HOTKEYS, 0, 0
            )
        return True

    def toggle_mini_mode(self, enable: bool, pinned: bool = True, pos=None):
        enable = bool(enable)
        self._mini_pinned = bool(pinned)
        if enable == self._mini_mode:
            return self._mini_mode
        self._mini_mode = enable

        def _apply():
            user32 = ctypes.windll.user32
            user32.FindWindowW.restype = ctypes.wintypes.HWND
            user32.SetWindowPos.argtypes = [
                ctypes.wintypes.HWND, ctypes.c_void_p,
                ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_uint
            ]
            hwnd = find_own_hwnd("Dusk")
            if not hwnd:
                return

            GWL_STYLE = -16
            WS_CAPTION = 0x00C00000
            WS_THICKFRAME = 0x00040000
            SWP_FRAMECHANGED = 0x0020
            SWP_SHOWWINDOW = 0x0040

            try:
                scale = user32.GetDpiForWindow(hwnd) / 96.0
            except Exception:
                scale = 1.0

            if enable:
                if user32.IsZoomed(hwnd):
                    user32.ShowWindow(hwnd, 9)
                rect = ctypes.wintypes.RECT()
                user32.GetWindowRect(hwnd, ctypes.byref(rect))
                self._normal_rect = (
                    rect.left, rect.top,
                    max(920, rect.right - rect.left),
                    max(620, rect.bottom - rect.top)
                )
                style = user32.GetWindowLongW(hwnd, GWL_STYLE)
                self._normal_style = style
                user32.SetWindowLongW(hwnd, GWL_STYLE, style & ~(WS_CAPTION | WS_THICKFRAME))
                w, h = int(390 * scale), int(84 * scale)
                if isinstance(pos, (list, tuple)) and len(pos) == 2:
                    mx, my = int(pos[0]), int(pos[1])
                else:
                    mx, my = rect.left, rect.top
                z_order = ctypes.c_void_p(-1 if self._mini_pinned else -2)
                user32.SetWindowPos(hwnd, z_order, mx, my, w, h, SWP_FRAMECHANGED | SWP_SHOWWINDOW)
                try:
                    corner = ctypes.c_int(2)
                    ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 33, ctypes.byref(corner), ctypes.sizeof(corner))
                except Exception:
                    pass
            else:
                if self._normal_style is not None:
                    user32.SetWindowLongW(hwnd, GWL_STYLE, self._normal_style)
                x, y, w, h = self._normal_rect or (120, 120, 1320, 840)
                user32.SetWindowPos(hwnd, ctypes.c_void_p(-2), x, y, w, h, SWP_FRAMECHANGED | SWP_SHOWWINDOW)
                try:
                    dark = ctypes.c_int(1)
                    ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(dark), ctypes.sizeof(dark))
                except Exception:
                    pass

        threading.Thread(target=_apply, daemon=True).start()
        return self._mini_mode

    def set_mini_pinned(self, pinned: bool):
        self._mini_pinned = bool(pinned)

        def _pin():
            user32 = ctypes.windll.user32
            user32.FindWindowW.restype = ctypes.wintypes.HWND
            user32.SetWindowPos.argtypes = [
                ctypes.wintypes.HWND, ctypes.c_void_p,
                ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_uint
            ]
            hwnd = find_own_hwnd("Dusk")
            if hwnd and self._mini_mode:
                z_order = ctypes.c_void_p(-1 if self._mini_pinned else -2)
                user32.SetWindowPos(hwnd, z_order, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010)

        threading.Thread(target=_pin, daemon=True).start()
        return self._mini_pinned

    def start_drag(self):
        def _drag():
            user32 = ctypes.windll.user32
            user32.FindWindowW.restype = ctypes.wintypes.HWND
            hwnd = find_own_hwnd("Dusk")
            if not hwnd:
                return
            pt = ctypes.wintypes.POINT()
            rect = ctypes.wintypes.RECT()
            user32.GetCursorPos(ctypes.byref(pt))
            user32.GetWindowRect(hwnd, ctypes.byref(rect))
            ox, oy = pt.x - rect.left, pt.y - rect.top
            SWP_FLAGS = 0x0001 | 0x0004 | 0x0010
            while user32.GetAsyncKeyState(0x01) & 0x8000:
                user32.GetCursorPos(ctypes.byref(pt))
                user32.SetWindowPos(hwnd, None, pt.x - ox, pt.y - oy, 0, 0, SWP_FLAGS)
                time.sleep(0.008)
            if self._mini_mode and self._window:
                user32.GetWindowRect(hwnd, ctypes.byref(rect))
                try:
                    self._window.evaluate_js(f"saveMiniPos({rect.left}, {rect.top})")
                except Exception:
                    pass

        threading.Thread(target=_drag, daemon=True).start()
        return True

    def pick_music_folder(self):
        if not self._window:
            return ""
        dlg_type = getattr(webview, "FOLDER_DIALOG", 20)
        try:
            res = self._window.create_file_dialog(dlg_type)
            if res and len(res) > 0:
                return res[0]
        except Exception:
            pass
        return ""

    def minimize(self):
        if self._window:
            self._window.minimize()

    def toggle_maximize(self):
        if not self._window:
            return False
        if self._maximized:
            self._window.restore()
            self._maximized = False
        else:
            self._window.maximize()
            self._maximized = True
        return self._maximized

    def save_window_state(self):
        if self._mini_mode:
            return
        try:
            u32 = ctypes.windll.user32
            hwnd = find_own_hwnd("Dusk")
            if not hwnd or not u32.IsWindowVisible(hwnd) or u32.IsIconic(hwnd):
                return
            is_max = bool(u32.IsZoomed(hwnd))
            prev = load_window_state()
            if is_max:
                prev["maximized"] = True
                data = prev
            else:
                rect = ctypes.wintypes.RECT()
                u32.GetWindowRect(hwnd, ctypes.byref(rect))
                w = rect.right - rect.left
                h = rect.bottom - rect.top
                if w < 640 or h < 480 or rect.left < -10000:
                    return
                data = {
                    "x": int(rect.left),
                    "y": int(rect.top),
                    "width": int(w),
                    "height": int(h),
                    "maximized": False,
                }
            with open(WINDOW_STATE_PATH, "w", encoding="utf-8") as f:
                json.dump(data, f)
        except Exception:
            pass

    def show_window(self):
        if self._window:
            self._window.show()
            try:
                self._window.restore()
            except Exception:
                pass
            try:
                hwnd = find_own_hwnd("Dusk")
                if hwnd:
                    ctypes.windll.user32.ShowWindow(hwnd, 9)
                    ctypes.windll.user32.SetForegroundWindow(hwnd)
            except Exception:
                pass
            threading.Thread(
                target=lambda: self._window.evaluate_js("window.setWindowHidden && window.setWindowHidden(false)"),
                daemon=True,
            ).start()

    def close_window(self, minimize_to_tray: bool = True):
        self.save_window_state()
        if minimize_to_tray and self._tray is not None and self._window:
            threading.Thread(
                target=lambda: self._window.evaluate_js("window.setWindowHidden && window.setWindowHidden(true)"),
                daemon=True,
            ).start()
            self._window.hide()
            return
        self.quit_app()

    def set_language(self, lang: str):
        save_app_lang(lang)
        if self._tray_widget:
            self._tray_widget.set_language(lang)
        return True

    def restart_app(self):
        def _restart():
            global _INSTANCE_MUTEX
            self.save_window_state()
            close_discord_rpc()
            if self._tray_widget:
                try:
                    self._tray_widget.stop()
                except Exception:
                    pass
            if self._tray:
                try:
                    self._tray.stop()
                except Exception:
                    pass
            if _INSTANCE_MUTEX:
                try:
                    ctypes.windll.kernel32.CloseHandle(_INSTANCE_MUTEX)
                except Exception:
                    pass
                _INSTANCE_MUTEX = None

            if getattr(sys, "frozen", False):
                cmd = [sys.executable, "--restarting"]
            else:
                args = [a for a in sys.argv if a != "--restarting"]
                cmd = [sys.executable, *args, "--restarting"]

            work_dir = os.path.dirname(os.path.abspath(sys.executable)) if getattr(sys, "frozen", False) else os.getcwd()
            try:
                subprocess.Popen(cmd, cwd=work_dir)
            except Exception:
                subprocess.Popen(cmd)
            os._exit(0)

        threading.Thread(target=_restart, daemon=True).start()
        return True

    def quit_app(self):
        self.save_window_state()
        close_discord_rpc()
        if self._tray_widget:
            try:
                self._tray_widget.stop()
            except Exception:
                pass
        if self._tray:
            try:
                self._tray.stop()
            except Exception:
                pass
        if self._window:
            try:
                self._window.destroy()
            except Exception:
                pass
        os._exit(0)


def start_tray(api: WindowAPI):
    if pystray is None or Image is None:
        return

    tray_icon = DuskTrayIcon(
        "Dusk",
        load_tray_image(),
        "Dusk",
        on_left=api.show_window,
        on_right=api.show_tray_widget,
    )
    api._tray = tray_icon
    tray_icon.run()


def hotkey_loop(api_obj: WindowAPI):
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    msg = ctypes.wintypes.MSG()
    user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 0)
    api_obj._hk_thread_id = kernel32.GetCurrentThreadId()
    id_to_js = {}

    def reload_all():
        for hk_id in list(id_to_js.keys()):
            user32.UnregisterHotKey(None, hk_id)
        id_to_js.clear()
        if not api_obj._hk_enabled:
            return
        hk_id = 1
        for action, combo in api_obj._hk_bindings.items():
            js_code = GLOBAL_ACTIONS.get(action)
            parsed = parse_hotkey_combo(combo)
            if js_code and parsed:
                mods, vk = parsed
                if user32.RegisterHotKey(None, hk_id, mods, vk):
                    id_to_js[hk_id] = js_code
                    hk_id += 1

    reload_all()
    while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
        if msg.message == WM_RELOAD_HOTKEYS:
            reload_all()
        elif msg.message == WM_HOTKEY:
            js_code = id_to_js.get(msg.wParam)
            if js_code and api_obj._window:
                try:
                    api_obj._window.evaluate_js(js_code)
                except Exception:
                    pass


if __name__ == "__main__":
    acquire_single_instance()

    storage_dir = os.path.join(APP_DATA_DIR, "storage")
    os.makedirs(storage_dir, exist_ok=True)

    api = WindowAPI()
    api._tray_widget = TrayWidget(api)

    @app.post("/api/system/wakeup")
    def wakeup_window():
        api.show_window()
        return {"ok": True}

    server_thread = threading.Thread(target=run_server, daemon=True)
    server_thread.start()
    if not wait_for_server():
        msg = _server_error or "Локальный сервер Dusk не ответил вовремя."
        try:
            ctypes.windll.user32.MessageBoxW(
                0,
                f"Не удалось запустить локальный сервер Dusk:\n{msg}\n\nПодробности: {ERROR_LOG_PATH}",
                "Dusk — Ошибка запуска",
                0x10,
            )
        except Exception:
            pass
        sys.exit(1)

    win_state = load_window_state()
    window = webview.create_window(
        title="Dusk",
        url=f"http://{HOST}:{PORT}",
        width=win_state["width"],
        height=win_state["height"],
        x=win_state["x"],
        y=win_state["y"],
        min_size=(340, 80),
        background_color="#090a0f",
        js_api=api,
    )
    api._window = window

    def on_closing():
        api.save_window_state()
        if api._tray is not None:
            window.hide()
            return False

    window.events.closing += on_closing

    def apply_dark_titlebar():
        time.sleep(0.3)
        hwnd = find_own_hwnd("Dusk")
        if hwnd:
            val = ctypes.c_int(1)
            ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(val), ctypes.sizeof(val))
        if win_state.get("maximized"):
            try:
                window.maximize()
            except Exception:
                pass

    tray_thread = threading.Thread(target=start_tray, args=(api,), daemon=True)
    tray_thread.start()

    hk_thread = threading.Thread(target=hotkey_loop, args=(api,), daemon=True)
    hk_thread.start()

    webview.start(apply_dark_titlebar, private_mode=False, storage_path=storage_dir)