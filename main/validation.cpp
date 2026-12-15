/*
 *  validation.cpp is part of the HB-RF-ETH firmware v2.0
 *
 *  Original work Copyright 2022 Alexander Reinert
 *  https://github.com/alexreinert/HB-RF-ETH
 *
 *  Modified work Copyright 2025 Xerolux
 *  Modernized fork - Updated to ESP-IDF 6.0 and modern toolchains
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

#include "validation.h"
#include <string.h>
#include <ctype.h>
#include "esp_log.h"

static const char *TAG = "Validation";

bool validateHostname(const char *hostname)
{
    if (hostname == NULL || hostname[0] == '\0')
    {
        ESP_LOGW(TAG, "Hostname is NULL or empty");
        return false;
    }

    size_t len = strlen(hostname);
    if (len > MAX_HOSTNAME_LENGTH)
    {
        ESP_LOGW(TAG, "Hostname too long: %zu (max %d)", len, MAX_HOSTNAME_LENGTH);
        return false;
    }

    // Check for valid hostname characters (alphanumeric, hyphen, dot)
    // Must start with alphanumeric
    if (!isalnum(hostname[0]))
    {
        ESP_LOGW(TAG, "Hostname must start with alphanumeric character");
        return false;
    }

    for (size_t i = 0; i < len; i++)
    {
        char c = hostname[i];
        if (!isalnum(c) && c != '-' && c != '.')
        {
            ESP_LOGW(TAG, "Invalid character in hostname: '%c'", c);
            return false;
        }

        // Hyphen cannot be first or last character of a label
        if (c == '-' && (i == 0 || i == len - 1 || hostname[i-1] == '.' || hostname[i+1] == '.'))
        {
            ESP_LOGW(TAG, "Invalid hyphen placement in hostname");
            return false;
        }
    }

    return true;
}

bool validateNetmask(ip4_addr_t addr)
{
    // A valid netmask must be a contiguous block of 1-bits followed by 0-bits.
    // 0.0.0.0 is allowed (used when DHCP is active).
    // Convert to host byte order for bit arithmetic.
    uint32_t mask = lwip_ntohl(addr.addr);
    uint32_t inv = ~mask;
    // inv must be of the form 2^n - 1 (all lower bits set, no gaps).
    // Check: (inv & (inv + 1)) == 0  [also true for inv == 0xFFFFFFFF due to wraparound to 0]
    if ((inv & (inv + 1)) != 0)
    {
        ESP_LOGW(TAG, "Invalid netmask: not a contiguous mask");
        return false;
    }
    return true;
}

bool validateIPAddress(ip4_addr_t addr)
{
    // IP address 0.0.0.0 is valid (IPADDR_ANY) for DHCP mode
    // Broadcast address 255.255.255.255 is also technically valid
    // Just check that it's not in the reserved ranges for invalid use

    uint32_t ip = addr.addr;

    // We allow IPADDR_ANY (0.0.0.0) as it's used for DHCP
    if (ip == IPADDR_ANY)
    {
        return true;
    }

    // Extract first octet by reading the first byte of the network-byte-order address.
    // addr.addr is stored in network byte order, so byte[0] is always the first IP octet
    // regardless of the CPU endianness (works correctly on little-endian ESP32).
    uint8_t firstOctet = ((const uint8_t *)&addr.addr)[0];

    // Reject class E addresses (240-255) except for limited broadcast (255.255.255.255)
    if (firstOctet >= 240 && ip != IPADDR_BROADCAST)
    {
        ESP_LOGW(TAG, "Invalid IP address: Class E address");
        return false;
    }

    return true;
}

bool validateLEDBrightness(int brightness)
{
    if (brightness < MIN_LED_BRIGHTNESS || brightness > MAX_LED_BRIGHTNESS)
    {
        ESP_LOGW(TAG, "Invalid LED brightness: %d (must be %d-%d)",
                 brightness, MIN_LED_BRIGHTNESS, MAX_LED_BRIGHTNESS);
        return false;
    }
    return true;
}

bool validateGpsBaudrate(int baudrate)
{
    // Common GPS baudrates
    const int validBaudrates[] = {4800, 9600, 19200, 38400, 57600, 115200};
    const int numValidBaudrates = sizeof(validBaudrates) / sizeof(validBaudrates[0]);

    for (int i = 0; i < numValidBaudrates; i++)
    {
        if (baudrate == validBaudrates[i])
        {
            return true;
        }
    }

    ESP_LOGW(TAG, "Invalid GPS baudrate: %d", baudrate);
    return false;
}

bool validateDcfOffset(int offset)
{
    if (offset < MIN_DCF_OFFSET || offset > MAX_DCF_OFFSET)
    {
        ESP_LOGW(TAG, "Invalid DCF offset: %d (must be %d-%d)",
                 offset, MIN_DCF_OFFSET, MAX_DCF_OFFSET);
        return false;
    }
    return true;
}

bool validateAdminPassword(const char *password)
{
    if (password == NULL)
    {
        return false;
    }

    const size_t len = strlen(password);
    if (len < MIN_ADMIN_PASSWORD_LENGTH || len > MAX_ADMIN_PASSWORD_LENGTH)
    {
        return false;
    }

    bool hasLower = false;
    bool hasUpper = false;
    bool hasDigit = false;
    for (size_t i = 0; i < len; ++i)
    {
        const unsigned char c = (unsigned char)password[i];
        hasLower |= islower(c) != 0;
        hasUpper |= isupper(c) != 0;
        hasDigit |= isdigit(c) != 0;
    }

    return hasLower && hasUpper && hasDigit;
}

// Helper function to check if a string is a valid IPv4 address
static bool isValidIPv4(const char *str, size_t len)
{
    int octetIndex = 0;
    int currentNum = -1;

    for (size_t i = 0; i <= len; i++)
    {
        char c = (i < len) ? str[i] : '\0';

        if (isdigit(c))
        {
            if (currentNum == -1) currentNum = 0;
            currentNum = currentNum * 10 + (c - '0');

            if (currentNum > 255)
            {
                return false;
            }
        }
        else if (c == '.' || c == '\0')
        {
            if (currentNum == -1 || octetIndex >= 4)
            {
                return false;
            }
            octetIndex++;
            currentNum = -1;

            if (c == '\0') break;
        }
        else
        {
            return false;
        }
    }

    return (octetIndex == 4);
}

// Helper function to validate a hostname label (part between dots)
static bool isValidHostnameLabel(const char *label, size_t len)
{
    if (len == 0 || len > 63)
    {
        return false;
    }

    // Must start and end with alphanumeric
    if (!isalnum(label[0]) || !isalnum(label[len - 1]))
    {
        return false;
    }

    // Middle can contain alphanumeric and hyphens
    for (size_t i = 1; i < len - 1; i++)
    {
        if (!isalnum(label[i]) && label[i] != '-')
        {
            return false;
        }
    }

    return true;
}

// Helper function to validate a complete hostname
static bool isValidHostname(const char *hostname, size_t len)
{
    if (len == 0 || len > MAX_HOSTNAME_LENGTH)
    {
        return false;
    }

    // Must start with alphanumeric
    if (!isalnum(hostname[0]))
    {
        return false;
    }

    size_t labelStart = 0;
    for (size_t i = 0; i <= len; i++)
    {
        if (i == len || hostname[i] == '.')
        {
            size_t labelLen = i - labelStart;

            if (labelLen == 0)
            {
                return false;  // Empty label (consecutive dots)
            }

            if (!isValidHostnameLabel(&hostname[labelStart], labelLen))
            {
                return false;
            }

            labelStart = i + 1;
        }
        else if (!isalnum(hostname[i]) && hostname[i] != '-' && hostname[i] != '.')
        {
            return false;  // Invalid character
        }
    }

    // Must not end with a dot
    if (len > 0 && hostname[len - 1] == '.')
    {
        return false;
    }

    return true;
}

bool validateServerAddress(const char *server, size_t maxLength)
{
    if (server == NULL || server[0] == '\0')
    {
        ESP_LOGW(TAG, "Server address is NULL or empty");
        return false;
    }

    size_t len = strlen(server);
    if (len > maxLength)
    {
        ESP_LOGW(TAG, "Server address string too long: %zu (max %zu)", len, maxLength);
        return false;
    }

    // Check for IPv6 in brackets: [2001:db8::1] or [2001:db8::1]:123
    if (server[0] == '[')
    {
        // Find closing bracket
        size_t closeBracket = 0;
        for (size_t i = 1; i < len; i++)
        {
            if (server[i] == ']')
            {
                closeBracket = i;
                break;
            }
        }

        if (closeBracket == 0)
        {
            ESP_LOGW(TAG, "Invalid server address: unclosed bracket for IPv6");
            return false;
        }

        // Extract IPv6 address (without brackets)
        char ipv6[46];
        size_t ipv6Len = closeBracket - 1;
        if (ipv6Len >= sizeof(ipv6))
        {
            ESP_LOGW(TAG, "Invalid server address: IPv6 address too long");
            return false;
        }
        strncpy(ipv6, &server[1], ipv6Len);
        ipv6[ipv6Len] = '\0';

        if (!validateIPv6Address(ipv6))
        {
            ESP_LOGW(TAG, "Invalid server address: invalid IPv6 address");
            return false;
        }

        // Check for optional port after bracket
        if (closeBracket + 1 < len)
        {
            if (server[closeBracket + 1] != ':')
            {
                ESP_LOGW(TAG, "Invalid server address: expected ':' after IPv6 bracket");
                return false;
            }

            // Validate port number
            int port = 0;
            for (size_t i = closeBracket + 2; i < len; i++)
            {
                if (!isdigit(server[i]))
                {
                    ESP_LOGW(TAG, "Invalid server address: invalid port character");
                    return false;
                }
                port = port * 10 + (server[i] - '0');
                if (port > 65535)
                {
                    ESP_LOGW(TAG, "Invalid server address: port number out of range");
                    return false;
                }
            }

            if (!validatePort(port))
            {
                ESP_LOGW(TAG, "Invalid server address: invalid port number");
                return false;
            }
        }

        return true;
    }

    // Find optional port (last occurrence of ':')
    // A bare IPv6 address without brackets contains multiple colons (at least two)
    // and cannot have a port appended. Therefore, we only look for a port if there is
    // at most one colon in the address, or if it is enclosed in brackets.
    size_t portSep = 0;
    int colonCount = 0;
    for (size_t i = 0; i < len; i++)
    {
        if (server[i] == ':')
        {
            colonCount++;
            portSep = i;
        }
    }

    if (colonCount > 1)
    {
        portSep = 0; // Treat as bare IPv6 (no port)
    }

    // Extract hostname/IP part (before optional port)
    size_t hostLen = (portSep > 0) ? portSep : len;
    char host[MAX_SERVER_ADDRESS_LENGTH + 1];
    if (hostLen >= sizeof(host))
    {
        ESP_LOGW(TAG, "Invalid server address: hostname too long");
        return false;
    }
    memcpy(host, server, hostLen);
    host[hostLen] = '\0';

    // Validate port if present
    if (portSep > 0)
    {
        int port = 0;
        for (size_t i = portSep + 1; i < len; i++)
        {
            if (!isdigit(server[i]))
            {
                ESP_LOGW(TAG, "Invalid server address: invalid port character");
                return false;
            }
            port = port * 10 + (server[i] - '0');
            if (port > 65535)
            {
                ESP_LOGW(TAG, "Invalid server address: port number out of range");
                return false;
            }
        }

        if (!validatePort(port))
        {
            ESP_LOGW(TAG, "Invalid server address: invalid port number");
            return false;
        }
    }

    // Check if host is a valid IPv4 address
    if (isValidIPv4(host, hostLen))
    {
        return true;
    }

    // Check if host is a valid IPv6 address (without brackets)
    // Only attempt IPv6 validation if host contains a colon; bare IPv6 always
    // has at least one colon, so this avoids spurious "invalid character" warnings
    // when the host is a plain hostname (e.g. pool.ntp.org).
    if (strchr(host, ':') != NULL && validateIPv6Address(host))
    {
        return true;
    }

    // Check if host is a valid hostname
    if (isValidHostname(host, hostLen))
    {
        return true;
    }

    ESP_LOGW(TAG, "Invalid server address: not a valid hostname, IPv4, or IPv6 address");
    return false;
}

bool validateNtpServer(const char *ntpServer)
{
    // NTP server validation uses the generic server address validation
    return validateServerAddress(ntpServer, MAX_NTP_SERVER_LENGTH);
}

bool validateTimezone(const char *timezone)
{
    // POSIX TZ strings accepted: std/dst names (letters, <...> quoted form),
    // signed hour offsets, minutes/seconds after ':', and the M/m transition
    // rules joined by ','. Reject everything else so a malformed string can
    // never reach setenv("TZ").
    if (timezone == NULL || timezone[0] == '\0')
    {
        return false;
    }

    size_t len = strlen(timezone);
    if (len > 64)
    {
        ESP_LOGW(TAG, "Timezone string too long: %zu (max 64)", len);
        return false;
    }

    for (size_t i = 0; i < len; i++)
    {
        const char c = timezone[i];
        const bool valid = (c >= 'A' && c <= 'Z') ||
                           (c >= 'a' && c <= 'z') ||
                           (c >= '0' && c <= '9') ||
                           c == '+' || c == '-' ||
                           c == ':' || c == ',' ||
                           c == '/' || c == '.' ||
                           c == '<' || c == '>';
        if (!valid)
        {
            ESP_LOGW(TAG, "Invalid character '%c' in timezone string", c);
            return false;
        }
    }

    return true;
}

bool validateCcuAddress(const char *address)
{
    if (address == NULL || address[0] == '\0')
    {
        ESP_LOGW(TAG, "CCU address is NULL or empty");
        return false;
    }

    size_t len = strlen(address);
    if (len > MAX_HOSTNAME_LENGTH)
    {
        ESP_LOGW(TAG, "CCU address string too long: %zu (max %d)", len, MAX_HOSTNAME_LENGTH);
        return false;
    }

    // Check for IPv6 in brackets: [2001:db8::1]
    // Port is NOT allowed for CCU addresses
    if (address[0] == '[')
    {
        // Find closing bracket
        size_t closeBracket = 0;
        for (size_t i = 1; i < len; i++)
        {
            if (address[i] == ']')
            {
                closeBracket = i;
                break;
            }
        }

        if (closeBracket == 0)
        {
            ESP_LOGW(TAG, "Invalid CCU address: unclosed bracket for IPv6");
            return false;
        }

        // Must end with bracket (no port allowed)
        if (closeBracket != len - 1)
        {
            ESP_LOGW(TAG, "Invalid CCU address: port not allowed (found characters after IPv6 bracket)");
            return false;
        }

        // Extract IPv6 address (without brackets)
        char ipv6[46];
        size_t ipv6Len = closeBracket - 1;
        if (ipv6Len >= sizeof(ipv6))
        {
            ESP_LOGW(TAG, "Invalid CCU address: IPv6 address too long");
            return false;
        }
        strncpy(ipv6, &address[1], ipv6Len);
        ipv6[ipv6Len] = '\0';

        if (!validateIPv6Address(ipv6))
        {
            ESP_LOGW(TAG, "Invalid CCU address: invalid IPv6 address");
            return false;
        }

        return true;
    }

    // Check if address contains colon (could be IPv6 without brackets or invalid port)
    bool hasColon = false;
    for (size_t i = 0; i < len; i++)
    {
        if (address[i] == ':')
        {
            hasColon = true;
            break;
        }
    }

    // If has colon, must be IPv6 (port not allowed)
    if (hasColon)
    {
        if (validateIPv6Address(address))
        {
            return true;
        }
        // If it's not a valid IPv6, it might be someone trying to add a port
        ESP_LOGW(TAG, "Invalid CCU address: port not allowed for CCU connection");
        return false;
    }

    // No colon - check if it's a valid IPv4 address
    if (isValidIPv4(address, len))
    {
        return true;
    }

    // Check if it's a valid hostname
    if (isValidHostname(address, len))
    {
        return true;
    }

    ESP_LOGW(TAG, "Invalid CCU address: not a valid hostname, IPv4, or IPv6 address");
    return false;
}

bool validatePort(int port)
{
    // Port must be in valid range: 1-65535
    // Port 0 is reserved and should not be used
    if (port < 1 || port > 65535)
    {
        ESP_LOGW(TAG, "Invalid port number: %d (must be 1-65535)", port);
        return false;
    }
    return true;
}

bool validateStringLength(const char *str, size_t maxLength)
{
    if (str == NULL)
    {
        ESP_LOGW(TAG, "String is NULL");
        return false;
    }

    size_t len = strlen(str);
    if (len > maxLength)
    {
        ESP_LOGW(TAG, "String too long: %zu (max %zu)", len, maxLength);
        return false;
    }

    return true;
}

bool validateIPv6Address(const char *ipv6)
{
    if (ipv6 == NULL || ipv6[0] == '\0')
    {
        // Empty IPv6 address is valid (disabled/auto mode)
        return true;
    }

    size_t len = strlen(ipv6);
    if (len < 2 || len > 45)  // IPv6 max length is 45 chars (8 groups of 4 hex + 7 colons + potential IPv4 suffix)
    {
        ESP_LOGW(TAG, "Invalid IPv6: length %zu out of range", len);
        return false;
    }

    int segmentCount = 0;
    int segmentLen = 0;
    bool hasDoubleColon = false;
    bool hasIPv4Suffix = false;
    int dotCount = 0;

    for (size_t i = 0; i < len; i++)
    {
        char c = ipv6[i];

        if (c == ':')
        {
            // Check for double colon
            if (i + 1 < len && ipv6[i + 1] == ':')
            {
                if (hasDoubleColon)
                {
                    ESP_LOGW(TAG, "Invalid IPv6: multiple double colons");
                    return false;
                }
                hasDoubleColon = true;

                // Allow :: at start or in middle, but validate segment before it
                if (segmentLen > 4)
                {
                    ESP_LOGW(TAG, "Invalid IPv6: segment too long (%d hex digits)", segmentLen);
                    return false;
                }
                if (segmentLen > 0) segmentCount++;
                segmentLen = 0;
                i++;  // Skip second colon
                continue;
            }

            // Single colon - end of segment
            if (segmentLen > 4)
            {
                ESP_LOGW(TAG, "Invalid IPv6: segment too long (%d hex digits)", segmentLen);
                return false;
            }
            if (segmentLen > 0)
            {
                segmentCount++;
            }
            else
            {
                // A single colon with no preceding hex digits is invalid (e.g. ":1::1" or ":::")
                ESP_LOGW(TAG, "Invalid IPv6: empty segment without double colon");
                return false;
            }
            segmentLen = 0;
        }
        else if (c == '.')
        {
            // Potential IPv4 suffix (e.g., ::ffff:192.168.1.1)
            hasIPv4Suffix = true;
            dotCount++;

            if (dotCount > 3)
            {
                ESP_LOGW(TAG, "Invalid IPv6: too many dots in IPv4 suffix");
                return false;
            }
        }
        else if (isxdigit(c))
        {
            if (hasIPv4Suffix)
            {
                // After seeing a dot, we should only see decimal digits
                if (!isdigit(c))
                {
                    ESP_LOGW(TAG, "Invalid IPv6: non-decimal digit in IPv4 suffix");
                    return false;
                }
            }
            segmentLen++;
        }
        else if (isdigit(c) && hasIPv4Suffix)
        {
            // Allow decimal digits in IPv4 suffix
            continue;
        }
        else
        {
            ESP_LOGW(TAG, "Invalid IPv6: invalid character '%c'", c);
            return false;
        }
    }

    // Count the last segment
    if (segmentLen > 0)
    {
        if (!hasIPv4Suffix && segmentLen > 4)
        {
            ESP_LOGW(TAG, "Invalid IPv6: final segment too long (%d hex digits)", segmentLen);
            return false;
        }
        segmentCount++;
    }

    // Validate IPv4 suffix if present
    if (hasIPv4Suffix && dotCount != 3)
    {
        ESP_LOGW(TAG, "Invalid IPv6: IPv4 suffix must have exactly 3 dots");
        return false;
    }

    // IPv6 addresses have 8 segments (or fewer with ::)
    // If :: is present, we can have 0-7 segments
    // If :: is not present, we must have exactly 8 segments (or 6 + IPv4)
    if (hasDoubleColon)
    {
        if (segmentCount > 7)
        {
            ESP_LOGW(TAG, "Invalid IPv6: too many segments (%d) with double colon", segmentCount);
            return false;
        }
    }
    else
    {
        int expectedSegments = hasIPv4Suffix ? 6 : 8;
        if (segmentCount != expectedSegments)
        {
            ESP_LOGW(TAG, "Invalid IPv6: expected %d segments, got %d", expectedSegments, segmentCount);
            return false;
        }
    }

    return true;
}

bool validateMqttCommandToken(const char *token)
{
    // The command token is published verbatim inside HA discovery JSON
    // payloads AND compared byte-by-byte against incoming MQTT payloads.
    // Restrict the alphabet so the token is unambiguous in any context.
    if (token == NULL || token[0] == '\0') {
        return false;
    }
    size_t len = strlen(token);
    if (len < 8 || len > 63) {
        return false;
    }
    for (size_t i = 0; i < len; i++) {
        char c = token[i];
        bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
                  (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.';
        if (!ok) {
            return false;
        }
    }
    return true;
}

bool validateNoControlChars(const char *str)
{
    if (str == NULL) {
        return false;
    }
    for (const unsigned char *p = (const unsigned char *)str; *p; p++) {
        // Reject the full C0 control range (0x00-0x1F) and DEL (0x7F). This
        // covers \r and \n specifically (the SMTP/HTTP-header line-injection
        // vector) plus other bytes that have no legitimate reason to appear
        // in an email address, SMTP header field, or HTTP header value.
        if (*p < 0x20 || *p == 0x7F) {
            ESP_LOGW(TAG, "Rejected string with control character 0x%02x", *p);
            return false;
        }
    }
    return true;
}
