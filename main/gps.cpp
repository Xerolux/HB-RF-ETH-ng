/*
 *  gps.cpp is part of the HB-RF-ETH firmware v2.0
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

#include "gps.h"
#include "pins.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "string.h"
#include <new>

void gpsSerialQueueHandlerTask(void *parameter)
{
    ((GPS *)parameter)->_gpsSerialQueueHandler();
}

GPS::~GPS()
{
    delete _lineReader;
    _lineReader = nullptr;
}

GPS::GPS(Settings *settings, SystemClock *clk) : _settings(settings), _clk(clk)
{
    uart_config_t uart_config = {
        .baud_rate = _settings->getGpsBaudrate(),
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .rx_flow_ctrl_thresh = 122,
        .source_clk = UART_SCLK_DEFAULT,
        .flags = {
            .allow_pd = 0,
            .backup_before_sleep = 0,
        },
    };
    uart_param_config(UART_NUM_2, &uart_config);
    uart_set_pin(UART_NUM_2, GPIO_NUM_0, DCF_PIN, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);

    using namespace std::placeholders;
    _lineReader = new (std::nothrow) LineReader(std::bind(&GPS::_handleLine, this, _1, _2));
    if (_lineReader == NULL)
    {
        ESP_LOGE("GPS", "Failed to allocate line parser");
    }
}

void GPS::start()
{
    if (_tHandle) return;
    if (_lineReader == NULL) {
        ESP_LOGE("GPS", "Cannot start without line parser");
        return;
    }
    esp_err_t err = uart_driver_install(UART_NUM_2, UART_HW_FIFO_LEN(UART_NUM_2) * 2,
                                        0, 20, &_uart_queue, 0);
    if (err != ESP_OK) {
        ESP_LOGE("GPS", "Failed to install UART driver: %s", esp_err_to_name(err));
        _uart_queue = NULL;
        return;
    }
    if (xTaskCreate(gpsSerialQueueHandlerTask, "GPS_UART_QueueHandler",
                    4096, this, 15, &_tHandle) != pdPASS) {
        ESP_LOGE("GPS", "Failed to create UART handler task");
        uart_driver_delete(UART_NUM_2);
        _uart_queue = NULL;
    }
}

void GPS::stop()
{
    if (_tHandle) {
        vTaskDelete(_tHandle);
        _tHandle = NULL;
    }
    uart_driver_delete(UART_NUM_2);
    _uart_queue = NULL;
}

void GPS::_gpsSerialQueueHandler()
{
    uart_event_t event;
    /* Match the RX buffer size passed to uart_driver_install() (UART_HW_FIFO_LEN * 2). */
    const size_t bufSize = UART_HW_FIFO_LEN(UART_NUM_2) * 2;
    uint8_t buffer[UART_HW_FIFO_LEN(UART_NUM_2) * 2];

    uart_flush_input(UART_NUM_2);

    for (;;)
    {
        if (xQueueReceive(_uart_queue, (void *)&event, (TickType_t)portMAX_DELAY))
        {
            switch (event.type)
            {
            case UART_DATA:
                if (event.size > bufSize) {
                    ESP_LOGE("GPS", "UART event exceeds RX buffer: %u", (unsigned)event.size);
                    uart_flush_input(UART_NUM_2);
                    xQueueReset(_uart_queue);
                    _lineReader->Flush();
                    break;
                }
                {
                    int read = uart_read_bytes(UART_NUM_2, buffer, event.size, portMAX_DELAY);
                    if (read > 0) _lineReader->Append(buffer, (uint16_t)read);
                }
                break;
            case UART_FIFO_OVF:
            case UART_BUFFER_FULL:
                uart_flush_input(UART_NUM_2);
                xQueueReset(_uart_queue);
                _lineReader->Flush();
                break;
            case UART_BREAK:
            case UART_PARITY_ERR:
            case UART_FRAME_ERR:
                _lineReader->Flush();
                break;
            default:
                break;
            }
        }
    }
}

bool parseRMCTime(unsigned char *buffer, uint16_t len, timeval *tv)
{
    int fieldIndex = 0;
    int fieldStart = 0;

    int fieldLength;

    struct tm time = {};
    time.tm_isdst = 0;
    bool statusValid = false;

    for (int i = 0; i < len; i++)
    {
        if (buffer[i] == ',')
        {
            fieldLength = i - fieldStart;

            if (fieldIndex == 1)
            {
                if (fieldLength < 6)
                    return false;

                for (int d = 0; d < 6; d++) {
                    if (buffer[fieldStart + d] < '0' || buffer[fieldStart + d] > '9') return false;
                }

                time.tm_hour = ((buffer[fieldStart + 0] - '0') * 10) + (buffer[fieldStart + 1] - '0');
                time.tm_min = ((buffer[fieldStart + 2] - '0') * 10) + (buffer[fieldStart + 3] - '0');
                time.tm_sec = ((buffer[fieldStart + 4] - '0') * 10) + (buffer[fieldStart + 5] - '0');

                if (time.tm_hour > 23 || time.tm_min > 59 || time.tm_sec > 60) return false;

                tv->tv_usec = 0;
                if (fieldLength >= 9 && buffer[fieldStart + 6] == '.') {
                    if (buffer[fieldStart + 7] >= '0' && buffer[fieldStart + 7] <= '9')
                        tv->tv_usec += (buffer[fieldStart + 7] - '0') * 100000;
                    if (buffer[fieldStart + 8] >= '0' && buffer[fieldStart + 8] <= '9')
                        tv->tv_usec += (buffer[fieldStart + 8] - '0') * 10000;
                }
            }
            else if (fieldIndex == 2)
            {
                // Field 2: Status 'A' = valid fix, 'V' = warning / invalid fix
                if (fieldLength == 1 && buffer[fieldStart] == 'A') {
                    statusValid = true;
                } else {
                    return false;
                }
            }
            else if (fieldIndex == 9)
            {
                if (fieldLength != 6)
                    return false;

                for (int d = 0; d < 6; d++) {
                    if (buffer[fieldStart + d] < '0' || buffer[fieldStart + d] > '9') return false;
                }

                time.tm_mday = ((buffer[fieldStart + 0] - '0') * 10) + (buffer[fieldStart + 1] - '0');
                time.tm_mon = ((buffer[fieldStart + 2] - '0') * 10) + (buffer[fieldStart + 3] - '0') - 1;
                time.tm_year = ((buffer[fieldStart + 4] - '0') * 10) + (buffer[fieldStart + 5] - '0') + 100;

                if (time.tm_mon < 0 || time.tm_mon > 11 || time.tm_mday < 1 || time.tm_mday > 31) return false;
            }

            fieldIndex++;
            fieldStart = i + 1;
        }
    }

    if (fieldIndex < 10 || !statusValid)
        return false;

    // NMEA RMC timestamps are always UTC. Convert directly to Unix epoch
    // without mktime() so the configured local TZ does not shift the clock.
    int64_t year = (int64_t)time.tm_year + 1900;
    int64_t month = (int64_t)time.tm_mon + 1;
    int64_t day = (int64_t)time.tm_mday;
    year -= (month <= 2) ? 1 : 0;
    int64_t era = (year >= 0 ? year : year - 399) / 400;
    int64_t yoe = year - era * 400;
    int64_t doy = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
    int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    int64_t days = era * 146097 + doe - 719468;
    int64_t epoch = days * 86400LL +
                    (int64_t)time.tm_hour * 3600LL +
                    (int64_t)time.tm_min * 60LL +
                    (int64_t)time.tm_sec;
    if (epoch < 0)
        return false;

    tv->tv_sec = (time_t)epoch;
    return true;
}

void GPS::_handleLine(unsigned char *buffer, uint16_t len)
{
    uint64_t startTime = esp_timer_get_time();
    if (len > 6 && buffer[0] == '$' && memcmp(buffer + 3, "RMC", 3) == 0)
    {
        timeval tv;
        if (parseRMCTime(buffer, len, &tv))
        {
            if (_nextSync < startTime)
            {
                _nextSync = startTime + 300 * 1000 * 1000; // every 5 minutes

                int64_t elapsed_us = esp_timer_get_time() - startTime;
                tv.tv_usec += elapsed_us;
                while (tv.tv_usec >= 1000000) {
                    tv.tv_sec++;
                    tv.tv_usec -= 1000000;
                }
                _clk->setTime(&tv);
            }
        }
    }
}
