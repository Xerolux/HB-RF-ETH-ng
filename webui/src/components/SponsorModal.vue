<template>
  <BModal
    v-model="showModal"
    centered
    hide-header
    content-class="sponsor-modal-content"
    body-class="sponsor-modal-body-wrap"
    footer-class="sponsor-modal-footer"
    :ok-title="t('common.close')"
    ok-only
  >
    <div class="sponsor-modal-body">
<div class="header-section">
        <div class="support-icon"><AppIcon name="support" /></div>
        <h2 class="title">{{ t('sponsor.title') }}</h2>
        <p class="description">
          {{ t('sponsor.description') }}
        </p>
      </div>

      <div class="options-grid">
        <a href="https://paypal.me/Xerolux" target="_blank" rel="noopener noreferrer" class="sponsor-option paypal">
          <AppIcon name="support" />
          <span class="label">PayPal</span>
        </a>

        <a href="https://www.buymeacoffee.com/xerolux" target="_blank" rel="noopener noreferrer" class="sponsor-option bmc">
          <AppIcon name="coffee" />
          <span class="label">Buy Me a Coffee</span>
        </a>

        <a href="https://ts.la/sebastian564489" target="_blank" rel="noopener noreferrer" class="sponsor-option tesla">
          <AppIcon name="link" />
          <span class="label">{{ t('sponsor.teslaReferral') }}</span>
        </a>

        <a href="https://x.com/Xerolux" target="_blank" rel="noopener noreferrer" class="sponsor-option social">
          <AppIcon name="xSocial" />
          <span class="label">X</span>
        </a>
      </div>

      <div class="footer-text">
        {{ t('sponsor.thanks') }}
      </div>
    </div>
  </BModal>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue'])

const { t } = useI18n()
const showModal = ref(props.modelValue)

watch(() => props.modelValue, (newVal) => {
  showModal.value = newVal
})

watch(showModal, (newVal) => {
  emit('update:modelValue', newVal)
})
</script>

<style scoped>
:deep(.sponsor-modal-content) {
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  overflow: hidden;
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
}

:deep(.sponsor-modal-body-wrap) {
  padding: 0;
}

:deep(.sponsor-modal-footer) {
  border-top: 1px solid var(--color-border);
  padding: 14px 20px;
  justify-content: flex-end;
}

.sponsor-modal-body {
  padding: 32px;
  text-align: center;
  position: relative;
}

.support-icon {
  width: 46px;
  height: 46px;
  margin: 0 auto var(--spacing-md);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
}

.support-icon .app-icon {
  width: 24px;
  height: 24px;
}

.title {
  font-size: var(--fs-xl);
  font-weight: var(--font-weight-heavy);
  margin-bottom: var(--spacing-sm);
  color: var(--color-text);
}

.description {
  color: var(--color-text-secondary);
  margin-bottom: var(--spacing-xl);
  font-size: var(--fs-md);
  line-height: var(--line-height-normal);
}

.options-grid {
  display: grid;
  gap: 10px;
  margin-bottom: var(--spacing-xl);
}

.sponsor-option {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  text-decoration: none;
  font-weight: var(--font-weight-bold);
  font-size: var(--fs-md);
  transition: background 0.2s, border-color 0.2s, color 0.2s;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text);
}

.sponsor-option.paypal {
  color: #0070ba;
}

.sponsor-option.bmc {
  color: #9a7400;
}

.sponsor-option.tesla {
  color: #cc0000;
}

/* The brand colours are too dark for the dark surfaces; they are lightened
   just far enough to stay readable. */
[data-bs-theme="dark"] .sponsor-option.paypal {
  color: color-mix(in srgb, #0070ba 50%, white);
}

[data-bs-theme="dark"] .sponsor-option.bmc {
  color: color-mix(in srgb, #9a7400 60%, white);
}

[data-bs-theme="dark"] .sponsor-option.tesla {
  color: color-mix(in srgb, #cc0000 40%, white);
}

.sponsor-option.social {
  color: var(--color-text-secondary);
}

.sponsor-option:hover {
  background: var(--color-bg-alt);
  border-color: var(--color-primary);
  color: var(--color-primary-strong);
}

.sponsor-option .app-icon {
  width: 20px;
  height: 20px;
}

.footer-text {
  font-size: var(--fs-xs);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

@media (max-width: 576px) {
  .sponsor-modal-body {
    padding: 24px 16px;
  }
  .support-icon {
    width: 40px;
    height: 40px;
  }
  .title {
    font-size: var(--fs-xl);
  }
  .sponsor-option {
    padding: 12px;
    font-size: var(--fs-md);
  }
}
</style>
