import { ref } from 'vue'
import { defineStore } from 'pinia'
import * as aiChatApi from '@/api/aiChatApi'

const PANEL_STORAGE_KEY = 'nxai-history-panel'

function initialPanelVisibility() {
   const stored = localStorage.getItem(PANEL_STORAGE_KEY)
   if (stored !== null) return stored === '1'
   return !window.matchMedia('(max-width: 768px)').matches
}

/**
 * Saved chats of current user. Server saves a chat after each completed request,
 * so a chat appears here only after its first answer.
 */
export const useChatHistoryStore = defineStore('chatHistory', () => {
   const chats = ref([])
   const loading = ref(false)
   const loaded = ref(false)
   const error = ref(null)
   const panelVisible = ref(initialPanelVisibility())

   let loadSeq = 0
   let titleRefreshTimer = null

   async function load() {
      const seq = ++loadSeq
      loading.value = true
      error.value = null
      try {
         const data = await aiChatApi.listChats()
         if (seq !== loadSeq) return
         chats.value = Array.isArray(data) ? data : []
         loaded.value = true
      } catch (err) {
         if (seq === loadSeq) error.value = err.message
      } finally {
         if (seq === loadSeq) loading.value = false
      }
   }

   /**
    * Reload after a request in a chat completes. Title of a new chat is generated
    * by the server in background after first response, so reload once more a bit later.
    */
   function refreshAfterResponse(firstResponse) {
      load()
      if (firstResponse) {
         clearTimeout(titleRefreshTimer)
         titleRefreshTimer = setTimeout(load, 8000)
      }
   }

   function replaceSummary(summary) {
      const idx = chats.value.findIndex((c) => c.id === summary.id)
      if (idx !== -1) chats.value[idx] = { ...chats.value[idx], ...summary }
   }

   async function rename(id, title) {
      replaceSummary(await aiChatApi.updateChat(id, { title }))
   }

   async function setPinned(id, pinned) {
      replaceSummary(await aiChatApi.updateChat(id, { pinned }))
   }

   async function remove(id) {
      await aiChatApi.deleteChat(id)
      chats.value = chats.value.filter((c) => c.id !== id)
   }

   function togglePanel() {
      panelVisible.value = !panelVisible.value
      localStorage.setItem(PANEL_STORAGE_KEY, panelVisible.value ? '1' : '0')
   }

   function reset() {
      clearTimeout(titleRefreshTimer)
      loadSeq++
      chats.value = []
      loaded.value = false
      loading.value = false
      error.value = null
   }

   return {
      chats,
      loading,
      loaded,
      error,
      panelVisible,
      load,
      refreshAfterResponse,
      rename,
      setPinned,
      remove,
      togglePanel,
      reset,
   }
})
