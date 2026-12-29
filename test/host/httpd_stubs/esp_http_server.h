#pragma once

// Host stand-in for the parts of ESP-IDF's esp_http_server.h that the WebUI
// asset cache policy (include/webui_asset_cache.h) uses. The request is a bare
// URI string; the two query helpers mirror the behaviour of the real ones as
// far as the policy depends on it: no query string and an over-long query or
// value are reported as errors, never as truncated success.
//
// Used with -Itest/host/httpd_stubs ahead of -Itest/host/stubs, whose
// esp_http_server.h only knows the opaque handle type.

#include <cstddef>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

#include "esp_err.h"

#define ESP_ERR_NOT_FOUND 0x105
#define ESP_ERR_HTTPD_RESULT_TRUNC 0x7702
#define ESP_ERR_HTTPD_INVALID_REQ 0x7700

struct httpd_req_t
{
    const char *uri = "";
    // Captures every header the policy sets, in order.
    std::vector<std::pair<std::string, std::string>> *headers = nullptr;
};

inline esp_err_t httpd_resp_set_hdr(httpd_req_t *req, const char *field, const char *value)
{
    if (!req || !req->headers || !field || !value) return ESP_ERR_HTTPD_INVALID_REQ;
    req->headers->emplace_back(field, value);
    return ESP_OK;
}

inline esp_err_t httpd_req_get_url_query_str(httpd_req_t *req, char *out, std::size_t out_len)
{
    if (!req || !out || out_len == 0) return ESP_ERR_HTTPD_INVALID_REQ;
    const char *query = std::strchr(req->uri, '?');
    if (!query) return ESP_ERR_NOT_FOUND;
    ++query;
    const std::size_t length = std::strlen(query);
    if (length + 1 > out_len) return ESP_ERR_HTTPD_RESULT_TRUNC;
    std::memcpy(out, query, length + 1);
    return ESP_OK;
}

inline esp_err_t httpd_query_key_value(const char *query, const char *key, char *val,
                                       std::size_t val_size)
{
    if (!query || !key || !val || val_size == 0) return ESP_ERR_HTTPD_INVALID_REQ;
    const std::size_t key_len = std::strlen(key);
    const char *cursor = query;
    while (*cursor != '\0')
    {
        const char *amp = std::strchr(cursor, '&');
        const std::size_t pair_len = amp ? static_cast<std::size_t>(amp - cursor) : std::strlen(cursor);
        if (pair_len > key_len && std::memcmp(cursor, key, key_len) == 0 && cursor[key_len] == '=')
        {
            const char *value = cursor + key_len + 1;
            const std::size_t value_len = pair_len - key_len - 1;
            if (value_len + 1 > val_size) return ESP_ERR_HTTPD_RESULT_TRUNC;
            std::memcpy(val, value, value_len + 1);
            val[value_len] = '\0';
            return ESP_OK;
        }
        if (!amp) break;
        cursor = amp + 1;
    }
    return ESP_ERR_NOT_FOUND;
}
