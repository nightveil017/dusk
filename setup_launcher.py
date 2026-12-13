import ctypes
import json
import os
import subprocess
import sys
import threading
import winreg
import zipfile
import webview

from version import APP_VERSION

APP_NAME = "Dusk"
PAYLOAD_NAME = "Dusk_update.zip"

HTML = """<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; user-select: none; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: #0b0d13; color: #f8fafc;
    font-family: 'Segoe UI', system-ui, sans-serif;
  }
  .wrap {
    width: 100%; height: 100%; display: flex; flex-direction: column;
    background: radial-gradient(circle at 12% 0%, rgba(239,68,68,0.22), #0b0d13 55%);
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 12px;
    overflow: hidden;
  }
  .titlebar {
    height: 40px; padding: 0 12px 0 16px;
    display: flex; align-items: center; justify-content: space-between;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }
  .brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #e2e8f0; }
  .moon {
    width: 18px; height: 18px; border-radius: 50%;
    background: radial-gradient(circle at 70% 35%, #0b0d13 44%, #fbbf24 46%);
  }
  .close-btn {
    width: 28px; height: 28px; border: none; border-radius: 7px;
    background: transparent; color: #94a3b8; font-size: 16px; cursor: pointer;
  }
  .close-btn:hover { background: rgba(239,68,68,0.22); color: #fca5a5; }

  .content { flex: 1; padding: 20px 22px 18px; display: flex; flex-direction: column; gap: 16px; }
  h1 { font-size: 20px; font-weight: 700; }
  .sub { font-size: 12.5px; color: #94a3b8; margin-top: 3px; }

  .label { font-size: 12px; color: #cbd5e1; margin-bottom: 6px; font-weight: 600; }
  .path-row { display: flex; gap: 8px; }
  .path-input {
    flex: 1; padding: 9px 11px; border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04);
    color: #f8fafc; font-size: 12.5px; outline: none; user-select: text;
  }
  .path-input:focus { border-color: #ef4444; }
  .btn-sec {
    padding: 0 14px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12);
    background: rgba(255,255,255,0.06); color: #e2e8f0; font-size: 12.5px; font-weight: 600;
    cursor: pointer; transition: 0.15s;
  }
  .btn-sec:hover { background: rgba(255,255,255,0.12); }

  .checks { display: flex; flex-direction: column; gap: 9px; margin-top: 2px; }
  .chk {
    display: flex; align-items: center; gap: 9px;
    font-size: 13px; color: #cbd5e1; cursor: pointer;
  }
  .chk input { width: 15px; height: 15px; accent-color: #ef4444; cursor: pointer; }

  .prog-box { display: none; flex-direction: column; gap: 8px; margin-top: auto; }
  .prog-track { width: 100%; height: 6px; border-radius: 6px; background: rgba(255,255,255,0.1); overflow: hidden; }
  .prog-fill { width: 0%; height: 100%; background: #ef4444; transition: width 0.15s; }
  .prog-text { font-size: 12px; color: #94a3b8; display: flex; justify-content: space-between; }

  .err { display: none; font-size: 12px; color: #fca5a5; background: rgba(239,68,68,0.14); padding: 8px 10px; border-radius: 8px; }

  .footer { margin-top: auto; display: flex; justify-content: flex-end; gap: 10px; }
  .btn-main {
    padding: 10px 22px; border-radius: 9px; border: none;
    background: #ef4444; color: #fff; font-size: 13px; font-weight: 700;
    cursor: pointer; transition: 0.15s;
  }
  .btn-main:hover { filter: brightness(1.1); }
  .btn-main:disabled { opacity: 0.5; cursor: default; filter: none; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="titlebar pywebview-drag-region">
      <div class="brand"><div class="moon"></div>Установка Dusk</div>
      <button class="close-btn" onclick="closeApp()" title="Закрыть">✕</button>
    </div>

    <div class="content">
      <div>
        <h1>Добро пожаловать в Dusk</h1>
        <div class="sub">Выберите папку для установки плеера и нужные ярлыки.</div>
      </div>

      <div>
        <div class="label">Папка установки</div>
        <div class="path-row">
          <input class="path-input" id="pathInput" type="text" />
          <button class="btn-sec" id="browseBtn" onclick="browse()">Обзор…</button>
        </div>
      </div>

      <div class="checks" id="checksBox">
        <label class="chk"><input type="checkbox" id="chkDesktop" checked /> Создать ярлык на Рабочем столе</label>
        <label class="chk"><input type="checkbox" id="chkStart" checked /> Добавить в меню «Пуск»</label>
        <label class="chk"><input type="checkbox" id="chkLaunch" checked /> Запустить Dusk после установки</label>
      </div>

      <div class="err" id="errBox"></div>

      <div class="prog-box" id="progBox">
        <div class="prog-track"><div class="prog-fill" id="progFill"></div></div>
        <div class="prog-text"><span id="progStatus">Подготовка…</span><span id="progPct">0%</span></div>
      </div>

      <div class="footer">
        <button class="btn-main" id="installBtn" onclick="startInstall()">Установить</button>
      </div>
    </div>
  </div>

<script>
  let done = false;

  window.addEventListener('pywebviewready', async () => {
    const defPath = await window.pywebview.api.get_default_path();
    document.getElementById('pathInput').value = defPath;
  });

  async function browse() {
    const picked = await window.pywebview.api.pick_folder(document.getElementById('pathInput').value);
    if (picked) document.getElementById('pathInput').value = picked;
  }

  function closeApp() {
    window.pywebview?.api?.close();
  }

  function setProgress(pct, text) {
    document.getElementById('progFill').style.width = pct + '%';
    document.getElementById('progPct').innerText = pct + '%';
    document.getElementById('progStatus').innerText = text;
  }

  function onInstallDone() {
    done = true;
    setProgress(100, 'Установка завершена!');
    const btn = document.getElementById('installBtn');
    btn.disabled = false;
    btn.innerText = 'Готово';
  }

  function onInstallError(msg) {
    const err = document.getElementById('errBox');
    err.style.display = 'block';
    err.innerText = 'Ошибка: ' + msg;
    document.getElementById('installBtn').disabled = false;
    document.getElementById('browseBtn').disabled = false;
    document.getElementById('pathInput').disabled = false;
  }

  function startInstall() {
    if (done) { closeApp(); return; }
    const target = document.getElementById('pathInput').value.trim();
    if (!target) return;

    document.getElementById('errBox').style.display = 'none';
    document.getElementById('progBox').style.display = 'flex';
    document.getElementById('installBtn').disabled = true;
    document.getElementById('browseBtn').disabled = true;
    document.getElementById('pathInput').disabled = true;

    window.pywebview.api.install(
      target,
      document.getElementById('chkDesktop').checked,
      document.getElementById('chkStart').checked,
      document.getElementById('chkLaunch').checked
    );
  }
</script>
</body>
</html>"""


def resource_path(name: str) -> str:
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, name)


def _ps_quote(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def create_shortcut(lnk_path: str, target_exe: str, work_dir: str, icon_path: str):
    os.makedirs(os.path.dirname(lnk_path), exist_ok=True)
    ps = (
        f"$s = (New-Object -ComObject WScript.Shell).CreateShortcut({_ps_quote(lnk_path)});"
        f"$s.TargetPath = {_ps_quote(target_exe)};"
        f"$s.WorkingDirectory = {_ps_quote(work_dir)};"
        f"$s.IconLocation = {_ps_quote(icon_path)};"
        "$s.Save()"
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps],
        creationflags=subprocess.CREATE_NO_WINDOW,
        check=False,
    )


def register_uninstall(target_dir: str, exe_path: str, icon_path: str):
    uninst_bat = os.path.join(target_dir, "uninstall.bat")
    desktop_lnk = os.path.join(os.path.expanduser("~"), "Desktop", f"{APP_NAME}.lnk")
    start_lnk = os.path.join(
        os.environ.get("APPDATA", ""),
        "Microsoft", "Windows", "Start Menu", "Programs", f"{APP_NAME}.lnk",
    )
    bat_code = f"""@echo off
chcp 65001 >nul
taskkill /f /im Dusk.exe >nul 2>&1
del /f /q "{desktop_lnk}" >nul 2>&1
del /f /q "{start_lnk}" >nul 2>&1
reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{APP_NAME}" /f >nul 2>&1
start "" /b cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q \\"{target_dir}\\""
"""
    with open(uninst_bat, "w", encoding="utf-8") as f:
        f.write(bat_code)

    key_path = rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{APP_NAME}"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key_path) as k:
        winreg.SetValueEx(k, "DisplayName", 0, winreg.REG_SZ, APP_NAME)
        winreg.SetValueEx(k, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
        winreg.SetValueEx(k, "Publisher", 0, winreg.REG_SZ, "Dusk")
        winreg.SetValueEx(k, "InstallLocation", 0, winreg.REG_SZ, target_dir)
        winreg.SetValueEx(k, "DisplayIcon", 0, winreg.REG_SZ, icon_path)
        winreg.SetValueEx(k, "UninstallString", 0, winreg.REG_SZ, f'"{uninst_bat}"')


class SetupAPI:
    def __init__(self):
        self._window = None

    def get_default_path(self):
        base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
        return os.path.join(base, APP_NAME)

    def pick_folder(self, current_path=""):
        if not self._window:
            return ""
        start_dir = current_path if os.path.isdir(current_path) else os.path.dirname(current_path)
        if not os.path.isdir(start_dir):
            start_dir = os.path.expanduser("~")
        dlg_type = getattr(webview, "FOLDER_DIALOG", 20)
        res = self._window.create_file_dialog(dlg_type, directory=start_dir)
        if res and len(res) > 0:
            chosen = res[0]
            if os.path.basename(chosen).lower() != APP_NAME.lower():
                chosen = os.path.join(chosen, APP_NAME)
            return chosen
        return ""

    def close(self):
        if self._window:
            self._window.destroy()
        os._exit(0)

    def _js(self, code: str):
        if self._window:
            try:
                self._window.evaluate_js(code)
            except Exception:
                pass

    def install(self, target_dir: str, mk_desktop: bool, mk_start: bool, launch_after: bool):
        def _worker():
            try:
                zip_path = resource_path(PAYLOAD_NAME)
                if not os.path.exists(zip_path):
                    raise FileNotFoundError(f"Архив {PAYLOAD_NAME} не найден внутри установщика")

                self._js("setProgress(5, 'Закрытие запущенного Dusk…')")
                subprocess.run(
                    ["taskkill", "/f", "/im", "Dusk.exe"],
                    creationflags=subprocess.CREATE_NO_WINDOW,
                    check=False,
                )

                os.makedirs(target_dir, exist_ok=True)
                with zipfile.ZipFile(zip_path, "r") as zf:
                    members = zf.infolist()
                    total = max(1, len(members))
                    for i, m in enumerate(members, 1):
                        zf.extract(m, target_dir)
                        pct = 10 + int((i / total) * 75)
                        if i % 5 == 0 or i == total:
                            self._js(f"setProgress({pct}, 'Распаковка файлов…')")

                exe_path = os.path.join(target_dir, "Dusk.exe")
                if not os.path.exists(exe_path):
                    for root_d, _, files in os.walk(target_dir):
                        if "Dusk.exe" in files:
                            exe_path = os.path.join(root_d, "Dusk.exe")
                            break

                ico_path = os.path.join(target_dir, "dusk.ico")
                if not os.path.exists(ico_path):
                    ico_path = exe_path

                self._js("setProgress(90, 'Создание ярлыков…')")
                if mk_desktop:
                    desktop_lnk = os.path.join(os.path.expanduser("~"), "Desktop", f"{APP_NAME}.lnk")
                    create_shortcut(desktop_lnk, exe_path, os.path.dirname(exe_path), ico_path)
                if mk_start:
                    start_lnk = os.path.join(
                        os.environ.get("APPDATA", ""),
                        "Microsoft", "Windows", "Start Menu", "Programs", f"{APP_NAME}.lnk",
                    )
                    create_shortcut(start_lnk, exe_path, os.path.dirname(exe_path), ico_path)

                self._js("setProgress(96, 'Регистрация в Windows…')")
                register_uninstall(target_dir, exe_path, ico_path)

                self._js("onInstallDone()")

                if launch_after and os.path.exists(exe_path):
                    subprocess.Popen([exe_path], cwd=os.path.dirname(exe_path))
                    self.close()
            except Exception as e:
                self._js(f"onInstallError({json.dumps(str(e))})")

        threading.Thread(target=_worker, daemon=True).start()


if __name__ == "__main__":
    api = SetupAPI()
    win = webview.create_window(
        "Установка Dusk",
        html=HTML,
        width=500,
        height=390,
        frameless=True,
        resizable=False,
        background_color="#0b0d13",
        js_api=api,
    )
    api._window = win

    def on_start():
        hwnd = ctypes.windll.user32.FindWindowW(None, "Установка Dusk")
        if hwnd:
            corner = ctypes.c_int(2)
            ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 33, ctypes.byref(corner), ctypes.sizeof(corner))

    webview.start(on_start)