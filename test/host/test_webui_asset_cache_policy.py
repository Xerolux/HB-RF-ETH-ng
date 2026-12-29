from pathlib import Path
import json
import re
import unittest


ROOT = Path(__file__).resolve().parents[2]

FIRMWARE_TEST_WORKFLOWS = (
    ".github/workflows/build.yml",
    ".github/workflows/release.yml",
)

# Everything the firmware serves under a versioned URL must be versioned by
# the build, and the other way round: the two lists are one contract.
VERSIONED_ASSETS = (
    "main.js",
    "main.css",
    "manifest.webmanifest",
    "icon-256.png",
    "favicon.ico",
)


class WebuiAssetCachePolicyTest(unittest.TestCase):
    def read(self, relative_path: str) -> str:
        return (ROOT / relative_path).read_text(encoding="utf-8")

    def test_both_serving_paths_use_the_shared_cache_policy(self) -> None:
        # Embedded fallback (webui.cpp) and the SPIFFS image (webui_storage.cpp)
        # are the only two places that send the static assets. Both must go
        # through the one policy, and neither may pin a hashed asset to
        # no-store again - that is what made every visit re-download ~270 KiB.
        webui = self.read("main/webui.cpp")
        self.assertIn("add_asset_cache_headers(req, strchr(_uri, '*') != NULL);", webui)
        self.assertIn('#include "webui_asset_cache.h"', webui)

        storage = self.read("main/webui_storage.cpp")
        self.assertIn('add_asset_cache_headers(req, strcmp(asset->uri, "/*") == 0);', storage)
        self.assertIn('#include "webui_asset_cache.h"', storage)
        # JSON endpoints answer with the same no-store value, so only the
        # asset streaming function itself must not hard-code it any more.
        start = storage.index("esp_err_t stream_external_file(")
        end = storage.index("esp_err_t wrapped_asset_handler(", start)
        self.assertNotIn('"no-store, no-cache, must-revalidate, max-age=0"', storage[start:end])

    def test_build_versions_every_asset_the_policy_caches(self) -> None:
        # The firmware caches a URL for good only when it carries ?v=<hash>.
        # The Vite plugin is what writes those into index.html; if it stops
        # covering an asset, that asset is simply never cached (safe, slow).
        vite = self.read("webui/vite.config.mjs")
        self.assertIn("?v=${hash}", vite)
        for asset in VERSIONED_ASSETS:
            with self.subTest(asset=asset):
                self.assertIn(f"'{asset}'", vite)

        served = self.read("main/webui_storage.cpp")
        for asset in VERSIONED_ASSETS:
            with self.subTest(asset=asset):
                self.assertIn(f"/{asset}", served)

    def test_html_shell_stays_uncacheable(self) -> None:
        # The shell carries the hashes; cached, it would pin a browser to a
        # stale build after a WebUI update. Both the build and the firmware
        # document this - keep the two from drifting apart silently.
        html = self.read("webui/index.html")
        self.assertIn("Never cache the HTML shell", html)

        header = self.read("include/webui_asset_cache.h")
        self.assertIn("no-store, no-cache, must-revalidate, max-age=0", header)
        self.assertIn("max-age=31536000, immutable", header)

    def test_cache_policy_host_test_runs_in_every_firmware_workflow(self) -> None:
        for workflow in FIRMWARE_TEST_WORKFLOWS:
            with self.subTest(workflow=workflow):
                content = self.read(workflow)
                self.assertIn("test/host/test_webui_asset_cache.cpp", content)
                self.assertIn("-Itest/host/httpd_stubs -Itest/host/stubs -Iinclude", content)

    def lazy_locales(self) -> list[str]:
        match = re.search(
            r"LAZY_LOCALES\s*=\s*\[([^\]]*)\]", self.read("webui/src/locales/lazy.config.mjs")
        )
        codes = re.findall(r"['\"]([a-z]{2})['\"]", match.group(1)) if match else []
        self.assertTrue(codes, "lazy.config.mjs lists no languages")
        return codes

    def test_every_lazy_language_has_a_route_an_embedded_copy_and_an_image_entry(self) -> None:
        # A language that is not inside main.js only reaches the browser through
        # a firmware route. Each of the three places below has to know it, or
        # the WebUI switches to a language whose file is a 404 on the device.
        codes = self.lazy_locales()
        self.assertIn("de", codes)
        self.assertNotIn("en", codes, "English is the fallback and ships inside main.js")

        webui = self.read("main/webui.cpp")
        storage = self.read("main/webui_storage.cpp")
        cmake = self.read("main/CMakeLists.txt")
        for code in codes:
            with self.subTest(locale=code):
                self.assertIn(f'EMBED_HANDLER("/locales/{code}.js", locales_{code}_js_gz,', webui)
                self.assertIn(f"&locales_{code}_js_gz_handler)", webui)
                # Ahead of the SPA catch-all, like every other asset.
                self.assertLess(
                    webui.index(f"&locales_{code}_js_gz_handler)"),
                    webui.index("&index_html_gz_handler)"),
                )
                self.assertIn(
                    f'{{"/locales/{code}.js", BASE_PATH "/locales/{code}.js.gz",', storage
                )
                self.assertIn("RENAME_TO locales_${locale}_js_gz", cmake)
                listed = re.search(r"foreach\(locale IN ITEMS ([a-z ]+)\)", cmake)
                self.assertEqual(listed.group(1).split() if listed else [], codes)

        # The image script takes the list from the same file as the build.
        rename = self.read("rename_webui_files.py")
        self.assertIn('LAZY_LOCALE_CONFIG = Path("webui/src/locales/lazy.config.mjs")', rename)
        self.assertIn('"locales": locales,', rename)

    def test_webUI_requires_the_firmware_that_serves_the_language_files(self) -> None:
        # The routes above exist from the firmware this change ships in; an
        # older device answers 404 and the WebUI would come up in English.
        compatibility = json.loads(self.read("webui/compatibility.json"))
        minimum = compatibility["minFirmwareVersion"]
        self.assertEqual(
            minimum, "2.4.8", "the firmware that introduced /locales/<code>.js"
        )
        # Compatible addition: the API number did not move.
        self.assertEqual(compatibility["apiVersion"], 1)
        firmware = self.read("version.txt").strip()
        self.assertLessEqual(
            [int(part) for part in minimum.split(".")],
            [int(part) for part in firmware.split("-")[0].split(".")],
        )


if __name__ == "__main__":
    unittest.main()
