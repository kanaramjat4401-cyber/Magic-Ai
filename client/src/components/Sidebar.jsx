// Left Collapsible Sidebar — + New Chat, Search Chats, Grouped History (Click to Resume), Rename & Delete
import { Plus, Search, MessageSquare, Pencil, Trash2, X } from "lucide-react";

function groupChatsByDate(chats) {
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();

  const groups = { Today: [], Yesterday: [], Older: [] };
  chats.forEach((chat) => {
    const d = new Date(chat.updated_at || chat.created_at).toDateString();
    if (d === todayStr) groups.Today.push(chat);
    else if (d === yesterdayStr) groups.Yesterday.push(chat);
    else groups.Older.push(chat);
  });

  return Object.entries(groups).filter(([, list]) => list.length > 0);
}

export default function Sidebar({
  isOpen,
  onCloseMobile,
  chats,
  activeChatId,
  searchQuery,
  onSearchChange,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  storageType,
}) {
  const grouped = groupChatsByDate(chats);

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 shrink-0 flex flex-col border-r transition-all duration-200 overflow-hidden ${
          isOpen ? "w-72 translate-x-0" : "w-0 -translate-x-full md:translate-x-0 md:border-r-0"
        }`}
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="w-72 h-full flex flex-col p-3 gap-3">
          {/* Top Row: + New Chat + Mobile close */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              className="flex-1 py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-between cursor-pointer transition-colors"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--text)",
              }}
            >
              <span className="flex items-center gap-2">
                <Plus size={16} style={{ color: "var(--accent)" }} />
                New Chat
              </span>
            </button>
            <button
              onClick={onCloseMobile}
              className="md:hidden w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex items-center">
            <Search
              size={14}
              className="absolute left-3 pointer-events-none"
              style={{ color: "var(--muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search chats..."
              className="w-full py-2 pl-8 pr-3 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            />
          </div>

          {/* History List */}
          <div className="flex-1 overflow-y-auto flex flex-col gap-4 pr-0.5">
            {grouped.length === 0 ? (
              <div className="text-xs px-2 py-4" style={{ color: "var(--muted)" }}>
                {searchQuery ? `No chats matching "${searchQuery}"` : "No saved chats yet. Start chatting!"}
              </div>
            ) : (
              grouped.map(([groupLabel, items]) => (
                <div key={groupLabel} className="flex flex-col gap-1">
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider px-2 pb-1"
                    style={{ color: "var(--muted)" }}
                  >
                    {groupLabel}
                  </div>
                  {items.map((chat) => {
                    const isActive = Number(chat.id) === Number(activeChatId);
                    return (
                      <div
                        key={chat.id}
                        onClick={() => {
                          onSelectChat(chat.id);
                          onCloseMobile();
                        }}
                        className="group px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer border text-[13px]"
                        style={{
                          backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                          borderColor: isActive ? "var(--accent)" : "transparent",
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <MessageSquare
                            size={14}
                            className="shrink-0"
                            style={{ color: isActive ? "var(--accent)" : "var(--muted)" }}
                          />
                          <span className="truncate">{chat.title}</span>
                        </div>

                        <div
                          className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            title="Rename"
                            onClick={() => onRenameChat(chat)}
                            className="p-1 rounded cursor-pointer hover:opacity-80"
                            style={{ color: "var(--muted)" }}
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            title="Delete"
                            onClick={() => onDeleteChat(chat.id)}
                            className="p-1 rounded cursor-pointer hover:opacity-80"
                            style={{ color: "var(--muted)" }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer DB Status */}
          <div
            className="pt-2.5 border-t flex items-center justify-between text-[11px]"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            <span className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{
                  backgroundColor:
                    storageType === "neon_postgres" || storageType === "connected"
                      ? "var(--green)"
                      : "var(--accent)",
                }}
              />
              {storageType === "neon_postgres" || storageType === "connected"
                ? "Neon SQL Connected"
                : "Local Demo Memory"}
            </span>
            <span>{chats.length} chats</span>
          </div>
        </div>
      </aside>
    </>
  );
}
