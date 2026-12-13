import os
import tempfile
import unittest
from unittest.mock import patch

import app as dusk_app
import desktop as dusk_desktop
from version import APP_VERSION


class TestVersionAndHelpers(unittest.TestCase):
    def test_version_sync(self):
        self.assertEqual(dusk_app.APP_VERSION, APP_VERSION)
        self.assertRegex(APP_VERSION, r"^\d+\.\d+\.\d+$")

    def test_parse_version(self):
        self.assertEqual(dusk_app.parse_version("v0.6.0"), (0, 6, 0))
        self.assertGreater(dusk_app.parse_version("0.6.0"), dusk_app.parse_version("0.5.1"))
        self.assertEqual(dusk_app.parse_version(""), (0,))

    def test_format_duration_sec(self):
        self.assertEqual(dusk_app.format_duration_sec(0), "")
        self.assertEqual(dusk_app.format_duration_sec(None), "")
        self.assertEqual(dusk_app.format_duration_sec(65), "1:05")
        self.assertEqual(dusk_app.format_duration_sec(200), "3:20")

    def test_is_ai_generated(self):
        self.assertTrue(dusk_app.is_ai_generated("Song (AI Cover)", "Artist"))
        self.assertTrue(dusk_app.is_ai_generated("Track", "Suno AI"))
        self.assertTrue(dusk_app.is_ai_generated("Normal", "Artist", video_type="MUSIC_VIDEO_TYPE_UGC"))
        self.assertFalse(dusk_app.is_ai_generated("Bohemian Rhapsody", "Queen"))

    def test_format_yt_tracks(self):
        items = [
            {
                "videoId": "abc123",
                "title": "Real Track",
                "artists": [{"name": "Artist 1"}, {"name": "Artist 2"}],
                "duration": "3:15",
                "thumbnails": [{"url": "https://img/1.jpg"}],
            },
            {
                "videoId": "ai999",
                "title": "AI Cover Track",
                "artists": [{"name": "Bot"}],
                "duration": "2:00",
            },
            {"title": "Missing ID"},
        ]
        filtered = dusk_app.format_yt_tracks(items, filter_ai=True)
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["id"], "abc123")
        self.assertEqual(filtered[0]["artist"], "Artist 1, Artist 2")

        all_tracks = dusk_app.format_yt_tracks(items, filter_ai=False)
        self.assertEqual(len(all_tracks), 2)

    def test_stream_cache_ttl_and_limit(self):
        dusk_app._stream_cache_clear()
        dusk_app._stream_cache_set("k1", "https://example.com/1", 1000.0)
        self.assertEqual(dusk_app._stream_cache_get("k1", 1100.0), "https://example.com/1")
        self.assertIsNone(dusk_app._stream_cache_get("k1", 1000.0 + dusk_app.CACHE_TTL + 1))

    def test_parse_hotkey_combo(self):
        parsed = dusk_desktop.parse_hotkey_combo("Ctrl+Alt+Space")
        self.assertIsNotNone(parsed)
        mods, vk = parsed
        self.assertEqual(vk, 0x20)
        self.assertTrue(mods & dusk_desktop.MOD_CONTROL)
        self.assertTrue(mods & dusk_desktop.MOD_ALT)
        self.assertIsNone(dusk_desktop.parse_hotkey_combo("Space"))
        self.assertIsNone(dusk_desktop.parse_hotkey_combo(""))
        media = dusk_desktop.parse_hotkey_combo("MediaPlayPause")
        self.assertIsNotNone(media)
        self.assertEqual(media[1], 0xB3)

    def test_ps_quote_and_remote_url_validation(self):
        self.assertEqual(dusk_app._ps_quote("C:\\Users\\O'Neil\\$app"), "'C:\\Users\\O''Neil\\$app'")
        self.assertEqual(dusk_app._validate_remote_url("https://i.ytimg.com/vi/abc/hqdefault.jpg"), "https://i.ytimg.com/vi/abc/hqdefault.jpg")
        for bad in ("http://127.0.0.1:8000/a", "http://localhost/test", "http://192.168.1.1/x", "file:///etc/passwd"):
            with self.assertRaises(dusk_app.HTTPException):
                dusk_app._validate_remote_url(bad)

    def test_index_html_version_sync(self):
        with open(dusk_app.resource_path("index.html"), "r", encoding="utf-8") as f:
            html = f.read()
        self.assertIn(f"v{APP_VERSION}", html)
        self.assertNotIn("v0.5.1", html)

    def test_install_update_rejects_non_github(self):
        with self.assertRaises(dusk_app.HTTPException) as ctx:
            dusk_app.install_update(dusk_app.UpdateInstallPayload(download_url="https://evil.example/Dusk_update.zip"))
        self.assertEqual(ctx.exception.status_code, 400)

    def test_pick_progressive_audio_skips_m3u8(self):
        info = {
            "formats": [
                {"url": "https://cdn.example/master.m3u8", "protocol": "m3u8_native", "ext": "mp4", "abr": 256},
                {"url": "https://cdn.example/audio.m4a", "protocol": "https", "ext": "m4a", "vcodec": "none", "acodec": "mp4a", "abr": 128},
            ]
        }
        url, _hdrs = dusk_app._pick_progressive_audio(info, prefer_m4a=True)
        self.assertEqual(url, "https://cdn.example/audio.m4a")

    def test_scan_local_folder(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            mp3_path = os.path.join(tmpdir, "Artist - Song.mp3")
            txt_path = os.path.join(tmpdir, "notes.txt")
            with open(mp3_path, "wb") as f:
                f.write(b"ID3")
            with open(txt_path, "w", encoding="utf-8") as f:
                f.write("ignore")

            res = dusk_app.scan_local_folder(dusk_app.ScanFolderPayload(folder=tmpdir))
            self.assertEqual(len(res["tracks"]), 1)
            self.assertEqual(res["tracks"][0]["artist"], "Artist")
            self.assertEqual(res["tracks"][0]["title"], "Song")
            self.assertTrue(dusk_app._is_allowed_local_path(mp3_path))
            self.assertFalse(dusk_app._is_allowed_local_path(txt_path))

    def test_feedback_validation(self):
        with self.assertRaises(dusk_app.HTTPException) as ctx:
            dusk_app.submit_feedback(dusk_app.FeedbackPayload(category="bug", message="hi"))
        self.assertEqual(ctx.exception.status_code, 400)

    def test_prune_offline_cache(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            f1 = os.path.join(tmpdir, "old.m4a")
            f2 = os.path.join(tmpdir, "new.m4a")
            with open(f1, "wb") as f:
                f.write(b"x" * (1024 * 1024))
            with open(f2, "wb") as f:
                f.write(b"y" * (1024 * 1024))
            os.utime(f1, (1000, 1000))
            os.utime(f2, (2000, 2000))

            with patch.object(dusk_app, "CACHE_DIR", tmpdir):
                res = dusk_app.prune_offline_cache(dusk_app.CachePrunePayload(max_mb=1))
                self.assertEqual(res["removed"], 1)
                self.assertFalse(os.path.exists(f1))
                self.assertTrue(os.path.exists(f2))

    def test_ensure_stdio_handles_none(self):
        orig_out, orig_err = dusk_desktop.sys.stdout, dusk_desktop.sys.stderr
        try:
            dusk_desktop.sys.stdout = None
            dusk_desktop.sys.stderr = None
            dusk_desktop.ensure_stdio()
            self.assertIsNotNone(dusk_desktop.sys.stdout)
            self.assertIsNotNone(dusk_desktop.sys.stderr)
            self.assertIsInstance(dusk_desktop.sys.stdout.isatty(), bool)
        finally:
            if dusk_desktop.sys.stdout not in (None, orig_out):
                dusk_desktop.sys.stdout.close()
            if dusk_desktop.sys.stderr not in (None, orig_err):
                dusk_desktop.sys.stderr.close()
            dusk_desktop.sys.stdout = orig_out
            dusk_desktop.sys.stderr = orig_err


if __name__ == "__main__":
    unittest.main()
