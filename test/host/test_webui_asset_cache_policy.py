from pathlib import Path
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


if __name__ == "__main__":
    unittest.main()
