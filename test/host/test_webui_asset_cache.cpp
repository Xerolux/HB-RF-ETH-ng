// Host regression test for the WebUI asset cache policy
// (include/webui_asset_cache.h).
//
// The firmware used to send every WebUI asset with no-store, so each visit
// re-downloaded the ~270 KiB JS and CSS bundle from the ESP32 although
// index.html already addresses them by content hash (?v=<sha256-8>). The
// policy now caches exactly the hashed URLs for good and keeps everything
// else - above all the HTML shell that carries the hashes - on no-store. A
// cached shell or a cached unversioned URL would pin a browser to a stale
// build after a WebUI update, so the negative cases matter as much as the
// positive one.
//
//   g++ -std=c++17 -O2 -Wall -Wextra -Werror -Itest/host/httpd_stubs -Itest/host/stubs -Iinclude
//       test/host/test_webui_asset_cache.cpp

#include <cstdio>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

#include "webui_asset_cache.h"

namespace
{

int g_checks = 0;
int g_failures = 0;

const char *const CACHED = "max-age=31536000, immutable";
const char *const NO_STORE = "no-store, no-cache, must-revalidate, max-age=0";

// Cache-Control the policy sets for `uri`; "" when it set none.
std::string cache_control_for(const char *uri, bool is_html_shell)
{
    std::vector<std::pair<std::string, std::string>> headers;
    httpd_req_t req;
    req.uri = uri;
    req.headers = &headers;
    add_asset_cache_headers(&req, is_html_shell);
    for (const auto &header : headers)
    {
        if (header.first == "Cache-Control") return header.second;
    }
    return "";
}

void expect_cached(const char *uri)
{
    ++g_checks;
    const std::string value = cache_control_for(uri, false);
    if (value != CACHED)
    {
        ++g_failures;
        std::printf("FAIL %s: expected \"%s\", got \"%s\"\n", uri, CACHED, value.c_str());
    }
}

void expect_no_store(const char *uri, bool is_html_shell = false)
{
    ++g_checks;
    const std::string value = cache_control_for(uri, is_html_shell);
    if (value != NO_STORE)
    {
        ++g_failures;
        std::printf("FAIL %s (shell=%d): expected \"%s\", got \"%s\"\n", uri,
                    is_html_shell ? 1 : 0, NO_STORE, value.c_str());
    }
}

void expect_versioned(const char *uri, bool expected)
{
    ++g_checks;
    httpd_req_t req;
    req.uri = uri;
    if (webui_request_is_versioned(&req) != expected)
    {
        ++g_failures;
        std::printf("FAIL %s: expected versioned=%d\n", uri, expected ? 1 : 0);
    }
}

} // namespace

int main()
{
    // The eight hashes the build writes into index.html.
    expect_cached("/main.js?v=8975907f");
    expect_cached("/main.css?v=8d22b9e6");
    expect_cached("/favicon.ico?v=aba60b39");
    expect_cached("/icon-256.png?v=3fac7df3");
    expect_cached("/manifest.webmanifest?v=24562bb8");
    // Hex digits in either case, one to sixteen of them.
    expect_cached("/main.js?v=0");
    expect_cached("/main.js?v=DEADBEEF");
    expect_cached("/main.js?v=0123456789abcdef");
    // Other query parameters next to a valid hash do not matter.
    expect_cached("/main.js?x=1&v=8975907f");
    expect_cached("/main.js?v=8975907f&x=1");
    // The language files carry the WebUI version instead of a hash
    // (locales/index.js): plain and with a prerelease label.
    expect_cached("/locales/de.js?v=1.2.4");
    expect_cached("/locales/fr.js?v=2.0.0-Beta.1");
    expect_cached("/locales/it.js?v=1.2.4");

    // Unversioned: the icon path inside manifest.webmanifest, old bookmarks.
    expect_no_store("/main.js");
    expect_no_store("/main.css");
    expect_no_store("/icon-256.png");
    expect_no_store("/locales/de.js");
    // Empty, or characters neither a hash nor a version number contains.
    expect_no_store("/main.js?v=");
    expect_no_store("/main.js?v=../etc/passwd");
    expect_no_store("/main.js?v=8975907f%20");
    expect_no_store("/main.js?v=a/b");
    expect_no_store("/main.js?version=8975907f");
    expect_no_store("/main.js?x=1");
    // Over-long query or value: the IDF helpers report an error rather than
    // a truncated value, and an error must mean no-store.
    expect_no_store("/main.js?v=012345678901234567890123456789012");
    expect_no_store("/main.js?v=8975907f&some=very=long=other=query&pad=1");

    // The HTML shell is never cached, whatever the URL looks like: it is the
    // document that carries the hashes and must be re-read after every
    // WebUI update. The catch-all also serves it for every SPA route.
    expect_no_store("/", true);
    expect_no_store("/?v=8975907f", true);
    expect_no_store("/settings", true);
    expect_no_store("/monitoring?tab=x", true);

    // The predicate on its own, including the exact fit of its buffers.
    expect_versioned("/main.js?v=8975907f", true);
    expect_versioned("/main.js?v=01234567890123456789012345678901", true);
    expect_versioned("/main.js", false);
    expect_versioned("/main.js?", false);
    expect_versioned("/main.js?x=8975907f", false);
    // A trailing separator still leaves a well-formed pair in front of it.
    expect_versioned("/main.js?v=8975907f&", true);

    std::printf("%d checks, %d failures\n", g_checks, g_failures);
    return g_failures == 0 ? 0 : 1;
}
