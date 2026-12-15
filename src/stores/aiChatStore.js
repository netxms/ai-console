import { ref, computed, watch } from 'vue'
import { defineStore } from 'pinia'
import * as aiChatApi from '@/api/aiChatApi'
import { parseResponse } from '@/utils/parseResponse'
import { useChatHistoryStore } from '@/stores/chatHistoryStore'
import { useVisualizationStore } from '@/stores/visualizationStore'
import { t } from '@/i18n'

// ID of chat open in this browser tab, to reopen it after page reload
const CURRENT_CHAT_KEY = 'nxai-current-chat'

/**
 * Convert messages of saved chat (as returned by GET /v1/ai/chat/{id}) to store format
 */
function historyToMessages(list) {
  return (list || []).map((m) => {
    const timestamp = Date.parse(m.timestamp) || 0
    return m.role === 'user'
      ? { role: 'user', content: m.text || '', timestamp }
      : { role: 'assistant', blocks: parseResponse(m.text || ''), timestamp }
  })
}

export const useAiChatStore = defineStore('aiChat', () => {
  const chatId = ref(null)
  const messages = ref([])
  const processing = ref(false)
  const currentFunction = ref(null)
  const error = ref(null)
  const pendingQuestion = ref(null)
  const contextObject = ref(null)
  const contextSent = ref(false)
  const loadingChat = ref(false)

  let pollTimer = null
  // Incremented whenever the open chat changes, so responses for a previous chat are dropped
  let generation = 0
  // True once the server has saved the chat (it then appears in chat history)
  let savedOnServer = false

  const hasChat = computed(() => chatId.value !== null)

  watch(chatId, (id) => {
    if (id) sessionStorage.setItem(CURRENT_CHAT_KEY, String(id))
    else sessionStorage.removeItem(CURRENT_CHAT_KEY)
  })

  function errorMessage(message) {
    return {
      role: 'assistant',
      blocks: [{ type: 'text', content: t('chat.error', { message }) }],
      isError: true,
      timestamp: Date.now(),
    }
  }

  /**
   * Response to a request has been received: saved chat list changed
   */
  function notifyHistory() {
    useChatHistoryStore().refreshAfterResponse(!savedOnServer)
    savedOnServer = true
  }

  async function createSession() {
    error.value = null
    try {
      const data = await aiChatApi.createChat()
      chatId.value = data.chatId
      messages.value = []
      return data.chatId
    } catch (err) {
      error.value = err.message
      throw err
    }
  }

  async function sendMessage(text) {
    const gen = generation
    processing.value = true
    currentFunction.value = null
    error.value = null
    pendingQuestion.value = null

    try {
      if (!chatId.value) await createSession()
      if (gen !== generation) return
      messages.value.push({ role: 'user', content: text, timestamp: Date.now() })
      const context = (!contextSent.value && contextObject.value) ? contextObject.value : null
      await aiChatApi.sendMessage(chatId.value, text, context)
      if (gen !== generation) return
      if (context) contextSent.value = true
      await pollForResponse()
    } catch (err) {
      if (gen !== generation) return
      processing.value = false
      currentFunction.value = null
      error.value = err.message
      messages.value.push(errorMessage(err.message))
    }
  }

  /**
   * Poll status of current request until it completes.
   * With reloadMessages, messages are re-read from the saved chat on completion instead of
   * appending the response (used when resuming a request started before the chat was opened,
   * as its prompt is not in the loaded history yet).
   */
  async function pollForResponse({ reloadMessages = false } = {}) {
    stopPolling()
    const gen = generation
    const id = chatId.value

    const finish = async (message) => {
      processing.value = false
      currentFunction.value = null
      pendingQuestion.value = null
      if (reloadMessages) {
        try {
          const data = await aiChatApi.getChat(id)
          if (gen !== generation) return
          messages.value = historyToMessages(data.messages)
        } catch {
          // keep messages already shown
        }
        if (message.isError) messages.value.push(message)
      } else {
        messages.value.push(message)
      }
      notifyHistory()
    }

    const poll = async () => {
      try {
        const data = await aiChatApi.getStatus(id)
        if (gen !== generation) return

        if (data.status === 'completed') {
          if (data.errorMessage) {
            error.value = data.errorMessage
            await finish(errorMessage(data.errorMessage))
          } else {
            await finish({
              role: 'assistant',
              blocks: parseResponse(data.response || ''),
              timestamp: Date.now(),
            })
          }
          return
        }

        if (data.status === 'error') {
          const msg = data.errorMessage || data.message || t('chat.unknownError')
          error.value = msg
          await finish(errorMessage(msg))
          return
        }

        if (data.status === 'processing') {
          currentFunction.value = data.currentTool || data.currentFunction || null
          if (data.pendingQuestion) {
            pendingQuestion.value = data.pendingQuestion
          }
          pollTimer = setTimeout(poll, 1000)
          return
        }

        // idle
        processing.value = false
        currentFunction.value = null
      } catch (err) {
        if (gen !== generation) return
        processing.value = false
        currentFunction.value = null
        error.value = err.message
        messages.value.push(errorMessage(err.message))
      }
    }

    await poll()
  }

  async function answerQuestion(positive, selectedOption = -1) {
    if (!pendingQuestion.value) return

    const gen = generation
    const questionId = pendingQuestion.value.id
    pendingQuestion.value = null

    try {
      await aiChatApi.answerQuestion(chatId.value, questionId, { positive, selectedOption })
      // poll loop started by sendMessage/openChat is still running and picks up the result
    } catch (err) {
      if (gen !== generation) return
      error.value = err.message
      processing.value = false
    }
  }

  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer)
      pollTimer = null
    }
  }

  function setContext(objectId, objectName) {
    if (objectId) {
      const newContext = { type: 'object', object_name: objectName, object_id: objectId }
      const changed = !contextObject.value
        || contextObject.value.object_id !== objectId
      contextObject.value = newContext
      if (changed) contextSent.value = false
    } else {
      contextObject.value = null
      contextSent.value = false
    }
  }

  function clearContext() {
    contextObject.value = null
    contextSent.value = false
  }

  async function clearSession() {
    stopPolling()
    if (chatId.value) {
      await aiChatApi.clearChat(chatId.value).catch(() => {})
    }
    messages.value = []
    processing.value = false
    currentFunction.value = null
    error.value = null
    pendingQuestion.value = null
    contextSent.value = false
  }

  /**
   * Detach from current chat. Chat itself stays saved on server and can be reopened from history.
   */
  function resetState() {
    stopPolling()
    generation++
    chatId.value = null
    savedOnServer = false
    messages.value = []
    processing.value = false
    loadingChat.value = false
    currentFunction.value = null
    error.value = null
    pendingQuestion.value = null
    contextSent.value = false
    useVisualizationStore().clear()
  }

  function newSession() {
    resetState()
  }

  /**
   * Open saved chat: load its messages and resume request still running on server, if any
   */
  async function openChat(id) {
    resetState()
    const gen = generation
    chatId.value = id
    loadingChat.value = true
    try {
      const data = await aiChatApi.getChat(id)
      if (gen !== generation) return
      messages.value = historyToMessages(data.messages)
      savedOnServer = true

      const status = await aiChatApi.getStatus(id)
      if (gen !== generation) return
      loadingChat.value = false
      if (status.status === 'processing') {
        processing.value = true
        await pollForResponse({ reloadMessages: true })
      }
    } catch (err) {
      if (gen !== generation) return
      resetState()
      throw err
    } finally {
      if (gen === generation) loadingChat.value = false
    }
  }

  /**
   * Reopen chat that was open in this browser tab before page reload
   */
  async function restoreChat() {
    if (chatId.value) return
    const id = parseInt(sessionStorage.getItem(CURRENT_CHAT_KEY), 10)
    if (!id) return
    // chat without completed requests is not saved on server, so it may be gone
    await openChat(id).catch(() => {})
  }

  return {
    chatId,
    messages,
    processing,
    currentFunction,
    error,
    pendingQuestion,
    hasChat,
    contextObject,
    loadingChat,
    createSession,
    sendMessage,
    answerQuestion,
    clearSession,
    newSession,
    openChat,
    restoreChat,
    setContext,
    clearContext,
  }
})
