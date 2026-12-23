// Main App Controller — Theme, Collapsible Sidebar, Search, Click-to-Resume History, Camera & Unified Ask
import { useCallback, useEffect, useState } from "react";
import Header from "./components/Header.jsx";
import Sidebar from "./components/Sidebar.jsx";
import ChatFeed from "./components/ChatFeed.jsx";
import Composer from "./components/Composer.jsx";
import CameraModal from "./components/CameraModal.jsx";
import {
  checkHealth,
  fetchChats,
  fetchChatMessages,
  renameChatTitle,
  deleteChatById,
  sendAskRequest,
} from "./utils/api.js";
import { compressImageFile } from "./utils/imageCompress.js";

export default function App() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem("magic_ai_theme") || "dark"
  );
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 768);
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [activeTitle, setActiveTitle] = useState("");
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [storageType, setStorageType] = useState("memory");
  const [serverStatus, setServerStatus] = useState("waking");

  const [inputText, setInputText] = useState("");
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPhotoCount, setLoadingPhotoCount] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);

  // Dark / Light Theme apply + save in localStorage
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("magic_ai_theme", theme);
  }, [theme]);

  // Sidebar Chat History load / search
  const loadChats = useCallback(async (query = "") => {
    try {
      const data = await fetchChats(query);
      setChats(data.chats || []);
      if (data.storage) setStorageType(data.storage);
    } catch {
      // Initial load silent fail handle
    }
  }, []);

  // Backend health ping (Render cold-start wake up hote hi sidebar history auto-reload karega)
  useEffect(() => {
    let cancelled = false;
    async function ping() {
      try {
        const res = await checkHealth();
        if (cancelled) return;
        setServerStatus("ready");
        if (res?.database) setStorageType(res.database);
        loadChats("");
      } catch {
        if (!cancelled) setServerStatus("offline");
      }
    }
    ping();
    return () => {
      cancelled = true;
    };
  }, [loadChats]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadChats(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, loadChats]);

  // Kisi purani chat par click karne par poori history load karna & wahin se resume karna
  async function handleSelectChat(chatId) {
    try {
      const data = await fetchChatMessages(chatId);
      setActiveChatId(data.chat.id);
      setActiveTitle(data.chat.title);
      setMessages(data.messages || []);
    } catch (err) {
      alert(err.message);
    }
  }

  function handleNewChat() {
    setActiveChatId(null);
    setActiveTitle("");
    setMessages([]);
  }

  async function handleRenameChat(chat) {
    const next = window.prompt("New chat name:", chat.title);
    if (!next || !next.trim()) return;
    try {
      await renameChatTitle(chat.id, next.trim());
      if (Number(activeChatId) === Number(chat.id)) {
        setActiveTitle(next.trim());
      }
      loadChats(searchQuery);
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDeleteChat(chatId) {
    if (!window.confirm("Delete this chat permanently?")) return;
    try {
      await deleteChatById(chatId);
      if (Number(activeChatId) === Number(chatId)) {
        handleNewChat();
      }
      loadChats(searchQuery);
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCameraCapture(rawFile) {
    const compressed = await compressImageFile(rawFile);
    setAttachedFiles((prev) => [...prev, compressed].slice(0, 2));
  }

  async function sendPromptText(promptToSend, filesToSend = []) {
    if (isLoading) return;
    if (!promptToSend && filesToSend.length === 0) return;

    setLoadingPhotoCount(filesToSend.length);
    setIsLoading(true);

    // Instant UI feedback ke liye optimistic user bubble dikhate hain
    const tempId = `temp-${Date.now()}`;
    const previewUrls = filesToSend.map((f) => URL.createObjectURL(f));
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sender: "user",
        content: promptToSend || "(Photo attached)",
        image_urls: previewUrls,
      },
    ]);

    try {
      const result = await sendAskRequest({
        chatId: activeChatId,
        prompt: promptToSend,
        files: filesToSend,
      });

      setActiveChatId(result.chatId);
      setActiveTitle(result.chatTitle);

      // Temp bubble ko server se saved messages se replace karte hain
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        result.userMessage,
        result.aiMessage,
      ]);
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      loadChats(searchQuery);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "ai",
          route_type: "error",
          content: `⚠️ **Error:** ${err.message}`,
          image_urls: [],
        },
      ]);
    } finally {
      setIsLoading(false);
      setLoadingPhotoCount(0);
    }
  }

  async function handleSend() {
    if (isLoading) return;
    if (!inputText.trim() && attachedFiles.length === 0) return;
    const promptToSend = inputText.trim();
    const filesToSend = [...attachedFiles];
    setInputText("");
    setAttachedFiles([]);
    await sendPromptText(promptToSend, filesToSend);
  }

  async function handleRegenerate() {
    const lastUserMsg = [...messages].reverse().find((m) => m.sender === "user");
    if (!lastUserMsg) return;
    await sendPromptText(lastUserMsg.content, []);
  }

  function handleExportChat() {
    if (!messages.length) return;
    const lines = [
      `# ${activeTitle || "Magic AI Chat"}`,
      "",
      ...messages.map(
        (m) => `### ${m.sender === "user" ? "User" : "Magic AI"}\n${m.content}\n`
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activeTitle || "magic-ai-chat").replace(/[^a-z0-9-_]/gi, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="h-dvh w-full flex overflow-hidden">
      <Sidebar
        isOpen={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        chats={chats}
        activeChatId={activeChatId}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onRenameChat={handleRenameChat}
        onDeleteChat={handleDeleteChat}
        storageType={storageType}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
        <Header
          activeTitle={activeTitle}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          onToggleSidebar={() => setSidebarOpen((o) => !o)}
          onExportChat={handleExportChat}
          hasMessages={messages.length > 0}
          serverStatus={serverStatus}
        />

        <ChatFeed
          messages={messages}
          isLoading={isLoading}
          loadingPhotoCount={loadingPhotoCount}
          onUseStarter={(text) => {
            setInputText(text);
            setFocusTrigger((n) => n + 1);
          }}
          onRegenerate={handleRegenerate}
        />

        <Composer
          inputText={inputText}
          onInputChange={setInputText}
          attachedFiles={attachedFiles}
          onAddFiles={(newFiles) =>
            setAttachedFiles((prev) => [...prev, ...newFiles].slice(0, 2))
          }
          onRemoveFile={(idx) =>
            setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
          }
          onOpenCamera={() => setCameraOpen(true)}
          onSend={handleSend}
          isLoading={isLoading}
          focusTrigger={focusTrigger}
        />
      </div>

      <CameraModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />
    </div>
  );
}
