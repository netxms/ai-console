import { post, get, patch, del } from './client'

export function createChat() {
  return post('/v1/ai/chat', { capabilities: ['visualizations'] })
}

// Saved chats of current user (summaries only), most recently updated first
export function listChats() {
  return get('/v1/ai/chat')
}

// Saved chat summary with its visible messages (prompts and final answers)
export function getChat(chatId) {
  return get(`/v1/ai/chat/${chatId}`)
}

// Change title and/or pinned flag of saved chat; returns updated summary
export function updateChat(chatId, { title, pinned } = {}) {
  const body = {}
  if (title !== undefined) body.title = title
  if (pinned !== undefined) body.pinned = pinned
  return patch(`/v1/ai/chat/${chatId}`, body)
}

export function sendMessage(chatId, message, context = null) {
  const body = { message }
  if (context) body.context = context
  return post(`/v1/ai/chat/${chatId}/message`, body)
}

export function getStatus(chatId) {
  return get(`/v1/ai/chat/${chatId}/status`)
}

export function pollQuestion(chatId) {
  return get(`/v1/ai/chat/${chatId}/question`)
}

export function answerQuestion(chatId, questionId, { positive = false, selectedOption = -1 } = {}) {
  return post(`/v1/ai/chat/${chatId}/answer`, { questionId, positive, selectedOption })
}

export function clearChat(chatId) {
  return post(`/v1/ai/chat/${chatId}/clear`)
}

export function deleteChat(chatId) {
  return del(`/v1/ai/chat/${chatId}`)
}
