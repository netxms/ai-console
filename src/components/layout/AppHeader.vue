<script setup>
import { computed } from 'vue'
import Button from 'primevue/button'
import { useAuthStore } from '@/stores/authStore'
import { useAiChatStore } from '@/stores/aiChatStore'
import { useChatHistoryStore } from '@/stores/chatHistoryStore'
import { useThemeStore } from '@/stores/themeStore'
import { useRouter } from 'vue-router'
import { brand } from '@/brands'
import { t } from '@/i18n'
import LanguageSwitch from './LanguageSwitch.vue'

const authStore = useAuthStore()
const themeStore = useThemeStore()
const chatStore = useAiChatStore()
const historyStore = useChatHistoryStore()
const router = useRouter()

const headerIcon = computed(() => themeStore.dark ? brand.iconDark : brand.icon)

function handleLogout() {
  chatStore.newSession()
  historyStore.reset()
  authStore.logout()
  router.push('/login')
}
</script>

<template>
  <header class="app-header">
    <div class="header-left">
      <span class="header-title">
        <img :src="headerIcon" :alt="brand.name" class="header-logo" />
        {{ brand.title }}
      </span>
    </div>
    <div class="header-right">
      <LanguageSwitch />
      <Button
        :icon="themeStore.dark ? 'pi pi-sun' : 'pi pi-moon'"
        severity="secondary"
        text
        size="small"
        v-tooltip.bottom="themeStore.dark ? t('header.lightMode') : t('header.darkMode')"
        @click="themeStore.toggle()"
      />
      <span class="user-name">{{ authStore.user?.username }}</span>
      <Button
        icon="pi pi-sign-out"
        severity="secondary"
        text
        size="small"
        v-tooltip.bottom="t('header.logout')"
        @click="handleLogout"
      />
    </div>
  </header>
</template>

<style>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--header-height);
  padding: 0 1rem;
  background: var(--surface-2);
  border-bottom: 1px solid var(--border);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-logo {
  height: 24px;
  width: auto;
}

.header-title {
  font-weight: 600;
  font-size: 1rem;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.header-right .p-button {
  color: var(--text-secondary);
}

.header-right .p-button:hover {
  color: var(--text-primary);
  background: rgba(0, 0, 0, 0.06);
}

.user-name {
  font-size: 0.85rem;
  color: var(--text-muted);
}
</style>
