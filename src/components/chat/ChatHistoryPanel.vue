<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Menu from 'primevue/menu'
import { useToast } from 'primevue/usetoast'
import { useChatHistoryStore } from '@/stores/chatHistoryStore'
import { useAiChatStore } from '@/stores/aiChatStore'
import { t, formatDateTime } from '@/i18n'

const historyStore = useChatHistoryStore()
const chatStore = useAiChatStore()
const toast = useToast()

const filter = ref('')
const menu = ref(null)
const menuChat = ref(null)
const renamingId = ref(null)
const renameText = ref('')
const renameInput = ref(null)
const deleteChat = ref(null)
const deleting = ref(false)

onMounted(() => historyStore.load())

const DAY = 24 * 60 * 60 * 1000

const groups = computed(() => {
   const query = filter.value.trim().toLocaleLowerCase()
   const chats = query
      ? historyStore.chats.filter((c) => (c.title || '').toLocaleLowerCase().includes(query))
      : historyStore.chats

   const startOfToday = new Date().setHours(0, 0, 0, 0)
   const buckets = [
      { key: 'pinned', label: t('history.pinned'), chats: [] },
      { key: 'today', label: t('history.today'), since: startOfToday, chats: [] },
      { key: 'yesterday', label: t('history.yesterday'), since: startOfToday - DAY, chats: [] },
      { key: 'week', label: t('history.previous7Days'), since: startOfToday - 7 * DAY, chats: [] },
      { key: 'older', label: t('history.older'), since: -Infinity, chats: [] },
   ]
   // server returns chats most recently updated first
   for (const chat of chats) {
      if (chat.pinned) {
         buckets[0].chats.push(chat)
         continue
      }
      const updated = Date.parse(chat.lastUpdated) || 0
      buckets.slice(1).find((b) => updated >= b.since).chats.push(chat)
   }
   return buckets.filter((b) => b.chats.length > 0)
})

function isNarrow() {
   return window.matchMedia('(max-width: 768px)').matches
}

function showError(summary, err) {
   toast.add({ severity: 'error', summary, detail: err.message, life: 5000 })
}

function newChat() {
   chatStore.newSession()
   if (isNarrow()) historyStore.togglePanel()
}

async function openChat(chat) {
   if (renamingId.value === chat.id) return
   if (isNarrow()) historyStore.togglePanel()
   if (chat.id === chatStore.chatId) return
   try {
      await chatStore.openChat(chat.id)
   } catch (err) {
      showError(t('history.openError'), err)
      if (err.status === 404) historyStore.load()
   }
}

const menuItems = computed(() => {
   const chat = menuChat.value
   if (!chat) return []
   return [
      { label: t('history.rename'), icon: 'pi pi-pencil', command: () => startRename(chat) },
      chat.pinned
         ? { label: t('history.unpin'), icon: 'pi pi-times-circle', command: () => setPinned(chat, false) }
         : { label: t('history.pin'), icon: 'pi pi-thumbtack', command: () => setPinned(chat, true) },
      { separator: true },
      { label: t('history.delete'), icon: 'pi pi-trash', command: () => { deleteChat.value = chat } },
   ]
})

function showMenu(event, chat) {
   menuChat.value = chat
   menu.value.toggle(event)
}

async function startRename(chat) {
   renamingId.value = chat.id
   renameText.value = chat.title || ''
   await nextTick()
   const input = renameInput.value?.[0]?.$el ?? renameInput.value?.$el
   input?.focus()
   input?.select()
}

async function commitRename(chat) {
   if (renamingId.value !== chat.id) return
   renamingId.value = null
   const title = renameText.value.trim()
   if (!title || title === chat.title) return
   try {
      await historyStore.rename(chat.id, title)
   } catch (err) {
      showError(t('history.renameError'), err)
   }
}

function cancelRename() {
   renamingId.value = null
}

async function setPinned(chat, pinned) {
   try {
      await historyStore.setPinned(chat.id, pinned)
   } catch (err) {
      showError(t('history.updateError'), err)
   }
}

async function confirmDelete() {
   const chat = deleteChat.value
   if (!chat) return
   deleting.value = true
   try {
      await historyStore.remove(chat.id)
      if (chat.id === chatStore.chatId) chatStore.newSession()
      deleteChat.value = null
   } catch (err) {
      showError(t('history.deleteError'), err)
   } finally {
      deleting.value = false
   }
}

function chatTooltip(chat) {
   const updated = Date.parse(chat.lastUpdated)
   return updated ? formatDateTime(new Date(updated)) : ''
}
</script>

<template>
   <aside class="chat-history" :aria-label="t('history.title')">
      <div class="chat-history-titlebar">
         <span class="chat-history-heading">{{ t('history.title') }}</span>
         <Button
            icon="pi pi-angle-double-left"
            class="chat-history-collapse"
            severity="secondary"
            text
            size="small"
            :aria-label="t('history.hide')"
            v-tooltip.bottom="t('history.hide')"
            @click="historyStore.togglePanel()"
         />
      </div>
      <div class="chat-history-new">
         <button
            class="chat-history-new-btn"
            :class="{ active: !chatStore.chatId }"
            @click="newChat"
         >
            <i class="pi pi-plus" />
            <span>{{ t('header.newChat') }}</span>
         </button>
      </div>
      <div class="chat-history-search">
         <div class="chat-history-search-field">
            <i class="pi pi-search" />
            <InputText
               v-model="filter"
               size="small"
               :placeholder="t('history.search')"
               :aria-label="t('history.search')"
            />
         </div>
      </div>

      <div class="chat-history-list">
         <div v-if="historyStore.loading && !historyStore.loaded" class="chat-history-status">
            <i class="pi pi-spinner pi-spin" />
            <span>{{ t('common.loading') }}</span>
         </div>
         <div v-else-if="historyStore.error && !historyStore.loaded" class="chat-history-status">
            <span>{{ t('history.loadError') }}</span>
            <Button :label="t('history.retry')" size="small" text @click="historyStore.load()" />
         </div>
         <div v-else-if="historyStore.chats.length === 0" class="chat-history-status">
            {{ t('history.empty') }}
         </div>
         <div v-else-if="groups.length === 0" class="chat-history-status">
            {{ t('history.noMatches') }}
         </div>

         <section v-for="group in groups" :key="group.key" class="chat-history-group">
            <h3 class="chat-history-group-label">{{ group.label }}</h3>
            <div
               v-for="chat in group.chats"
               :key="chat.id"
               class="chat-history-item"
               :class="{ active: chat.id === chatStore.chatId }"
               :title="chatTooltip(chat)"
               @click="openChat(chat)"
            >
               <InputText
                  v-if="renamingId === chat.id"
                  ref="renameInput"
                  v-model="renameText"
                  size="small"
                  class="chat-history-rename"
                  dir="auto"
                  maxlength="255"
                  :aria-label="t('history.rename')"
                  @click.stop
                  @keydown.enter.prevent="commitRename(chat)"
                  @keydown.esc.prevent="cancelRename"
                  @blur="commitRename(chat)"
               />
               <template v-else>
                  <span class="chat-history-title" dir="auto">{{ chat.title || t('history.untitled') }}</span>
                  <button
                     class="chat-history-menu-btn"
                     :aria-label="t('history.actions')"
                     aria-haspopup="true"
                     @click.stop="showMenu($event, chat)"
                  >
                     <i class="pi pi-ellipsis-h" />
                  </button>
               </template>
            </div>
         </section>
      </div>

      <Menu ref="menu" :model="menuItems" popup />

      <Dialog
         :visible="deleteChat !== null"
         :header="t('history.deleteTitle')"
         :modal="true"
         :style="{ width: '24rem' }"
         @update:visible="(v) => { if (!v) deleteChat = null }"
      >
         <p class="chat-history-delete-text">
            {{ t('history.deleteConfirm') }}
            <bdi class="chat-history-delete-title">{{ deleteChat?.title || t('history.untitled') }}</bdi>
         </p>
         <template #footer>
            <Button :label="t('common.cancel')" severity="secondary" text @click="deleteChat = null" />
            <Button :label="t('history.delete')" severity="danger" :loading="deleting" @click="confirmDelete" />
         </template>
      </Dialog>
   </aside>
</template>

<style>
.chat-history {
   display: flex;
   flex-direction: column;
   width: 260px;
   flex-shrink: 0;
   height: 100%;
   background: var(--p-surface-card);
   border-inline-end: 1px solid var(--p-surface-border);
}

.chat-history-titlebar {
   display: flex;
   align-items: center;
   gap: 0.125rem;
   height: 2.75rem;
   padding-inline: 0.875rem 0.375rem;
   border-bottom: 1px solid var(--p-surface-border);
   flex-shrink: 0;
}

.chat-history-heading {
   flex: 1;
   min-width: 0;
   font-weight: 600;
   font-size: 0.9rem;
   overflow: hidden;
   text-overflow: ellipsis;
   white-space: nowrap;
}

.chat-history-titlebar .p-button {
   color: var(--p-text-muted-color);
}

.chat-history-titlebar .p-button:hover {
   color: var(--p-text-color);
}

/* angle icons point toward the edge the panel is attached to */
[dir='rtl'] .chat-history-collapse .p-button-icon,
[dir='rtl'] .history-expand .p-button-icon {
   transform: scaleX(-1);
}

.chat-history-new {
   padding: 0.5rem 0.375rem 0;
   flex-shrink: 0;
}

.chat-history-new-btn {
   display: flex;
   align-items: center;
   gap: 0.5rem;
   width: 100%;
   min-height: 2.125rem;
   padding-inline: 0.5rem;
   border: none;
   border-radius: 6px;
   background: none;
   font: inherit;
   font-size: 0.85rem;
   font-weight: 500;
   text-align: start;
   color: var(--p-text-color);
   cursor: pointer;
}

.chat-history-new-btn .pi {
   font-size: 0.8rem;
   color: var(--p-primary-color);
}

.chat-history-new-btn:hover {
   background: var(--p-surface-hover);
}

/* current chat is new (not saved yet) */
.chat-history-new-btn.active {
   background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
}

.chat-history-search {
   padding: 0.75rem 0.625rem 0.375rem;
   flex-shrink: 0;
}

.chat-history-search-field {
   position: relative;
}

.chat-history-search .pi-search {
   position: absolute;
   inset-inline-start: 0.625rem;
   top: 50%;
   transform: translateY(-50%);
   font-size: 0.75rem;
   color: var(--p-text-muted-color);
   pointer-events: none;
}

.chat-history-search .p-inputtext {
   width: 100%;
   padding-inline-start: 1.875rem;
}

.chat-history-list {
   flex: 1;
   overflow-y: auto;
   padding: 0 0.375rem 0.75rem;
}

.chat-history-status {
   display: flex;
   flex-direction: column;
   align-items: center;
   gap: 0.5rem;
   padding: 1.5rem 0.75rem;
   font-size: 0.85rem;
   text-align: center;
   color: var(--p-text-muted-color);
}

.chat-history-group-label {
   margin: 0.875rem 0.5rem 0.25rem;
   font-size: 0.7rem;
   font-weight: 600;
   text-transform: uppercase;
   letter-spacing: 0.04em;
   color: var(--p-text-muted-color);
}

.chat-history-item {
   display: flex;
   align-items: center;
   gap: 0.25rem;
   min-height: 2.125rem;
   padding-block: 0.125rem;
   padding-inline: 0.5rem 0.125rem;
   border-radius: 6px;
   font-size: 0.85rem;
   cursor: pointer;
   color: var(--p-text-color);
}

.chat-history-item:hover {
   background: var(--p-surface-hover);
}

.chat-history-item.active {
   background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
   font-weight: 500;
}

.chat-history-title {
   flex: 1;
   min-width: 0;
   overflow: hidden;
   text-overflow: ellipsis;
   white-space: nowrap;
   text-align: start;
}

.chat-history-menu-btn {
   flex-shrink: 0;
   display: flex;
   align-items: center;
   justify-content: center;
   width: 1.75rem;
   height: 1.75rem;
   padding: 0;
   border: none;
   border-radius: 4px;
   background: none;
   color: var(--p-text-muted-color);
   cursor: pointer;
   opacity: 0;
}

.chat-history-item:hover .chat-history-menu-btn,
.chat-history-item.active .chat-history-menu-btn,
.chat-history-menu-btn:focus-visible {
   opacity: 1;
}

.chat-history-menu-btn:hover {
   background: var(--p-surface-border);
   color: var(--p-text-color);
}

.chat-history-rename {
   flex: 1;
   min-width: 0;
   margin-inline-end: 0.375rem;
}

.chat-history-delete-text {
   margin: 0;
}

.chat-history-delete-title {
   font-weight: 600;
}

@media (hover: none) {
   .chat-history-menu-btn {
      opacity: 1;
   }
}
</style>
