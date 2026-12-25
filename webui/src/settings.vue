<template>
  <div class="settings-page page-shell">
    <section class="page-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow">
          <AppIcon name="settings" />
          {{ t('nav.settings') }}
        </span>
        <h1 class="hero-title">{{ t('nav.settings') }}</h1>
        <p class="hero-subtitle">{{ t('settings.networkSettings') }} · {{ t('settings.timeSettings') }} · {{ t('settings.backupRestore') }}</p>
      </div>
      <!-- Korrekturauftrag §9: the hero previously repeated every tab name as
           a status chip, creating a second, ambiguous navigation layer. Now it
           shows only the device hostname + a NON-interactive saved/unsaved
           indicator that just reflects form state (the segmented control below
           is the single navigation surface). -->
      <div class="hero-meta">
        <span class="meta-chip"><AppIcon name="board" /> {{ hostname || 'HB-RF-ETH-ng' }}</span>
        <span class="save-state" :class="hasUnsavedChanges ? 'is-unsaved' : 'is-saved'" aria-live="polite">
          <AppIcon :name="hasUnsavedChanges ? 'alert' : 'check'" />
          {{ hasUnsavedChanges ? t('settings.unsavedChanges') : t('settings.allSaved') }}
        </span>
      </div>
    </section>

    <!-- Tabs Navigation (iOS Style Segmented Control) -->
    <div class="tabs-container">
      <div class="segmented-control" :style="{ '--settings-tab-count': tabs.length }">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          :class="['segment-btn', { active: activeTab === tab.id }]"
          @click="activeTab = tab.id"
        >
          <AppIcon :name="tab.icon" />
          <span class="segment-label">{{ tab.label }}</span>
        </button>
      </div>
    </div>

    <!-- Initial load failed: without this banner the form silently sits on
         hardcoded defaults while saving stays disabled. -->
    <BAlert v-if="loadFailed" variant="danger" show class="load-banner">
      <div class="load-banner-row">
        <span>{{ t('settings.loadError') }}</span>
        <BButton variant="outline-danger" size="sm" :disabled="reloading" @click="performInitialLoad">
          {{ t('settings.retryLoad') }}
        </BButton>
      </div>
    </BAlert>

    <!-- Tab Content -->
    <div class="settings-content">
      <!-- General Tab -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'general'" class="tab-panel">
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.security') }}</h3>
            </div>
            <div class="card-body">
              <div class="security-item">
                <div class="security-info">
                  <h4 id="settings-adminUsername-label">{{ t('settings.adminUsername') }}</h4>
                  <p>{{ t('settings.adminUsernameHint') }}</p>
                </div>
                <div class="security-control-row">
                  <BFormInput
                    v-model.trim="adminUsername"
                    aria-labelledby="settings-adminUsername-label"
                    class="security-control"
                    type="text"
                    autocomplete="username"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck="false"
                    :state="v$.adminUsername.$error ? false : null"
                  />
                  <BFormInvalidFeedback v-if="v$.adminUsername.$error">
                    {{ t('settings.validation.invalidUsername') }}
                  </BFormInvalidFeedback>
                  <BButton
                    variant="primary"
                    class="security-save-btn"
                    @click="saveSettingsClick"
                    :disabled="v$.adminUsername.$error || !adminUsernameChanged"
                  >
                    {{ t('common.save') }}
                  </BButton>
                </div>
              </div>

              <div class="security-item">
                <div class="security-info">
                  <h4>{{ t('settings.changePassword') }}</h4>
                  <p>{{ t('settings.changePasswordHint') }}</p>
                </div>
                <BButton variant="primary" @click="showPasswordModal = true">
                  {{ t('settings.changePasswordBtn') }}
                </BButton>
              </div>

              <!-- Browser-local inactivity timeout (issue #541). Applied at
                   once and kept in this browser only, so it is neither part of
                   the device settings payload nor of the unsaved-changes
                   tracker. -->
              <div class="security-item">
                <div class="security-info">
                  <h4 id="settings-idleTimeout-label">{{ t('settings.idleTimeout') }}</h4>
                  <p>{{ t('settings.idleTimeoutHint') }}</p>
                </div>
                <div class="security-control-row">
                  <BFormSelect
                    id="settings-idleTimeout"
                    class="security-control"
                    aria-labelledby="settings-idleTimeout-label"
                    :model-value="idleTimeoutSelection"
                    :options="idleTimeoutOptions"
                    @update:model-value="onIdleTimeoutSelect"
                  />
                  <div v-if="idleTimeoutSelection === IDLE_TIMEOUT_CUSTOM" class="security-control">
                    <BFormInput
                      id="settings-idleTimeoutCustom"
                      v-model="idleTimeoutCustom"
                      type="number"
                      inputmode="numeric"
                      :min="IDLE_TIMEOUT_MINUTES_MIN"
                      :max="IDLE_TIMEOUT_MINUTES_MAX"
                      step="1"
                      aria-labelledby="settings-idleTimeout-label"
                      :state="idleTimeoutCustomError ? false : null"
                      @input="idleTimeoutCustomError = false"
                      @change="applyCustomIdleTimeout"
                    />
                    <BFormInvalidFeedback v-if="idleTimeoutCustomError">
                      {{ t('settings.idleTimeoutInvalid', { max: IDLE_TIMEOUT_MINUTES_MAX }) }}
                    </BFormInvalidFeedback>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.ccuSettings') }}</h3>
            </div>
            <div class="card-body">
              <div class="form-group">
                <label for="settings-ccuIpAddress" class="form-label">{{ t('settings.ccuIpAddress') }}</label>
                <BFormInput id="settings-ccuIpAddress"
                  type="text"
                  v-model="ccuIP"
                  trim
                  placeholder="192.168.x.x or 2001:db8::1"
                  :state="v$.ccuIP.$error ? false : null"
                />
                <BFormInvalidFeedback v-if="v$.ccuIP.$error">
                  {{ t('settings.validation.invalidIpv4OrIpv6') }}
                </BFormInvalidFeedback>
                <div class="form-text text-warning mt-2">
                  <small>{{ t('settings.ccuIpHint') }}</small>
                </div>
              </div>
            </div>
          </div>

          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.systemSettings') }}</h3>
            </div>
            <div class="card-body">
              <div class="form-group">
                <label for="settings-ledBrightness" class="form-label">{{ t('settings.ledBrightness') }}</label>
                <div class="brightness-control">
                  <AppIcon name="sun" class="brightness-icon dim" />
                  <input id="settings-ledBrightness"
                    type="range"
                    v-model.number="ledBrightness"
                    min="0"
                    max="100"
                    step="5"
                    class="ios-slider"
                  />
                  <AppIcon name="sun" class="brightness-icon" />
                  <span class="brightness-value">{{ ledBrightness }}%</span>
                </div>
              </div>

              <div class="form-group mt-4">
                <label class="form-label fw-bold">{{ t('settings.ledPrograms') }}</label>
                <div class="led-programs-grid">
                  <div class="led-program-item" v-for="program in ledPrograms" :key="program.id">
                    <label class="form-label small" :for="`led-program-${program.id}`">{{ program.label }}</label>
                    <BFormSelect
                      :id="`led-program-${program.id}`"
                      :model-value="getLedProgramValue(program.id)"
                      @update:model-value="setLedProgramValue(program.id, $event)"
                      :options="ledPatterns"
                      size="sm"
                    />
                  </div>
                </div>
                <div class="form-text mt-2">
                  <small>{{ t('settings.ledProgramsHelp') }}</small>
                </div>
              </div>

              <!-- Opt-in weekly maintenance restart. Off by default and
                   clearly marked: an automatic restart interrupts the CCU
                   relay for ~45 seconds. -->
              <div class="form-group mt-4">
                <div class="form-check form-switch">
                  <input
                    id="restartScheduleEnabled"
                    class="form-check-input"
                    type="checkbox"
                    v-model="restartScheduleEnabled"
                  />
                  <label class="form-check-label fw-bold" for="restartScheduleEnabled">
                    {{ t('settings.restartSchedule.title') }}
                  </label>
                </div>
                <div v-if="restartScheduleEnabled" class="restart-schedule-row mt-2">
                  <BFormSelect
                    v-model="restartScheduleDay"
                    :options="restartScheduleDayOptions"
                    size="sm"
                  />
                  <input
                    type="time"
                    class="form-control form-control-sm restart-schedule-time"
                    v-model="restartScheduleTime"
                  />
                </div>
                <div class="form-text mt-2">
                  <small>{{ t('settings.restartSchedule.help') }}</small>
                </div>
              </div>
            </div>
          </div>

          <!-- Korrekturauftrag §7: opt-in to experimental features. Hidden by
               default; enabling reveals the experimental tab + any experimental
               nav entries. Stored experimental values are NOT deleted on
               disable (we only hide the UI). -->
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.advancedTitle') }}</h3>
            </div>
            <div class="card-body">
              <BAlert variant="warning" :model-value="true" fade class="mb-3">
                {{ t('settings.showExperimentalWarning') }}
              </BAlert>
              <div class="switch-row">
                <label class="switch-label" for="settings-experimental">{{ t('settings.showExperimental') }}</label>
                <div class="form-check form-switch">
                  <input
                    id="settings-experimental"
                    class="form-check-input"
                    type="checkbox"
                    role="switch"
                    :checked="experimentalStore.showExperimental"
                    @change="onToggleExperimental($event.target.checked)"
                  >
                </div>
              </div>
              <div class="form-text mt-2">
                <small>{{ t('settings.showExperimentalHint') }}</small>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Network Tab -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'network'" class="tab-panel">
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.networkSettings') }}</h3>
            </div>
            <div class="card-body">
              <div class="form-group mb-3">
                <label for="settings-hostname" class="form-label">{{ t('settings.hostname') }}</label>
                <BFormInput id="settings-hostname"
                  type="text"
                  v-model="hostname"
                  trim
                  maxlength="63"
                  :state="v$.hostname.$error ? false : null"
                />
                <BFormInvalidFeedback v-if="v$.hostname.$error">
                  {{ t('settings.validation.invalidHostname') }}
                </BFormInvalidFeedback>
              </div>

              <div class="form-group mb-3">
                <div class="switch-row">
                  <label class="switch-label" for="settings-dhcp">{{ t('settings.dhcp') }}</label>
                  <div class="form-check form-switch">
                    <input id="settings-dhcp" class="form-check-input" type="checkbox" v-model="useDHCP">
                  </div>
                </div>
              </div>

              <div v-if="!useDHCP" class="manual-network-settings">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label for="settings-ipAddress" class="form-label">{{ t('settings.ipAddress') }}</label>
                    <BFormInput id="settings-ipAddress" type="text" v-model="localIP" trim :state="v$.localIP.$error ? false : null" />
                    <BFormInvalidFeedback v-if="v$.localIP.$error">
                      {{ t('settings.validation.invalidIpv4') }}
                    </BFormInvalidFeedback>
                  </div>
                  <div class="col-md-6">
                    <label for="settings-netmask" class="form-label">{{ t('settings.netmask') }}</label>
                    <BFormInput id="settings-netmask" type="text" v-model="netmask" trim :state="v$.netmask.$error ? false : null" />
                    <BFormInvalidFeedback v-if="v$.netmask.$error">
                      {{ t('settings.validation.invalidNetmask') }}
                    </BFormInvalidFeedback>
                  </div>
                  <div class="col-md-6">
                    <label for="settings-gateway" class="form-label">{{ t('settings.gateway') }}</label>
                    <BFormInput id="settings-gateway" type="text" v-model="gateway" trim :state="v$.gateway.$error ? false : null" />
                    <BFormInvalidFeedback v-if="v$.gateway.$error">
                      {{ t('settings.validation.invalidIpv4') }}
                    </BFormInvalidFeedback>
                  </div>
                  <div class="col-md-6">
                    <label for="settings-dns1" class="form-label">{{ t('settings.dns1') }}</label>
                    <BFormInput id="settings-dns1" type="text" v-model="dns1" trim :state="v$.dns1.$error ? false : null" />
                    <BFormInvalidFeedback v-if="v$.dns1.$error">
                      {{ t('settings.validation.invalidIpv4') }}
                    </BFormInvalidFeedback>
                  </div>
                  <div class="col-md-6">
                    <label for="settings-dns2" class="form-label">{{ t('settings.dns2') }}</label>
                    <BFormInput id="settings-dns2" type="text" v-model="dns2" trim :state="v$.dns2.$error ? false : null" />
                    <BFormInvalidFeedback v-if="v$.dns2.$error">
                      {{ t('settings.validation.invalidIpv4') }}
                    </BFormInvalidFeedback>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.ipv6Settings') }}</h3>
            </div>
            <div class="card-body">
              <div class="form-group">
                <div class="switch-row">
                  <label class="switch-label" for="settings-ipv6">{{ t('settings.enableIPv6') }}</label>
                  <div class="form-check form-switch">
                    <input id="settings-ipv6" class="form-check-input" type="checkbox" v-model="enableIPv6">
                  </div>
                </div>
              </div>

              <template v-if="enableIPv6">
                <div class="form-group mt-3">
                  <label class="form-label">{{ t('settings.ipv6Mode') }}</label>
                  <div class="mode-selector">
                    <button
                      :class="['mode-btn', { active: ipv6Mode === 'auto' }]"
                      @click="ipv6Mode = 'auto'"
                    >
{{ t('settings.ipv6Auto') }}
</button>
                    <button
                      :class="['mode-btn', { active: ipv6Mode === 'static' }]"
                      @click="ipv6Mode = 'static'"
                    >
{{ t('settings.ipv6Static') }}
</button>
                  </div>
                </div>

                <template v-if="ipv6Mode === 'static'">
                  <div class="row g-3 mt-2">
                    <div class="col-12">
                      <label for="settings-ipv6Address" class="form-label">{{ t('settings.ipv6Address') }}</label>
                      <BFormInput id="settings-ipv6Address"
                        type="text"
                        v-model="ipv6Address"
                        trim
                        placeholder="2001:db8::1"
                        :state="v$.ipv6Address.$error ? false : null"
                      />
                      <BFormInvalidFeedback v-if="v$.ipv6Address.$error">
                        {{ t('settings.validation.invalidIpv6') }}
                      </BFormInvalidFeedback>
                    </div>
                    <div class="col-md-4">
                      <label for="settings-ipv6PrefixLength" class="form-label">{{ t('settings.ipv6PrefixLength') }}</label>
                      <BFormInput id="settings-ipv6PrefixLength"
                        type="number"
                        v-model.number="ipv6PrefixLength"
                        min="1"
                        max="128"
                        placeholder="64"
                        :state="v$.ipv6PrefixLength.$error ? false : null"
                      />
                      <BFormInvalidFeedback v-if="v$.ipv6PrefixLength.$error">
                        {{ t('settings.validation.invalidIpv6Prefix') }}
                      </BFormInvalidFeedback>
                    </div>
                    <div class="col-md-8">
                      <label for="settings-ipv6Gateway" class="form-label">{{ t('settings.ipv6Gateway') }}</label>
                      <BFormInput id="settings-ipv6Gateway"
                        type="text"
                        v-model="ipv6Gateway"
                        trim
                        placeholder="2001:db8::1"
                        :state="v$.ipv6Gateway.$error ? false : null"
                      />
                      <BFormInvalidFeedback v-if="v$.ipv6Gateway.$error">
                        {{ t('settings.validation.invalidIpv6') }}
                      </BFormInvalidFeedback>
                    </div>
                    <div class="col-md-6">
                      <label for="settings-ipv6Dns1" class="form-label">{{ t('settings.ipv6Dns1') }}</label>
                      <BFormInput id="settings-ipv6Dns1"
                        type="text"
                        v-model="ipv6Dns1"
                        trim
                        placeholder="2001:4860:4860::8888"
                        :state="v$.ipv6Dns1.$error ? false : null"
                      />
                      <BFormInvalidFeedback v-if="v$.ipv6Dns1.$error">
                        {{ t('settings.validation.invalidIpv6') }}
                      </BFormInvalidFeedback>
                    </div>
                    <div class="col-md-6">
                      <label for="settings-ipv6Dns2" class="form-label">{{ t('settings.ipv6Dns2') }}</label>
                      <BFormInput id="settings-ipv6Dns2"
                        type="text"
                        v-model="ipv6Dns2"
                        trim
                        placeholder="2001:4860:4860::8844"
                        :state="v$.ipv6Dns2.$error ? false : null"
                      />
                      <BFormInvalidFeedback v-if="v$.ipv6Dns2.$error">
                        {{ t('settings.validation.invalidIpv6') }}
                      </BFormInvalidFeedback>
                    </div>
                  </div>
                </template>
              </template>
            </div>
          </div>

          <div class="settings-card mt-3">
            <div class="card-header">
              <h3>{{ t('settings.ping.title') }}</h3>
            </div>
            <div class="card-body">
              <div class="form-group mb-3">
                <label for="settings-ping-target" class="form-label">{{ t('settings.ping.target') }}</label>
                <div class="ping-controls">
                  <BFormInput id="settings-ping-target"
                    type="text"
                    v-model="pingTarget"
                    trim
                    :placeholder="t('settings.ping.placeholder')"
                    @keyup.enter="runPing"
                  />
                  <BButton
                    variant="primary"
                    class="ping-action"
                    @click="runPing"
                    :disabled="pingLoading || !pingTarget"
                  >
                    <span v-if="pingLoading" class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                    <span v-else>{{ t('settings.ping.button') }}</span>
                  </BButton>
                </div>
              </div>
              <div v-if="pingResult !== null" :class="['alert', pingResult.success ? 'alert-success' : 'alert-danger']">
                <span v-if="pingResult.success">{{ t('settings.ping.success', { latency: pingResult.latency }) }}</span>
                <span v-else>{{ pingErrorMessage }}</span>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Time Tab -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'time'" class="tab-panel">
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.timeSettings') }}</h3>
            </div>
            <div class="card-body">
              <label class="form-label mb-3">{{ t('settings.timesource') }}</label>
              <div class="source-selector">
                <button
                  v-for="source in timeSources"
                  :key="source.value"
                  :class="['source-card', { active: timesource === source.value }]"
                  @click="timesource = source.value"
                >
                  <span class="source-icon"><AppIcon :name="source.icon" /></span>
                  <span class="source-label">{{ source.label }}</span>
                  <span v-if="timesource === source.value" class="check-icon"><AppIcon name="check" /></span>
                </button>
              </div>

              <div v-if="isNtpActivated" class="form-group mt-4">
                <label for="settings-ntpServer" class="form-label">{{ t('settings.ntpServer') }}</label>
                <BFormInput id="settings-ntpServer"
                  type="text"
                  v-model="ntpServer"
                  trim
                  :state="v$.ntpServer.$error ? false : null"
                />
                <BFormInvalidFeedback v-if="v$.ntpServer.$error">
                  {{ t('settings.validation.invalidNtpServer') }}
                </BFormInvalidFeedback>
              </div>
              <div v-if="isDcfActivated" class="form-group mt-4">
                <label for="settings-dcfOffset" class="form-label">{{ t('settings.dcfOffset') }} (µs)</label>
                <BFormInput id="settings-dcfOffset"
                  type="number"
                  v-model.number="dcfOffset"
                  min="0"
                  :state="v$.dcfOffset.$error ? false : null"
                />
              </div>
              <div v-if="isGpsActivated" class="form-group mt-4">
                <label for="settings-gpsBaudrate" class="form-label">{{ t('settings.gpsBaudrate') }}</label>
                <BFormSelect id="settings-gpsBaudrate" v-model.number="gpsBaudrate">
                  <BFormSelectOption :value="4800">4800</BFormSelectOption>
                  <BFormSelectOption :value="9600">9600</BFormSelectOption>
                  <BFormSelectOption :value="19200">19200</BFormSelectOption>
                  <BFormSelectOption :value="38400">38400</BFormSelectOption>
                  <BFormSelectOption :value="57600">57600</BFormSelectOption>
                  <BFormSelectOption :value="115200">115200</BFormSelectOption>
                </BFormSelect>
              </div>
              <div class="form-group mt-4">
                <label for="settings-timezonePreset" class="form-label">{{ t('settings.timezone') }}</label>
                <BFormSelect id="settings-timezonePreset" v-model="timezonePreset">
                  <BFormSelectOption
                    v-for="preset in timezonePresets"
                    :key="preset.value"
                    :value="preset.value"
                  >
{{ preset.label }}
</BFormSelectOption>
                  <BFormSelectOption :value="TIMEZONE_CUSTOM">{{ t('settings.timezoneCustom') }}</BFormSelectOption>
                </BFormSelect>
                <BFormInput
                  v-if="timezonePreset === TIMEZONE_CUSTOM"
                  :aria-label="`${t('settings.timezone')}: ${t('settings.timezoneCustom')}`"
                  type="text"
                  v-model="timezone"
                  trim
                  class="mt-2"
                  :state="v$.timezone.$error ? false : null"
                />
                <BFormInvalidFeedback v-if="v$.timezone.$error">
                  {{ t('settings.validation.invalidTimezone') }}
                </BFormInvalidFeedback>
                <div class="form-text">
                  {{ t('settings.timezoneHelp') }}<template v-if="timezonePreview"> — {{ t('settings.timezoneNow', { time: timezonePreview }) }}</template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Backup Tab -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'backup'" class="tab-panel">
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.backupRestore') }}</h3>
            </div>
            <div class="card-body">
              <div class="backup-guidance">
                <div class="backup-security-warning" role="alert">
                  <strong>{{ t('settings.backupSecurityTitle') }}</strong>
                  <p>{{ t('settings.backupSecurityText') }}</p>
                </div>
                <p class="backup-template-info">{{ t('settings.backupTemplateInfo') }}</p>
              </div>
              <div class="backup-grid">
                <div class="action-tile" @click="downloadBackup">
                  <span class="tile-icon"><AppIcon name="download" /></span>
                  <div class="tile-content">
                    <h4>{{ t('settings.downloadBackup') }}</h4>
                    <p>{{ t('settings.backupInfo') }}</p>
                  </div>
                  <span class="tile-arrow"><AppIcon name="arrowRight" /></span>
                </div>

                <div class="action-tile" @click="$refs.fileInput.click()">
                  <span class="tile-icon"><AppIcon name="upload" /></span>
                  <div class="tile-content">
                    <h4>{{ t('settings.restore') }}</h4>
                    <p>{{ t('settings.restoreInfo') }}</p>
                  </div>
                  <span class="tile-arrow"><AppIcon name="arrowRight" /></span>
                  <input
                    type="file"
                    ref="fileInput"
                    accept=".json"
                    @change="handleFileSelect"
                    class="file-input"
                  />
                </div>

                <div v-if="restoreFile" class="restore-confirm mt-3 p-3 bg-light rounded">
                  <p class="mb-2">{{ t('settings.selected', { name: restoreFile.name }) }}</p>
                  <BButton variant="warning" class="w-100" @click="restoreSettings" :disabled="isRestoring">
                    <span v-if="isRestoring" class="spinner-border spinner-border-sm me-2"></span>
                    {{ t('settings.restoreBtn') }}
                  </BButton>
                </div>
              </div>
            </div>
          </div>

          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.systemActions') }}</h3>
            </div>
            <div class="card-body">
              <div class="backup-grid">
                <button type="button" class="action-tile system-action warning" @click="openManualRestart">
                  <span class="tile-icon"><AppIcon name="refresh" /></span>
                  <span class="tile-content">
                    <h4>{{ t('firmware.restart') }}</h4>
                    <p>{{ t('firmware.restartSyncHint') }}</p>
                  </span>
                  <span class="tile-arrow"><AppIcon name="arrowRight" /></span>
                </button>

                <a class="action-tile system-action" href="/recovery">
                  <span class="tile-icon"><AppIcon name="restore" /></span>
                  <span class="tile-content">
                    <h4>{{ t('settings.openRecovery') }}</h4>
                    <p>{{ t('settings.openRecoveryHint') }}</p>
                  </span>
                  <span class="tile-arrow"><AppIcon name="arrowRight" /></span>
                </a>

                <button type="button" class="action-tile system-action danger" @click="showFactoryResetModal = true">
                  <span class="tile-icon"><AppIcon name="restore" /></span>
                  <span class="tile-content">
                    <h4>{{ t('firmware.factoryResetTitle') }}</h4>
                    <p>{{ t('firmware.factoryResetActionHint') }}</p>
                  </span>
                  <span class="tile-arrow"><AppIcon name="arrowRight" /></span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Design Tab (Korrekturauftrag §5): embeds the same ThemeSettings the
           standalone /theme page renders, so the header theme toggle and the
           settings page stay in sync via useThemeStore. -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'design'" class="tab-panel">
          <ThemeSettings embedded />
        </div>
      </Transition>

      <!-- Experimental Tab (Korrekturauftrag §7): only rendered when the user
           opted in via Settings → Allgemein. The tab is included in the
           segmented control conditionally, but guard the panel too so a stale
           activeTab=experimental can never render an orphan panel. -->
      <Transition name="fade" mode="out-in">
        <div v-if="activeTab === 'experimental' && experimentalStore.showExperimental" class="tab-panel">
          <div class="settings-card">
            <div class="card-header">
              <h3>{{ t('settings.experimentalTitle') }}</h3>
            </div>
            <div class="card-body">
              <div class="experimental-empty-state">
                <AppIcon name="check" />
                <div>
                  <strong>{{ t('settings.experimentalEmptyTitle') }}</strong>
                  <p>{{ t('settings.experimentalEmptyText') }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <!-- Floating Action Bar for Save -->
    <Transition name="slide-up">
      <div v-if="loadedSnapshot || showError" class="floating-footer" :class="{ idle: !hasUnsavedChanges && !showError }">
        <div class="footer-container">
          <BAlert
            variant="danger"
            :model-value="!!showError"
            dismissible
            fade
            @update:model-value="showError = null"
            class="footer-alert"
          >
{{ showError || t("settings.saveError") }}
</BAlert>

          <BButton
            variant="outline-secondary"
            size="lg"
            @click="resetToLoadedState"
            :disabled="!hasUnsavedChanges || saving"
            class="discard-btn"
          >
            {{ t('settings.discard') }}
          </BButton>

          <BButton
            variant="primary"
            size="lg"
            @click="saveSettingsClick"
            :disabled="v$.$error || !hasUnsavedChanges || saving"
            class="save-btn"
          >
            <span v-if="saving" class="spinner-border spinner-border-sm me-2"></span>
            {{ t('common.save') }}
          </BButton>
        </div>
      </div>
    </Transition>

    <!-- Password Change Modal -->
    <PasswordChangeModal v-model="showPasswordModal" :force-redirect="false" />
    <FactoryResetModal v-model="showFactoryResetModal" />

    <!-- Restart Confirmation Modal -->
    <BModal
      v-model="showRestartModal"
      :title="t('settings.restartTitle')"
      centered
      no-fade
    >
      <p>{{ restartAfterSettingsSave ? t('settings.restartMessage') : t('firmware.restartConfirm') }}</p>
      <BAlert
        v-if="true"
        variant="info"
        :model-value="true"
        fade
        class="mt-2 mb-0"
      >
        {{ t('firmware.restartFlashPauseHint', { seconds: FLASH_PAUSE_SECONDS }) }}
      </BAlert>
      <template #footer>
        <BButton variant="secondary" @click="showRestartModal = false">
          {{ t('settings.restartLater') }}
        </BButton>
        <BButton variant="danger" @click="performRestart" :disabled="isRestarting">
          <span v-if="isRestarting" class="spinner-border spinner-border-sm me-2"></span>
          {{ t('settings.restartNow') }}
        </BButton>
      </template>
    </BModal>
  </div>
</template>

<script setup>
import axios from 'axios'
import { ref, computed, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useVuelidate } from '@vuelidate/core'
import {
  required,
  maxLength,
  numeric,
  ipAddress,
  helpers,
  requiredIf,
  requiredUnless
} from '@vuelidate/validators'
import {
  useSettingsStore, useUiStore, useSysInfoStore, useRestartUiStore, useExperimentalStore,
  useLoginStore, FLASH_PAUSE_SECONDS,
  IDLE_TIMEOUT_MINUTES_DEFAULT, IDLE_TIMEOUT_MINUTES_MIN, IDLE_TIMEOUT_MINUTES_MAX
} from './stores.js'
import PasswordChangeModal from './components/PasswordChangeModal.vue'
import FactoryResetModal from './components/FactoryResetModal.vue'
import ThemeSettings from './theme.vue'
import { safeLocal } from './composables/useSafeStorage.js'

import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'

const { t } = useI18n()
const settingsStore = useSettingsStore()
const uiStore = useUiStore()
const sysInfoStore = useSysInfoStore()
const restartUiStore = useRestartUiStore()
const experimentalStore = useExperimentalStore()
const loginStore = useLoginStore()
const route = useRoute()
const router = useRouter()

// Password modal
const showPasswordModal = ref(false)
const showFactoryResetModal = ref(false)

// Tab management
const activeTab = ref(route.query.tab || 'general')

const tabs = computed(() => {
  const base = [
    { id: 'general', label: t('settings.tabGeneral'), icon: 'shield' },
    { id: 'network', label: t('settings.tabNetwork'), icon: 'network' },
    { id: 'time', label: t('settings.tabTime'), icon: 'clock' },
    { id: 'backup', label: t('settings.tabBackup'), icon: 'backup' },
    { id: 'design', label: t('settings.tabDesign'), icon: 'sun' }
  ]
  // Experimental tab is gated behind the opt-in flag (Korrekturauftrag §7).
  // Stored experimental values are preserved when the flag is off — we just
  // hide the entry. The tab itself renders an empty-state; concrete
  // experimental toggles would live here when one ships.
  if (experimentalStore.showExperimental) {
    base.push({ id: 'experimental', label: t('settings.tabExperimental'), icon: 'alert' })
  }
  return base
})

// Sync URL with tab change
watch(activeTab, (newTab) => {
  router.replace({ query: { ...route.query, tab: newTab } })
})

// Sync tab with URL change. Bounce unknown / hidden tabs (e.g. ?tab=experimental
// when the opt-in flag is off) back to General so a stale link can't strand
// the user on an orphan panel. `immediate: true` covers the very first mount
// where `route.query.tab` may already point at a hidden tab — `tabs` is
// declared above so the immediate callback can read it safely.
watch(() => route.query.tab, (newTab) => {
  if (newTab && tabs.value.some(tab => tab.id === newTab)) {
    activeTab.value = newTab
  } else if (newTab && !tabs.value.some(tab => tab.id === newTab)) {
    activeTab.value = 'general'
  }
}, { immediate: true })

const timeSources = computed(() => [
  { value: 0, icon: 'globe', label: t('settings.ntp') },
  { value: 1, icon: 'radio', label: t('settings.dcf') },
  { value: 2, icon: 'satellite', label: t('settings.gps') }
])

// Local form state
const restoreFile = ref(null)
const fileInput = ref(null)
const adminUsername = ref('admin')
const hostname = ref('')
const useDHCP = ref(true)
const localIP = ref('')
const netmask = ref('')
const gateway = ref('')
const dns1 = ref('')
const dns2 = ref('')
const ccuIP = ref('')

// IPv6 settings
const enableIPv6 = ref(false)
const ipv6Mode = ref('auto')
const ipv6Address = ref('')
const ipv6PrefixLength = ref(64)
const ipv6Gateway = ref('')
const ipv6Dns1 = ref('')
const ipv6Dns2 = ref('')

const pingTarget = ref('')
const pingLoading = ref(false)
const pingResult = ref(null)

const timesource = ref(0)
const dcfOffset = ref(0)
const gpsBaudrate = ref(9600)
const ntpServer = ref('')
const ledBrightness = ref(100)

// Opt-in weekly maintenance restart (firmware >= 2.4.0). Older firmware
// simply ignores the extra fields; the toggle loads as false.
const restartScheduleEnabled = ref(false)
const restartScheduleDay = ref(0)
const restartScheduleTime = ref('03:30')
const restartScheduleDayOptions = computed(() =>
  Array.from({ length: 7 }, (_, i) => ({ value: i, text: t(`settings.restartSchedule.day${i}`) }))
)
const restartScheduleHour = () => Number((restartScheduleTime.value.split(':')[0] || '3'))
const restartScheduleMinute = () => Number((restartScheduleTime.value.split(':')[1] || 30))

// POSIX TZ presets keep the common cases one click away; "custom" exposes the
// raw string the firmware stores and validates (charset + 64 chars).
const TIMEZONE_CUSTOM = '__custom__'
const timezonePresets = [
  { value: 'UTC0', label: 'UTC', iana: 'UTC' },
  { value: 'CET-1CEST,M3.5.0,M10.5.0/3', label: 'Europe/Berlin (CET/CEST)', iana: 'Europe/Berlin' },
  { value: 'GMT0BST,M3.5.0/1,M10.5.0', label: 'Europe/London (GMT/BST)', iana: 'Europe/London' }
]
const timezone = ref('UTC0')
const timezonePreset = computed({
  get: () => timezonePresets.some(p => p.value === timezone.value) ? timezone.value : TIMEZONE_CUSTOM,
  set: value => { if (value !== TIMEZONE_CUSTOM) timezone.value = value }
})
// Wall-clock preview for the chosen zone. Only presets carry an IANA name the
// browser Intl database can render; raw POSIX strings have no equivalent.
const timezonePreview = computed(() => {
  const preset = timezonePresets.find(p => p.value === timezone.value)
  if (!preset) return null
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone: preset.iana, hour: '2-digit', minute: '2-digit' }).format(new Date())
  } catch {
    return null
  }
})

// Korrekturauftrag §7: persist + immediately apply the experimental-visibility
// flag. Stored experimental values are untouched — we only flip the client
// gate, which the header nav + this tab list read reactively.
function onToggleExperimental(value) {
  experimentalStore.setShowExperimental(value)
  // If the user just disabled the flag while sitting on the experimental tab,
  // bounce them back to General so they don't see an empty panel.
  if (!value && activeTab.value === 'experimental') {
    activeTab.value = 'general'
  }
  uiStore.pushToast({
    type: 'info',
    title: t('common.success'),
    message: value ? t('settings.showExperimentalOn') : t('settings.showExperimentalOff'),
    duration: 2200
  })
}

// Inactivity timeout (issue #541): a browser-local preference owned by
// useLoginStore. The presets cover the common durations; "custom" reveals a
// free entry from 1 to IDLE_TIMEOUT_MINUTES_MAX minutes. Everything applies at
// once — there is nothing to save on the device, which is why this stays out
// of buildSettingsPayload() and of the unsaved-changes tracker.
const IDLE_TIMEOUT_CUSTOM = 'custom'
const idleTimeoutPresets = [
  IDLE_TIMEOUT_MINUTES_DEFAULT, 15, 30, 60, 120, 480, IDLE_TIMEOUT_MINUTES_MAX
]
const idleTimeoutOptionLabel = (minutes) => {
  if (minutes === IDLE_TIMEOUT_MINUTES_DEFAULT) return t('settings.idleTimeoutDefaultOption', { minutes })
  if (minutes === IDLE_TIMEOUT_MINUTES_MAX) return t('settings.idleTimeoutMaxOption', { minutes })
  return t('settings.idleTimeoutMinutes', { minutes })
}
const idleTimeoutOptions = computed(() => [
  ...idleTimeoutPresets.map(minutes => ({ value: String(minutes), text: idleTimeoutOptionLabel(minutes) })),
  { value: IDLE_TIMEOUT_CUSTOM, text: t('settings.idleTimeoutCustom') }
])
const applyIdleTimeout = (minutes) => {
  if (!loginStore.setIdleTimeoutMinutes(minutes)) return false
  uiStore.pushToast({
    type: 'info',
    title: t('common.success'),
    message: t('settings.idleTimeoutSaved', { minutes }),
    duration: 2200
  })
  return true
}
// What the select shows: a preset, or IDLE_TIMEOUT_CUSTOM while the free entry
// is in use. This is page state — the store only ever holds a valid number of
// minutes, so choosing "custom" alone must not be derived from it.
const idleTimeoutSelectionFor = (minutes) => idleTimeoutPresets.includes(minutes)
  ? String(minutes)
  : IDLE_TIMEOUT_CUSTOM
const idleTimeoutSelection = ref('')
watch(() => loginStore.idleTimeoutMinutes, (minutes) => {
  idleTimeoutSelection.value = idleTimeoutSelectionFor(minutes)
}, { immediate: true })
const onIdleTimeoutSelect = (value) => {
  idleTimeoutSelection.value = value
  if (value !== IDLE_TIMEOUT_CUSTOM) applyIdleTimeout(Number(value))
}
const idleTimeoutCustom = ref('')
const idleTimeoutCustomError = ref(false)
watch([idleTimeoutSelection, () => loginStore.idleTimeoutMinutes], ([selection, minutes]) => {
  // Opening the free entry starts from the value in force, so a stored custom
  // value such as 45 shows up as 45 rather than as an empty field. Following
  // the store value also keeps the field current when another tab of this
  // browser changes the timeout while it is open.
  if (selection === IDLE_TIMEOUT_CUSTOM) {
    idleTimeoutCustom.value = String(minutes)
    idleTimeoutCustomError.value = false
  }
}, { immediate: true })
const applyCustomIdleTimeout = (event) => {
  idleTimeoutCustomError.value = !applyIdleTimeout(Number(event.target.value))
}

// LED Programs
const ledPrograms = computed(() => [
  { id: 'idle', label: t('settings.ledProgramIdle') },
  { id: 'ccu_disconnected', label: t('settings.ledProgramCcuDisconnected') },
  { id: 'ccu_connected', label: t('settings.ledProgramCcuConnected') },
  { id: 'update_available', label: t('settings.ledProgramUpdateAvailable') },
  { id: 'error', label: t('settings.ledProgramError') },
  { id: 'booting', label: t('settings.ledProgramBooting') },
  { id: 'update_in_progress', label: t('settings.ledProgramUpdateInProgress') }
])

const ledPatterns = computed(() => [
  { value: 0, text: t('settings.ledPatternOff') },
  { value: 1, text: t('settings.ledPatternOn') },
  { value: 2, text: t('settings.ledPatternBlink') },
  { value: 3, text: t('settings.ledPatternBlinkInv') },
  { value: 4, text: t('settings.ledPatternFastBlink') },
  { value: 5, text: t('settings.ledPatternSlowBlink') },
  { value: 6, text: t('settings.ledPatternBlink2x') },
  { value: 7, text: t('settings.ledPatternBlink3x') },
  { value: 8, text: t('settings.ledPatternBreathing') },
  { value: 9, text: t('settings.ledPatternHeartbeat') },
  { value: 10, text: t('settings.ledPatternStrobe') }
])

const ledProgramValues = ref({
  idle: 1,
  ccu_disconnected: 5,
  ccu_connected: 6,
  update_available: 4,
  error: 10,
  booting: 4,
  update_in_progress: 5
})

const getLedProgramValue = (programId) => {
  return ledProgramValues.value[programId] ?? 1
}

const setLedProgramValue = (programId, value) => {
  ledProgramValues.value[programId] = parseInt(value)
}

const showError = ref(null)  // Can be null or a string with error message
const showRestartModal = ref(false)
const isRestarting = ref(false)
// True while the save request is in flight; the footer buttons stay disabled
// so the same settings cannot be posted twice.
const saving = ref(false)
const restartAfterSettingsSave = ref(false)
const pendingRestartUrl = ref(null)
const isRestoring = ref(false)
const loadedSnapshot = ref('')

// Computed flags
const isNtpActivated = computed(() => timesource.value === 0)
const isDcfActivated = computed(() => timesource.value === 1)
const isGpsActivated = computed(() => timesource.value === 2)
const isIPv6Static = computed(() => enableIPv6.value && ipv6Mode.value === 'static')
const pingErrorMessage = computed(() => {
  const error = pingResult.value?.error
  const supportedErrors = ['invalid_target', 'dns_failed', 'timeout', 'unauthorized', 'internal']
  return t(`settings.ping.${supportedErrors.includes(error) ? error : 'failure'}`)
})
const localizedApiError = (error, fallbackKey = 'settings.saveError') => {
  const code = error?.response?.data?.error
  const keys = {
    invalid_username: 'settings.validation.invalidUsername',
    invalid_password: 'changePassword.passwordTooShort',
    invalid_hostname: 'settings.validation.invalidHostname',
    invalid_ipv4: 'settings.validation.invalidIpv4',
    invalid_netmask: 'settings.validation.invalidNetmask',
    invalid_network: 'settings.validation.invalidNetwork',
    invalid_ntp_server: 'settings.validation.invalidNtpServer',
    invalid_ccu_address: 'settings.validation.invalidIpv4OrIpv6',
    invalid_ipv6: 'settings.validation.invalidIpv6',
    invalid_ipv6_prefix: 'settings.validation.invalidIpv6Prefix',
    invalid_ipv6_mode: 'settings.validation.invalidIpv6Mode',
    invalid_time_source: 'settings.validation.invalidTimeSource',
    invalid_dcf_offset: 'settings.validation.invalidDcfOffset',
    invalid_gps_baudrate: 'settings.validation.invalidGpsBaudrate',
    invalid_led_brightness: 'settings.validation.invalidLedBrightness'
  }
  return t(keys[code] || fallbackKey)
}

// Keep these validators aligned with main/validation.cpp. Settings already
// accepted by the firmware must never make an unrelated bulk save silently
// fail in the WebUI.
const hostname_validator = (value) => {
  if (!value) return true
  if (value.length > 63 || !/^[a-zA-Z0-9]/.test(value) || !/^[a-zA-Z0-9.-]+$/.test(value)) return false
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '-' && (i === 0 || i === value.length - 1 || value[i - 1] === '.' || value[i + 1] === '.')) {
      return false
    }
  }
  return true
}
const username_validator = helpers.regex(/^[a-zA-Z0-9._-]{1,32}$/)
const parseIpv4 = value => {
  if (typeof value !== 'string') return null
  const parts = value.split('.')
  if (parts.length !== 4 ||
      parts.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) {
    return null
  }
  return parts.map(Number)
}
const netmask_validator = value => {
  if (!value) return true
  const parts = parseIpv4(value)
  if (!parts) return false
  const bits = parts.map(part => part.toString(2).padStart(8, '0')).join('')
  return /^1*0*$/.test(bits)
}
const ipv6_validator = (value) => {
  if (!value) return true
  if (typeof value !== 'string' || value.length > 45 || value.includes(':::')) return false

  let normalized = value
  if (value.includes('.')) {
    const separator = value.lastIndexOf(':')
    if (separator < 0) return false
    const ipv4 = value.slice(separator + 1).split('.')
    if (ipv4.length !== 4 || ipv4.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return false
    // An embedded IPv4 suffix occupies two IPv6 hextets.
    normalized = `${value.slice(0, separator)}:0:0`
  }

  if ((normalized.match(/::/g) || []).length > 1) return false
  const hasCompression = normalized.includes('::')
  const [left = '', right = ''] = normalized.split('::')
  const leftParts = left ? left.split(':') : []
  const rightParts = right ? right.split(':') : []
  const validHextet = part => /^[0-9a-fA-F]{1,4}$/.test(part)
  if (!leftParts.every(validHextet) || !rightParts.every(validHextet)) return false

  const count = leftParts.length + rightParts.length
  return hasCompression ? count < 8 : count === 8
}
const hostnameOrIpv4Validator = value => {
  if (parseIpv4(value)) return true
  if (typeof value !== 'string' || !value || value.length > 253) return false
  return value.split('.').every(label =>
    label.length >= 1 &&
    label.length <= 63 &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)
  )
}
const ntp_server_validator = value => {
  if (!value) return true
  if (typeof value !== 'string' || value.length > 64) return false

  let host = value
  let port = ''
  if (value.startsWith('[')) {
    const bracket = value.indexOf(']')
    if (bracket < 0) return false
    host = value.slice(1, bracket)
    const suffix = value.slice(bracket + 1)
    if (suffix) {
      if (!suffix.startsWith(':')) return false
      port = suffix.slice(1)
    }
    if (!ipv6_validator(host)) return false
  } else {
    const colonCount = (value.match(/:/g) || []).length
    if (colonCount > 1) return ipv6_validator(value)
    if (colonCount === 1) {
      const separator = value.lastIndexOf(':')
      host = value.slice(0, separator)
      port = value.slice(separator + 1)
    }
    if (!hostnameOrIpv4Validator(host)) return false
  }

  if (!port) return !value.endsWith(':')
  return /^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
}

// Mirrors the firmware's validateTimezone(): POSIX TZ charset, 1..64 chars.
const timezone_validator = value => {
  if (typeof value !== 'string' || !value) return false
  if (value.length > 64) return false
  return /^[A-Za-z0-9<>+\-:,./]+$/.test(value)
}

// Custom validator for CCU IP that accepts both IPv4 and IPv6
const ccuIPValidator = (value) => {
  if (!value || value.trim() === '') return true // Allow empty
  // Check if it's a valid IPv4
  const ipv4Regex = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/
  if (ipv4Regex.test(value)) return true
  // Check if it's a valid IPv6
  const ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/
  if (ipv6Regex.test(value)) return true
  return false
}

// Validation rules — wrapped in computed() so the localized validator
// messages (helpers.withMessage) follow locale changes at runtime instead of
// being frozen to whatever language was active when the component mounted.
const rules = computed(() => ({
  adminUsername: {
    required,
    username_validator,
    maxLength: maxLength(32)
  },
  hostname: {
    required,
    hostname_validator,
    maxLength: maxLength(63)
  },
  localIP: {
    required: requiredUnless(useDHCP),
    ipAddress
  },
  netmask: {
    required: requiredUnless(useDHCP),
    ipAddress,
    netmask_validator
  },
  gateway: {
    required: requiredUnless(useDHCP),
    ipAddress
  },
  dns1: {
    required: requiredUnless(useDHCP),
    ipAddress
  },
  dns2: {
    ipAddress
  },
  ccuIP: {
    ccuIPValidator: helpers.withMessage(t('settings.validation.invalidIpv4OrIpv6'), ccuIPValidator)
  },
  ipv6Address: {
    required: requiredIf(isIPv6Static),
    ipv6_validator: helpers.withMessage(t('settings.validation.invalidIpv6'), ipv6_validator)
  },
  ipv6PrefixLength: {
    required: requiredIf(isIPv6Static),
    numeric,
    minValue: helpers.withMessage(t('settings.validation.minPrefix'), val => val >= 1),
    maxValue: helpers.withMessage(t('settings.validation.maxPrefix'), val => val <= 128)
  },
  ipv6Gateway: {
    ipv6_validator: helpers.withMessage(t('settings.validation.invalidIpv6'), ipv6_validator)
  },
  ipv6Dns1: {
    ipv6_validator: helpers.withMessage(t('settings.validation.invalidIpv6'), ipv6_validator)
  },
  ipv6Dns2: {
    ipv6_validator: helpers.withMessage(t('settings.validation.invalidIpv6'), ipv6_validator)
  },
  ntpServer: {
    required: requiredIf(isNtpActivated),
    ntp_server_validator,
    maxLength: maxLength(64)
  },
  timezone: {
    timezone_validator
  },
  dcfOffset: {
    required: requiredIf(isDcfActivated),
    numeric
  }
}))

const v$ = useVuelidate(rules, {
  adminUsername,
  hostname,
  localIP,
  netmask,
  gateway,
  dns1,
  dns2,
  ccuIP,
  ipv6Address,
  ipv6PrefixLength,
  ipv6Gateway,
  ipv6Dns1,
  ipv6Dns2,
  ntpServer,
  timezone,
  dcfOffset
})

const buildSettingsPayload = () => ({
  adminUsername: adminUsername.value,
  hostname: hostname.value,
  useDHCP: useDHCP.value,
  localIP: localIP.value,
  netmask: netmask.value,
  gateway: gateway.value,
  dns1: dns1.value,
  dns2: dns2.value,
  ccuIP: ccuIP.value,
  timesource: timesource.value,
  dcfOffset: dcfOffset.value,
  gpsBaudrate: gpsBaudrate.value,
  ntpServer: ntpServer.value,
  timezone: timezone.value,
  ledBrightness: ledBrightness.value,
  ledPrograms: { ...ledProgramValues.value },
  restartScheduleEnabled: restartScheduleEnabled.value,
  restartScheduleDay: restartScheduleDay.value,
  restartScheduleHour: restartScheduleHour(),
  restartScheduleMinute: restartScheduleMinute(),
  enableIPv6: enableIPv6.value,
  ipv6Mode: ipv6Mode.value,
  ipv6Address: ipv6Address.value,
  ipv6PrefixLength: ipv6PrefixLength.value,
  ipv6Gateway: ipv6Gateway.value,
  ipv6Dns1: ipv6Dns1.value,
  ipv6Dns2: ipv6Dns2.value,
  // NOTE: testDesignEnabled is deliberately omitted. It is persisted device-
  // wide the moment the user flips the toggle (useExperimentalStore posts it
  // immediately), so it must never travel in the bulk "save settings" payload
  // — otherwise a save could overwrite a newer toggle choice with a stale
  // snapshot value, and the dirty-tracker would falsely flag "unsaved
  // changes" right after a flip.
})

const buildDeviceUrl = address => {
  if (!address || typeof address !== 'string') return null
  const port = window.location.port ? `:${window.location.port}` : ''
  return `${window.location.protocol}//${address}${port}/`
}

const serializeSettings = () => JSON.stringify(buildSettingsPayload())

const serializedCurrent = computed(serializeSettings)

const hasUnsavedChanges = computed(() => loadedSnapshot.value !== '' && serializedCurrent.value !== '' && serializedCurrent.value !== loadedSnapshot.value)
const adminUsernameChanged = computed(() => adminUsername.value !== (settingsStore.adminUsername || 'admin'))

// Load settings from store
const loadSettings = () => {
  adminUsername.value = settingsStore.adminUsername || 'admin'
  hostname.value = settingsStore.hostname
  useDHCP.value = settingsStore.useDHCP
  localIP.value = settingsStore.localIP
  netmask.value = settingsStore.netmask
  gateway.value = settingsStore.gateway
  dns1.value = settingsStore.dns1
  dns2.value = settingsStore.dns2
  ccuIP.value = settingsStore.ccuIP || ''
  timesource.value = settingsStore.timesource
  dcfOffset.value = settingsStore.dcfOffset
  gpsBaudrate.value = settingsStore.gpsBaudrate
  ntpServer.value = settingsStore.ntpServer
  timezone.value = settingsStore.timezone || 'UTC0'
  ledBrightness.value = settingsStore.ledBrightness

  // Maintenance restart schedule (absent on older firmware -> defaults)
  restartScheduleEnabled.value = !!settingsStore.restartScheduleEnabled
  restartScheduleDay.value = Number(settingsStore.restartScheduleDay ?? 0)
  const hh = String(Number(settingsStore.restartScheduleHour ?? 3)).padStart(2, '0')
  const mm = String(Number(settingsStore.restartScheduleMinute ?? 30)).padStart(2, '0')
  restartScheduleTime.value = `${hh}:${mm}`

  // Load LED programs if available
  if (settingsStore.ledPrograms !== undefined) {
    ledProgramValues.value = { ...settingsStore.ledPrograms }
  }

  // Load IPv6 settings if available
  if (settingsStore.enableIPv6 !== undefined) {
    enableIPv6.value = settingsStore.enableIPv6
    ipv6Mode.value = settingsStore.ipv6Mode || 'auto'
    ipv6Address.value = settingsStore.ipv6Address || ''
    ipv6PrefixLength.value = settingsStore.ipv6PrefixLength || 64
    ipv6Gateway.value = settingsStore.ipv6Gateway || ''
    ipv6Dns1.value = settingsStore.ipv6Dns1 || ''
    ipv6Dns2.value = settingsStore.ipv6Dns2 || ''
  }

  // NOTE: testDesignEnabled is intentionally NOT synced here. It is owned by
  // useExperimentalStore (single source of truth) and persisted device-wide on
  // every flip via that store. Re-syncing it on every settingsStore watcher
  // fire was the "toggle springs back" bug. The initial device value reaches
  // the experimental store via syncFromServer() inside settingsStore.load().
  // flashPause is also intentionally not synced into a local ref — it is read
  // straight from the store by the restart-confirmation modals, which is the
  // only place it surfaces.

  sysInfoStore.update().catch(() => {})

  loadedSnapshot.value = serializeSettings()
  showError.value = null
  v$.value.$reset()
}

let restartTimer = null
let mounted = true

const loadFailed = ref(false)
const reloading = ref(false)

// Loads the form baseline; on failure the page shows a banner + retry button
// instead of silently sitting on hardcoded defaults.
const performInitialLoad = async () => {
  loadFailed.value = false
  reloading.value = true
  try {
    await settingsStore.load()
    loadSettings()
  } catch {
    loadFailed.value = true
  } finally {
    reloading.value = false
  }
}

onMounted(() => {
  performInitialLoad()
  // Register unconditionally: a failed initial load must not silently skip
  // the unsaved-changes guard for the rest of the visit.
  window.addEventListener('beforeunload', handleBeforeUnload)
})

onBeforeUnmount(() => {
  mounted = false
  if (restartTimer) {
    clearTimeout(restartTimer)
    restartTimer = null
  }
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

onBeforeRouteLeave(() => {
  if (!hasUnsavedChanges.value) return true
  return window.confirm(t('settings.unsavedLeave'))
})

const handleBeforeUnload = (event) => {
  if (!hasUnsavedChanges.value) return
  event.preventDefault()
  event.returnValue = ''
}

const handleFileSelect = (event) => {
  restoreFile.value = event.target.files[0]
}

const runPing = async () => {
  if (!pingTarget.value || pingLoading.value) return
  
  pingLoading.value = true
  pingResult.value = null
  
  try {
    const response = await axios.post('/api/ping', { target: pingTarget.value })
    const data = response.data || {}
    pingResult.value = data.success
      ? { success: true, latency: data.latency_ms }
      : { success: false, error: data.error || 'internal' }
  } catch (error) {
    console.error('Ping failed:', error.response?.status || error.message)
    pingResult.value = {
      success: false,
      error: error.response?.status === 401
        ? 'unauthorized'
        : (error.response?.data?.error || 'internal')
    }
  } finally {
    pingLoading.value = false
  }
}

const saveSettingsClick = async () => {
  v$.value.$touch()
  if (v$.value.$error) {
    const validationTabs = [
      ['general', ['adminUsername', 'ccuIP']],
      ['network', ['hostname', 'localIP', 'netmask', 'gateway', 'dns1', 'dns2', 'ipv6Address', 'ipv6PrefixLength', 'ipv6Gateway', 'ipv6Dns1', 'ipv6Dns2']],
      ['time', ['ntpServer', 'dcfOffset', 'timezone']]
    ]
    const invalidGroup = validationTabs.find(([, fields]) => fields.some(field => v$.value[field]?.$error))
    if (invalidGroup) activeTab.value = invalidGroup[0]
    showError.value = t('settings.validation.fixErrors')
    await nextTick()
    document.querySelector('.tab-panel .is-invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }

  showError.value = null
  if (saving.value) return

  // One request at a time: until the snapshot is updated the form still
  // counts as changed, so a second click used to post the same settings twice.
  saving.value = true

  try {
    const settings = buildSettingsPayload()
    pendingRestartUrl.value = !settings.useDHCP
      ? buildDeviceUrl(settings.localIP)
      : null

    await settingsStore.save(settings)
    loadedSnapshot.value = serializeSettings()

    uiStore.pushToast({
      type: 'success',
      title: t('common.success'),
      message: t('settings.saveSuccess'),
      duration: 2200
    })
    restartTimer = setTimeout(() => {
      restartAfterSettingsSave.value = true
      showRestartModal.value = true
    }, 700)
  } catch (error) {
    const errorMsg = localizedApiError(error)
    showError.value = errorMsg
    uiStore.pushToast({
      type: 'error',
      title: t('common.error'),
      message: String(errorMsg)
    })
  } finally {
    saving.value = false
  }
}

const resetToLoadedState = () => {
  if (!hasUnsavedChanges.value || saving.value) return
  loadSettings()
}

const openManualRestart = () => {
  restartAfterSettingsSave.value = false
  showRestartModal.value = true
}

const performRestart = async () => {
  if (isRestarting.value) return
  isRestarting.value = true
  try {
    await axios.post('/api/restart')
    showRestartModal.value = false
    uiStore.pushToast({ type: 'info', title: t('common.success'), message: t('firmware.restartingText'), duration: 1200 })
    restartUiStore.start({
      includeFlashPause: true,
      reloadUrl: pendingRestartUrl.value
    })
  } catch (e) {
    console.error('Restart request failed:', e.response?.status || e.message)
    uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('settings.restartError') })
    isRestarting.value = false
  }
}

const downloadBackup = async () => {
  try {
    const response = await axios.get('/api/backup')
    const backup = {
      ...response.data,
      _security: {
        ...response.data?._security,
        containsPlaintextSecrets: true,
        warning: t('settings.backupFileWarning')
      },
      _portability: {
        ...response.data?._portability,
        editable: true,
        warning: t('settings.backupFileTemplateWarning')
      },
      browserPreferences: {
        locale: safeLocal.get('locale') || 'en',
        showExperimental: experimentalStore.showExperimental
      }
    }
    const url = window.URL.createObjectURL(new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: 'application/json' }
    ))
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'hb-rf-eth-ng-backup.json')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Backup download failed:', error.response?.status || error.message)
    uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('settings.backupError') })
  }
}

const restoreSettings = async () => {
  if (!restoreFile.value || isRestoring.value) return

  if (!confirm(t('settings.restoreConfirm'))) return

  isRestoring.value = true
  try {
    const reader = new FileReader()
    reader.onload = async (e) => {
      if (!mounted) return
      try {
        const json = JSON.parse(e.target.result)
        // Sanity-check that this looks like a settings backup before POSTing
        // arbitrary keys to the device. A real backup always carries top-level
        // device-config keys (hostname/useDHCP). A wrong/truncated/malicious
        // file is rejected client-side without hitting the network.
        if (!json || typeof json !== 'object' || Array.isArray(json) ||
            !('hostname' in json) || !('useDHCP' in json)) {
          uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('settings.restoreError') })
          isRestoring.value = false
          return
        }
        await axios.post('/api/restore', json)
        const browserPreferences = json.browserPreferences
        if (browserPreferences && typeof browserPreferences === 'object') {
          if (['de', 'en', 'fr', 'it'].includes(browserPreferences.locale)) {
            safeLocal.set('locale', browserPreferences.locale)
          }
          if (typeof browserPreferences.showExperimental === 'boolean') {
            experimentalStore.setShowExperimental(browserPreferences.showExperimental)
          }
        }
        uiStore.pushToast({ type: 'success', title: t('common.success'), message: t('settings.restoreSuccess'), duration: 1500 })
        restartUiStore.start({
          includeFlashPause: true,
          reloadUrl: json.useDHCP ? null : buildDeviceUrl(json.localIP)
        })
      } catch (err) {
        uiStore.pushToast({ type: 'error', title: t('common.error'), message: localizedApiError(err, 'settings.restoreError') })
        isRestoring.value = false
      }
    }
    reader.onerror = () => {
      uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('settings.restoreError') })
      isRestoring.value = false
    }
    reader.readAsText(restoreFile.value)
  } catch {
    uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('settings.restoreError') })
    isRestoring.value = false
  }
}
</script>

<style scoped>
.settings-page {
  padding-bottom: 80px; /* Space for floating footer */
  min-width: 0;
}

/* iOS Segmented Control */
.tabs-container {
  display: flex;
  justify-content: center;
  margin-bottom: var(--spacing-xl);
  overflow: visible;
}

.segmented-control {
  display: grid;
  grid-template-columns: repeat(var(--settings-tab-count), minmax(0, 1fr));
  background-color: var(--color-border-light);
  padding: var(--space-1);
  border-radius: var(--radius-lg);
  position: relative;
  width: 100%;
  gap: var(--space-1);
  min-width: 0;
}

.segment-btn {
  min-width: 0;
  border: none;
  background: transparent;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-semibold);
  font-size: var(--fs-sm);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
  z-index: 1;
  text-align: center;
  gap: var(--space-2);
  display: inline-flex;
  justify-content: center;
  align-items: center;
  white-space: nowrap;
}

.segment-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.segment-btn.active {
  background-color: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-sm);
}

/* Settings Cards (Apple Style Grouped) */
.settings-card {
  background: var(--color-surface);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-md);
  margin-bottom: var(--spacing-lg);
  overflow: hidden;
  min-width: 0;
}

.card-header {
  padding: var(--spacing-lg) var(--spacing-lg) 0;
  background: transparent;
  border: none;
}

.card-header h3 {
  font-size: var(--fs-lg);
  margin: 0;
  color: var(--color-text);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.card-body {
  padding: var(--spacing-lg);
}

.ping-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(140px, 0.22fr);
  gap: var(--spacing-sm);
  align-items: stretch;
}

.ping-controls .form-control,
.ping-action {
  min-width: 0;
  height: 100%;
}

/* Security Items */
.security-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacing-sm) 0;
  gap: var(--spacing-md);
  min-width: 0;
}

.security-info {
  min-width: 0;
}

.security-info h4 {
  margin: 0;
  font-size: var(--fs-md);
  overflow-wrap: anywhere;
}

.security-info p {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.security-control-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(360px, 100%);
}

.security-control {
  min-width: 0;
}

.security-save-btn {
  flex: 0 0 auto;
}

hr {
  margin: var(--spacing-md) 0;
  border-color: var(--color-border);
}

/* Controls */
.switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-md);
  min-width: 0;
}

.switch-label {
  font-size: var(--fs-md);
  font-weight: var(--font-weight-medium);
}

.switch-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: var(--spacing-md);
  min-width: 0;
}

.switch-copy h4 {
  margin: 0;
  font-size: var(--fs-md);
}

.switch-copy p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
}

.experimental-warning {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-md);
  margin-bottom: var(--spacing-lg);
  padding: var(--spacing-md);
  border: 1px solid var(--color-warning);
  border-radius: var(--radius-md);
  background: var(--color-warning-soft);
  color: var(--color-text);
}

.experimental-warning .app-icon {
  color: var(--color-warning-text);
  flex: 0 0 auto;
  margin-top: 2px;
}

.experimental-warning p {
  margin: 4px 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
}

.experimental-switch-row {
  gap: var(--spacing-md);
  padding: var(--spacing-md);
  border-radius: var(--radius-md);
  background: var(--color-bg);
}

/* Brightness Slider */
.brightness-control {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  background: var(--color-bg);
  padding: var(--spacing-sm) var(--spacing-md);
  border-radius: var(--radius-lg);
}

.brightness-icon {
  font-size: var(--fs-xl);
  color: var(--color-warning-text);
  flex-shrink: 0;
}

.brightness-icon.dim {
  opacity: 0.4;
}

.ios-slider {
  flex: 1;
  height: 6px;
  -webkit-appearance: none;
  background: var(--color-border-strong);
  border-radius: 3px;
}

.ios-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 2px 6px rgba(0,0,0,0.2);
  cursor: pointer;
}

/* Mode Selector */
.mode-selector {
  display: flex;
  background: var(--color-bg);
  padding: var(--space-1);
  border-radius: var(--radius-lg);
  margin-top: var(--spacing-xs);
  min-width: 0;
}

.mode-btn {
  flex: 1;
  border: none;
  background: transparent;
  padding: var(--space-2);
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-medium);
  transition: all 0.2s;
  min-width: 0;
  overflow-wrap: anywhere;
}

.mode-btn.active {
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  color: var(--color-primary);
}

/* Source Cards */
.source-selector {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--spacing-md);
}

.source-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--spacing-lg);
  background: var(--color-bg);
  border: 2px solid transparent;
  border-radius: var(--radius-lg);
  cursor: pointer;
  position: relative;
  transition: all 0.2s;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: center;
}

.source-card.active {
  background: var(--color-surface);
  border-color: var(--color-primary);
  box-shadow: var(--shadow-md);
}

.source-icon {
  font-size: var(--fs-3xl);
  color: var(--color-primary);
  margin-bottom: var(--spacing-xs);
  display: inline-flex;
}

.check-icon {
  position: absolute;
  top: 8px;
  right: 8px;
  color: var(--color-primary);
  font-size: var(--fs-lg);
  display: inline-flex;
}

/* Action Tiles */
.backup-grid {
  display: grid;
  gap: var(--spacing-md);
}

.backup-guidance {
  display: grid;
  gap: var(--spacing-sm);
  margin-bottom: var(--spacing-md);
}

.backup-security-warning {
  border: 1px solid var(--color-warning);
  border-radius: var(--radius-lg);
  background: var(--color-warning-soft);
  color: var(--color-text);
  padding: var(--spacing-md);
}

.backup-security-warning strong {
  display: block;
  margin-bottom: var(--spacing-xs);
}

.backup-security-warning p,
.backup-template-info {
  margin: 0;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.backup-template-info {
  padding-inline: var(--spacing-xs);
}

.action-tile {
  display: flex;
  align-items: center;
  padding: var(--spacing-md);
  background: var(--color-bg);
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  color: var(--color-text);
  cursor: pointer;
  text-align: left;
  text-decoration: none;
  transition: background 0.2s;
  min-width: 0;
  width: 100%;
}

.action-tile:hover {
  background: var(--color-border-light);
}

.action-tile.warning {
  border-color: var(--color-warning);
  background: var(--color-warning-soft);
}

.action-tile.danger {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
}

.action-tile.danger .tile-icon,
.action-tile.danger h4 {
  color: var(--color-danger-text);
}

.tile-icon {
  font-size: var(--fs-2xl);
  color: var(--color-primary);
  margin-right: var(--spacing-md);
  display: inline-flex;
}

.tile-content {
  flex: 1;
  min-width: 0;
}

.tile-content h4 {
  font-size: var(--fs-md);
  margin: 0;
  overflow-wrap: anywhere;
}

.tile-content p {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.tile-arrow {
  color: var(--color-text-secondary);
  font-size: var(--fs-lg);
  display: inline-flex;
}

.file-input {
  display: none;
}

/* LED Programs grid - base definition (was only in mobile MQ, missing on desktop) */
.led-programs-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr));
  gap: var(--spacing-md);
  margin-top: var(--spacing-md);
}

.led-program-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.led-program-item .form-label.small {
  font-size: var(--fs-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-secondary);
}

/* Floating Footer */
.load-banner {
  margin-bottom: var(--card-padding);
}
.load-banner-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.floating-footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: var(--spacing-md);
  background: linear-gradient(to top, var(--color-surface) 80%, transparent);
  display: flex;
  justify-content: center;
  z-index: 100;
  pointer-events: none;
}

.footer-container {
  width: 100%;
  max-width: 600px;
  pointer-events: auto;
  display: flex;
  gap: var(--spacing-md);
  align-items: center;
  min-width: 0;
}

.save-btn {
  flex: 1;
  box-shadow: var(--shadow-lg);
}

.discard-btn {
  min-width: 132px;
  box-shadow: var(--shadow-lg);
}

.footer-alert {
  flex: 1;
  margin: 0;
  box-shadow: var(--shadow-lg);
  min-width: 0;
}

.warning-chip {
  color: var(--color-warning-text);
}

/* Korrekturauftrag §9: the "saved / unsaved" indicator in the hero is a
   NON-interactive status badge (not a tab). It mirrors the form dirty-state
   without looking clickable. */
.save-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  font-size: var(--fs-xs);
  font-weight: var(--font-weight-bold);
  border: 1px solid var(--color-border);
  background: var(--color-bg-alt);
  color: var(--color-text-secondary);
}

.save-state .app-icon {
  width: 14px;
  height: 14px;
}

.save-state.is-saved {
  color: var(--color-success-text);
  border-color: var(--color-success);
  background: var(--color-success-soft);
}

.save-state.is-unsaved {
  color: var(--color-warning-text);
  border-color: var(--color-warning);
  background: var(--color-warning-soft);
}

/* Transitions */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
}

/* ===== Mobile Responsive ===== */
@media (max-width: 768px) {
  .settings-page {
    padding-bottom: 100px;
  }

  .tabs-container {
    margin-bottom: var(--spacing-lg);
    justify-content: flex-start;
    margin-left: 0;
    margin-right: 0;
    padding: 0;
  }

  .segmented-control {
    width: 100%;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .segment-btn {
    padding: 10px 16px;
    font-size: var(--fs-xs);
  }

  .settings-card {
    border-radius: var(--radius-lg);
    margin-bottom: var(--spacing-md);
  }

  .card-header {
    padding: var(--spacing-md) var(--spacing-md) 0;
  }

  .card-body {
    padding: var(--spacing-md);
  }

  .security-item {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--spacing-sm);
  }

  .security-item .btn {
    width: 100%;
  }

  .security-control-row {
    width: 100%;
    flex-direction: column;
  }

  .security-control {
    width: 100%;
  }

  .switch-row {
    align-items: flex-start;
    flex-direction: column;
    gap: var(--spacing-sm);
  }

  .switch-copy {
    padding-right: 0;
  }

  .mode-selector {
    flex-direction: column;
  }

  .mode-btn {
    text-align: center;
  }

  .source-selector {
    grid-template-columns: 1fr;
    gap: var(--spacing-sm);
  }

  .source-card {
    flex-direction: row;
    padding: var(--spacing-md);
    gap: var(--spacing-md);
  }

  .source-icon {
    font-size: var(--fs-2xl);
    margin-bottom: 0;
  }

  .brightness-control {
    flex-wrap: wrap;
    gap: var(--spacing-sm);
  }

  .brightness-value {
    min-width: 40px;
    text-align: right;
  }

  .action-tile {
    align-items: flex-start;
  }

  .tile-arrow {
    display: none;
  }

  .floating-footer {
    padding: var(--spacing-sm) var(--spacing-md);
    transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.3s;
  }

  /* Stacked as two large rows the bar covers a fifth of the screen: it only
     steps in once there is something to save or an error to show. */
  .floating-footer.idle {
    transform: translateY(100%);
    visibility: hidden;
  }

  .footer-container {
    flex-direction: column;
  }

  .footer-alert,
  .save-btn,
  .discard-btn {
    width: 100%;
  }
}

@media (max-width: 576px) {
  .segmented-control {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .segment-btn {
    padding: 8px 14px;
    font-size: var(--fs-xs);
  }

  .ping-controls {
    grid-template-columns: minmax(0, 1fr);
  }

  .ping-action {
    width: 100%;
  }
}

</style>
