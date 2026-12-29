/*
 *  webui_asset_cache.h is part of the HB-RF-ETH-ng firmware
 *
 *  Modified work Copyright 2026 Xerolux
 *
 *  The HB-RF-ETH firmware is licensed under a
 *  Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License.
 *
 *  You should have received a copy of the license along with this
 *  work.  If not, see <http://creativecommons.org/licenses/by-nc-sa/4.0/>.
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 *
 */

#pragma once

#include <ctype.h>
#include <string.h>
#include "esp_http_server.h"

// Cache policy for the static WebUI assets.
//
// The build rewrites every JS/CSS/icon reference in index.html to
// ?v=<sha256-8> of that file (cacheBustingPlugin in webui/vite.config.mjs),
// so a versioned URL names exactly one file content and can be cached for
// good: a repeat visit then takes the JS and CSS from the browser cache
// instead of streaming them out of the ESP32's SPIFFS again. The language
// files are addressed with ?v=<WebUI version> instead (locales/index.js);
// every WebUI release carries a new version number, so that URL is just as
// stable per content. The HTML shell itself - and any unversioned asset URL,
// such as the icon path inside manifest.webmanifest - keeps the no-store
// policy: the shell is the document that points at the current build and must
// always be re-read from the device.

static inline bool webui_request_is_versioned(httpd_req_t *req)
{
    // "?v=" plus a content hash or a version number (digits, letters, dots,
    // dashes), at most 32 characters; anything else is not one of ours.
    char query[40];
    if (httpd_req_get_url_query_str(req, query, sizeof(query)) != ESP_OK) {
        return false;
    }

    char value[33];
    if (httpd_query_key_value(query, "v", value, sizeof(value)) != ESP_OK || value[0] == '\0') {
        return false;
    }
    for (const char *p = value; *p != '\0'; ++p) {
        if (!isalnum(static_cast<unsigned char>(*p)) && *p != '.' && *p != '-') return false;
    }
    return true;
}

// `is_html_shell` selects the policy for the "/*" catch-all, which always
// answers with index.html.
static inline void add_asset_cache_headers(httpd_req_t *req, bool is_html_shell)
{
    if (!is_html_shell && webui_request_is_versioned(req)) {
        httpd_resp_set_hdr(req, "Cache-Control", "max-age=31536000, immutable");
    } else {
        httpd_resp_set_hdr(req, "Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    }
}
