/*
 *  systemclock.cpp is part of the HB-RF-ETH firmware v2.0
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

#include "systemclock.h"
#include <sys/time.h>
#include <time.h>
#include "esp_log.h"

static const char *TAG = "SystemClock";

#define get_tzname(isdst) isdst > 0 ? *(tzname + 1) : *tzname

void updateRtcTask(void *parameter)
{
    Rtc *_rtc = (Rtc *)parameter;

    for (;;)
    {
        if (ulTaskNotifyTake(pdTRUE, portMAX_DELAY) == 0)
            continue;

        struct timeval tv;
        gettimeofday(&tv, NULL);
        _rtc->SetTime(tv);

        struct tm now;
        localtime_r(&tv.tv_sec, &now);

        ESP_LOGI(TAG, "Updated RTC to %02d-%02d-%02d %02d:%02d:%02d %s", now.tm_year + 1900, now.tm_mon + 1, now.tm_mday, now.tm_hour, now.tm_min, now.tm_sec, get_tzname(now.tm_isdst));
    }
}

SystemClock::SystemClock(Rtc *rtc) : _rtc(rtc)
{
}

void SystemClock::start(void)
{
    if (_rtc)
    {
        struct timeval tv = _rtc->GetTime();
        settimeofday(&tv, NULL);
        portENTER_CRITICAL(&_syncTimeMux);
        _lastSyncTime = tv;
        portEXIT_CRITICAL(&_syncTimeMux);

        time_t nowtime = tv.tv_sec;
        struct tm now;
        if (localtime_r(&nowtime, &now) != NULL) {
            ESP_LOGI(TAG, "Updated time from RTC to %02d-%02d-%02d %02d:%02d:%02d %s",
                     now.tm_year + 1900, now.tm_mon + 1, now.tm_mday,
                     now.tm_hour, now.tm_min, now.tm_sec, get_tzname(now.tm_isdst));
        }

        if (xTaskCreate(updateRtcTask, "SystemClock_RtcUpdateTask",
                        4096, _rtc, 10, &_tHandle) != pdPASS) {
            _tHandle = NULL;
            ESP_LOGE(TAG, "Failed to create RTC update task");
        }
    }
}

void SystemClock::stop(void)
{
    if (_tHandle != NULL)
    {
        vTaskDelete(_tHandle);
        _tHandle = NULL;
    }
}

void SystemClock::setTime(struct timeval *tv)
{
    settimeofday(tv, NULL);
    portENTER_CRITICAL(&_syncTimeMux);
    _lastSyncTime = *tv;
    portEXIT_CRITICAL(&_syncTimeMux);

    if (_tHandle != NULL)
    {
        xTaskNotifyGive(_tHandle);
    }
}

struct timeval SystemClock::getTime()
{
    struct timeval tv;
    gettimeofday(&tv, NULL);
    return tv;
}

struct timeval SystemClock::getLastSyncTime()
{
    portENTER_CRITICAL(&_syncTimeMux);
    struct timeval tv = _lastSyncTime;
    portEXIT_CRITICAL(&_syncTimeMux);
    return tv;
}

struct tm SystemClock::getLocalTime(void)
{
    time_t now;
    time(&now);

    struct tm info;
    localtime_r(&now, &info);

    return info;
}
