"""
Prepare the Vite output for firmware embedding and the standalone New Design
WWW image.

Only the current New Design is packaged. The retired UI and `alt/webui` are
never included.
"""

from pathlib import Path
import gzip
import json
import re
import shutil

try:
    Import("env")
except NameError:
    pass


PARTITION_SIZE = 0x50000
SPIFFS_HEADROOM = 24 * 1024
LAZY_LOCALE_CONFIG = Path("webui/src/locales/lazy.config.mjs")


def lazy_locales() -> list[str]:
    """The languages built as files of their own, from the list the build uses.

    The same constant drives vite.config.mjs (entry points) and the WebUI at
    runtime (which file to fetch), so the image must not carry a second copy
    of it that could drift.
    """
    match = re.search(
        r"LAZY_LOCALES\s*=\s*\[([^\]]*)\]",
        LAZY_LOCALE_CONFIG.read_text(encoding="utf-8"),
    )
    codes = re.findall(r"['\"]([a-z]{2})['\"]", match.group(1)) if match else []
    if not codes:
        raise RuntimeError(
            f"No lazy locales found in {LAZY_LOCALE_CONFIG}; the WebUI build "
            "and the WWW image would disagree on which language files exist"
        )
    return codes


def semver(value: str) -> tuple[int, int, int, int, tuple[tuple[int, object], ...]]:
    match = re.fullmatch(
        r"(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?",
        value,
    )
    if not match:
        raise RuntimeError(f"Invalid semantic version: {value}")

    major, minor, patch, prerelease = match.groups()
    if prerelease is None:
        return int(major), int(minor), int(patch), 1, ()

    identifiers: list[tuple[int, object]] = []
    for identifier in prerelease.split("."):
        if identifier.isdigit():
            identifiers.append((0, int(identifier)))
        else:
            identifiers.append((1, identifier.lower()))
    return int(major), int(minor), int(patch), 0, tuple(identifiers)


def gzip_file(source: Path, target: Path) -> None:
    with source.open("rb") as source_file:
        with gzip.open(target, "wb", compresslevel=9) as target_file:
            shutil.copyfileobj(source_file, target_file)


def load_release_metadata() -> tuple[str, int, str]:
    package = json.loads(Path("webui/package.json").read_text(encoding="utf-8"))
    compatibility = json.loads(
        Path("webui/compatibility.json").read_text(encoding="utf-8")
    )
    firmware_contract = json.loads(
        Path("main/webui_api_contract.json").read_text(encoding="utf-8")
    )
    current_firmware = Path("version.txt").read_text(encoding="utf-8").strip()

    version = str(package.get("version", "")).strip()
    api_version = compatibility.get("apiVersion")
    minimum_firmware = str(compatibility.get("minFirmwareVersion", "")).strip()
    supported_api_version = firmware_contract.get("supportedApiVersion")

    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[A-Za-z]+\.\d+)?", version):
        raise RuntimeError(f"Invalid WebUI version: {version}")
    if not isinstance(api_version, int) or api_version < 1:
        raise RuntimeError(f"Invalid WebUI API version: {api_version}")
    if not isinstance(supported_api_version, int) or supported_api_version < 1:
        raise RuntimeError(
            f"Invalid firmware WebUI API version: {supported_api_version}"
        )
    if api_version != supported_api_version:
        raise RuntimeError(
            f"WebUI requires API {api_version}, but firmware implements API "
            f"{supported_api_version}. Update both contracts together."
        )
    if semver(current_firmware) < semver(minimum_firmware):
        raise RuntimeError(
            f"WebUI requires firmware >= {minimum_firmware}, but the current "
            f"firmware is {current_firmware}"
        )

    return version, api_version, minimum_firmware


def build_spiffs_source(dist_dir: Path) -> None:
    """Create the smallest complete standalone New Design image source."""
    image_dir = Path("webui/spiffs_image")
    if image_dir.exists():
        shutil.rmtree(image_dir)
    image_dir.mkdir(parents=True)

    locales = lazy_locales()
    assets = [
        "index.html.gz",
        "main.js.gz",
        "main.css.gz",
    ]
    locale_assets = [f"locales/{code}.js.gz" for code in locales]

    missing = [
        name for name in assets + locale_assets if not (dist_dir / name).is_file()
    ]
    if missing:
        raise RuntimeError(
            "Cannot build standalone New Design image; missing: "
            + ", ".join(missing)
        )

    for name in assets + locale_assets:
        target = image_dir / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(dist_dir / name, target)

    version, api_version, minimum_firmware = load_release_metadata()

    manifest = {
        "format": 1,
        "product": "HB-RF-ETH-ng",
        "design": "newdesign",
        "version": version,
        "apiVersion": api_version,
        "minFirmwareVersion": minimum_firmware,
        "assets": assets + locale_assets,
        "encodings": {
            "index.html": "gzip",
            "main.js": "gzip",
            "main.css": "gzip",
            **{f"locales/{code}.js": "gzip" for code in locales},
        },
        # Languages that are not inside main.js: the WebUI fetches the one
        # it needs from /locales/<code>.js on the device. The firmware serves
        # these routes from 2.4.8 on, hence minFirmwareVersion.
        "locales": locales,
        "embeddedFallbackAssets": [
            "favicon.ico.gz",
            "manifest.webmanifest.gz",
            "icon-256.png.gz",
        ]
        + locale_assets,
    }
    (image_dir / "webui-manifest.json").write_text(
        json.dumps(manifest, separators=(",", ":"), sort_keys=True) + "\n",
        encoding="utf-8",
    )

    files = sorted(path for path in image_dir.rglob("*") if path.is_file())
    total_size = sum(path.stat().st_size for path in files)
    maximum_payload = PARTITION_SIZE - SPIFFS_HEADROOM
    if total_size > maximum_payload:
        details = ", ".join(
            f"{path.relative_to(image_dir).as_posix()}={path.stat().st_size}"
            for path in files
        )
        raise RuntimeError(
            f"New Design payload uses {total_size} bytes; maximum with SPIFFS "
            f"headroom is {maximum_payload} bytes ({details})"
        )

    details = ", ".join(
        f"{path.relative_to(image_dir).as_posix()}={path.stat().st_size}"
        for path in files
    )
    print(
        f"Prepared standalone New Design image: version {version}, API "
        f"{api_version}, firmware >= {minimum_firmware}, "
        f"{total_size}/{PARTITION_SIZE} raw bytes ({details})"
    )


def rename_legacy_outputs(dist_dir: Path) -> dict[str, str]:
    """Normalize historical Vite/Parcel hashed gzip names when encountered."""
    renames = [
        ("index-*.js.gz", "main.js.gz"),
        ("index-*.css.gz", "main.css.gz"),
        ("webui.*.js.gz", "main.js.gz"),
        ("webui.*.css.gz", "main.css.gz"),
    ]
    replacements: dict[str, str] = {}

    for pattern, target_name in renames:
        matches = list(dist_dir.glob(pattern))
        if not matches:
            continue
        source = matches[0]
        target = dist_dir / target_name
        replacements[source.name.removesuffix(".gz")] = target_name.removesuffix(".gz")
        target.unlink(missing_ok=True)
        shutil.move(str(source), str(target))
        print(f"Renamed {source.name} -> {target_name}")

    return replacements


def prepare_index(dist_dir: Path, replacements: dict[str, str]) -> None:
    index_html = dist_dir / "index.html"
    if not index_html.exists():
        raise RuntimeError("webui/dist/index.html is missing")

    html = index_html.read_text(encoding="utf-8")
    for old_name, new_name in replacements.items():
        html = html.replace(old_name, new_name)

    favicon_pattern = re.compile(r"(?:index|favicon)-[A-Za-z0-9_-]+\.ico")
    html = favicon_pattern.sub("favicon.ico", html)
    index_html.write_text(html, encoding="utf-8")

    with gzip.open(
        dist_dir / "index.html.gz", "wt", encoding="utf-8", compresslevel=9
    ) as target:
        target.write(html)
    print("Created index.html.gz")


def prepare_embedded_assets(dist_dir: Path) -> None:
    for filename in ("main.js", "main.css"):
        source = dist_dir / filename
        if not source.is_file():
            raise RuntimeError(f"webui/dist/{filename} is missing")
        gzip_file(source, dist_dir / f"{filename}.gz")
        print(f"Created {filename}.gz")

    # One gzipped file per lazy language, next to the bundle the firmware
    # embeds: the device serves a language from flash when the SPIFFS image
    # does not carry it (an image uploaded before this build).
    for code in lazy_locales():
        source = dist_dir / "locales" / f"{code}.js"
        if not source.is_file():
            raise RuntimeError(f"webui/dist/locales/{code}.js is missing")
        gzip_file(source, source.with_name(f"{code}.js.gz"))
        print(f"Created locales/{code}.js.gz")

    favicon_source = Path("webui/favicon.ico")
    favicon_target = dist_dir / "favicon.ico"
    if favicon_source.is_file():
        shutil.copy2(favicon_source, favicon_target)
        gzip_file(favicon_target, dist_dir / "favicon.ico.gz")
        print("Created favicon.ico.gz")

    for filename in ("manifest.webmanifest", "icon-256.png"):
        source = dist_dir / filename
        if source.is_file():
            gzip_file(source, dist_dir / f"{filename}.gz")
            print(f"Created {filename}.gz")


def rename_webui_files() -> None:
    dist_dir = Path("webui/dist")
    if not dist_dir.is_dir():
        raise RuntimeError("webui/dist directory not found; run the WebUI build first")

    replacements = rename_legacy_outputs(dist_dir)
    prepare_index(dist_dir, replacements)
    prepare_embedded_assets(dist_dir)
    build_spiffs_source(dist_dir)


rename_webui_files()
