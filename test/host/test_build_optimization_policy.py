from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[2]

FIRMWARE_WORKFLOWS = (
    ".github/workflows/build.yml",
    ".github/workflows/pr-check.yml",
    ".github/workflows/release.yml",
    ".github/workflows/release-webui.yml",
    ".github/workflows/security.yml",
)

SDKCONFIG_DEFAULTS = 'SDKCONFIG_DEFAULTS="sdkconfig.defaults;sdkconfig.hb-rf-eth-ng"'


class BuildOptimizationPolicyTest(unittest.TestCase):
    def read(self, relative_path: str) -> str:
        return (ROOT / relative_path).read_text(encoding="utf-8")

    def test_firmware_is_compiled_for_performance(self) -> None:
        # -O2 instead of ESP-IDF's default -Os. The CPU-bound paths (TLS
        # handshakes, image hashing, JSON and metric rendering) run from it,
        # the I/O-bound bridge does not care. Measured on the local build:
        # +7 % image, IRAM 63 % used. Falling back to -Os must be a deliberate
        # decision that touches this line, not a regenerated defaults file.
        sdkconfig = self.read("sdkconfig.hb-rf-eth-ng")
        self.assertIn("CONFIG_COMPILER_OPTIMIZATION_PERF=y", sdkconfig)
        self.assertNotIn("CONFIG_COMPILER_OPTIMIZATION_SIZE=y", sdkconfig)
        self.assertIn("# CONFIG_COMPILER_OPTIMIZATION_SIZE is not set", sdkconfig)

    def test_every_firmware_build_loads_the_defaults_files(self) -> None:
        # The defaults are the only path by which the choice (and every other
        # device setting in sdkconfig.hb-rf-eth-ng) reaches a build: an
        # existing root sdkconfig is never regenerated from them. A workflow
        # that drops the variable silently builds the previous configuration.
        for workflow in FIRMWARE_WORKFLOWS:
            with self.subTest(workflow=workflow):
                self.assertIn(SDKCONFIG_DEFAULTS, self.read(workflow))


if __name__ == "__main__":
    unittest.main()
