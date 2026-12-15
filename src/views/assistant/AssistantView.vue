<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import Button from 'primevue/button'
import ChatPanel from '@/components/chat/ChatPanel.vue'
import ChatHistoryPanel from '@/components/chat/ChatHistoryPanel.vue'
import VisualizationPanel from '@/components/visualization/VisualizationPanel.vue'
import { useVisualizationStore } from '@/stores/visualizationStore'
import { useAiChatStore } from '@/stores/aiChatStore'
import { useChatHistoryStore } from '@/stores/chatHistoryStore'
import { t } from '@/i18n'

const route = useRoute()
const vizStore = useVisualizationStore()
const chatStore = useAiChatStore()
const historyStore = useChatHistoryStore()
const hasVisualizations = computed(() => vizStore.tabs.length > 0)

onMounted(() => {
   const objectId = route.query.objectId ? parseInt(route.query.objectId, 10) : null
   const objectName = route.query.objectName || null
   if (objectId) {
      chatStore.setContext(objectId, objectName)
   }
   chatStore.restoreChat()
})
</script>

<template>
  <div
    class="assistant-view"
    :class="{ 'has-viz': hasVisualizations, 'history-collapsed': !historyStore.panelVisible }"
  >
    <template v-if="historyStore.panelVisible">
      <ChatHistoryPanel class="history-pane" />
      <div class="history-backdrop" @click="historyStore.togglePanel()" />
    </template>
    <div v-else class="history-collapsed-controls">
      <Button
        icon="pi pi-angle-double-right"
        class="history-expand"
        severity="secondary"
        text
        size="small"
        :aria-label="t('history.show')"
        v-tooltip.bottom="t('history.show')"
        @click="historyStore.togglePanel()"
      />
      <Button
        icon="pi pi-plus"
        severity="secondary"
        text
        size="small"
        :aria-label="t('header.newChat')"
        v-tooltip.bottom="t('header.newChat')"
        @click="chatStore.newSession()"
      />
    </div>
    <div class="chat-area">
      <ChatPanel class="chat-pane" />
      <VisualizationPanel v-if="hasVisualizations" class="viz-pane" />
    </div>
  </div>
</template>

<style>
.assistant-view {
  position: relative;
  display: flex;
  height: 100%;
  overflow: hidden;
}

.chat-area {
  flex: 1;
  min-width: 0;
  display: flex;
  height: 100%;
}

.history-backdrop {
  display: none;
}

/* history panel is collapsed: its controls float over the top corner of the chat */
.history-collapsed-controls {
  position: absolute;
  top: 0.5rem;
  inset-inline-start: 0.5rem;
  z-index: 2;
  display: flex;
  gap: 0.125rem;
  padding: 0.125rem;
  background: var(--p-surface-card);
  border: 1px solid var(--p-surface-border);
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.history-collapsed-controls .p-button {
  color: var(--p-text-muted-color);
}

.history-collapsed-controls .p-button:hover {
  color: var(--p-text-color);
}

/* keep first message and context bar clear of the floating controls */
.assistant-view.history-collapsed .message-list {
  padding-top: 3.25rem;
}

.assistant-view.history-collapsed .context-bar {
  padding-inline-start: 6rem;
}

.chat-pane {
  flex: 1;
  min-width: 0;
  max-width: 900px;
  margin: 0 auto;
}

.assistant-view.has-viz .chat-pane {
  flex: 0 0 45%;
  max-width: none;
  margin: 0;
  border-inline-end: 1px solid var(--p-surface-border);
}

.viz-pane {
  flex: 1;
  min-width: 0;
}

@media (max-width: 768px) {
  /* history panel slides over the chat instead of taking space from it */
  .history-pane {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    z-index: 3;
    max-width: 85%;
    box-shadow: 0 0 24px rgba(0, 0, 0, 0.2);
  }

  .history-backdrop {
    display: block;
    position: absolute;
    inset: 0;
    z-index: 2;
    background: rgba(0, 0, 0, 0.3);
  }

  .assistant-view.has-viz .chat-area {
    flex-direction: column;
  }

  .assistant-view.has-viz .chat-pane {
    flex: 1 1 50%;
    min-height: 0;
    overflow: hidden;
    border-inline-end: none;
    border-bottom: 1px solid var(--p-surface-border);
  }

  .viz-pane {
    flex: 1 1 50%;
    min-height: 0;
    overflow: hidden;
  }
}
</style>
