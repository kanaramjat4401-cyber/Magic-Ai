// Backend API calls & Private Workspace ID helper

// Production (Vercel) me VITE_API_URL use hoga; local dev me Vite proxy (/api -> localhost:5000)
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

/**
 * Bina login jhanjhat ke har browser ko ek unique workspace_id deta hai,
 * taaki aap jab doston ko link share karo toh kisi ki chats aapas me mix na hon.
 */
export function getWorkspaceId() {
  const KEY = "magic_ai_workspace_id";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID
      ? crypto.randomUUID()
      : "ws_" + Math.random().toString(36).slice(2) + Date.now();
    localStorage.setItem(KEY, id);
  }
  return id;
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  return res.json();
}

export async function fetchChats(searchQuery = "") {
  const ws = encodeURIComponent(getWorkspaceId());
  const q = encodeURIComponent(searchQuery.trim());
  const res = await fetch(`${API_BASE}/api/chats?workspaceId=${ws}&q=${q}`);
  if (!res.ok) throw new Error("Failed to load chats");
  return res.json();
}

export async function fetchChatMessages(chatId) {
  const ws = encodeURIComponent(getWorkspaceId());
  const res = await fetch(`${API_BASE}/api/chats/${chatId}?workspaceId=${ws}`);
  if (!res.ok) throw new Error("Failed to load chat");
  return res.json();
}

export async function renameChatTitle(chatId, title) {
  const res = await fetch(`${API_BASE}/api/chats/${chatId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ workspaceId: getWorkspaceId(), title }),
  });
  if (!res.ok) throw new Error("Failed to rename chat");
  return res.json();
}

export async function deleteChatById(chatId) {
  const ws = encodeURIComponent(getWorkspaceId());
  const res = await fetch(`${API_BASE}/api/chats/${chatId}?workspaceId=${ws}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete chat");
  return res.json();
}

/**
 * Main Unified Ask Request: prompt + 0, 1, ya 2 compressed photos FormData me bhejta hai.
 */
export async function sendAskRequest({ chatId, prompt, files = [] }) {
  const form = new FormData();
  form.append("workspaceId", getWorkspaceId());
  if (chatId) form.append("chatId", String(chatId));
  form.append("prompt", prompt);

  files.slice(0, 2).forEach((file) => {
    form.append("images", file);
  });

  const res = await fetch(`${API_BASE}/api/ask`, {
    method: "POST",
    body: form,
  });

  const rawText = await res.text();
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error("Server waking up ya temporarily busy hai — 5–10 sec baad dobara Send karein.");
  }

  if (!res.ok) {
    throw new Error(data?.error || "Request failed");
  }
  return data;
}
