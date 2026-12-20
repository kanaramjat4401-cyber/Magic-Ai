// Jab tak .env me Neon DATABASE_URL na dala jaye, tab tak local testing ke liye temporary memory store
const memoryChats = [];
let nextChatId = 1;
let nextMsgId = 1;

export function createMemoryChat(workspaceId, title) {
  const now = new Date().toISOString();
  const chat = {
    id: nextChatId++,
    workspace_id: workspaceId,
    title,
    created_at: now,
    updated_at: now,
    messages: [],
  };
  memoryChats.unshift(chat);
  return chat;
}

export function listMemoryChats(workspaceId, query = "") {
  const q = query.trim().toLowerCase();
  return memoryChats
    .filter((c) => c.workspace_id === workspaceId)
    .filter(
      (c) =>
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    )
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .map(({ messages, ...meta }) => meta);
}

export function getMemoryChat(chatId, workspaceId) {
  return (
    memoryChats.find(
      (c) => c.id === Number(chatId) && c.workspace_id === workspaceId
    ) || null
  );
}

export function addMemoryMessage(chatId, msg) {
  const chat = memoryChats.find((c) => c.id === Number(chatId));
  if (!chat) return null;
  const saved = {
    id: nextMsgId++,
    chat_id: chat.id,
    sender: msg.sender,
    route_type: msg.routeType || "chat",
    content: msg.content || "",
    image_urls: msg.imageUrls || [],
    enhanced_prompt: msg.enhancedPrompt || null,
    created_at: new Date().toISOString(),
  };
  chat.messages.push(saved);
  chat.updated_at = saved.created_at;
  return saved;
}

export function renameMemoryChat(chatId, workspaceId, title) {
  const chat = getMemoryChat(chatId, workspaceId);
  if (!chat) return null;
  chat.title = title;
  chat.updated_at = new Date().toISOString();
  return chat;
}

export function deleteMemoryChat(chatId, workspaceId) {
  const idx = memoryChats.findIndex(
    (c) => c.id === Number(chatId) && c.workspace_id === workspaceId
  );
  if (idx === -1) return false;
  memoryChats.splice(idx, 1);
  return true;
}
