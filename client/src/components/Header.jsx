// Top Header Bar — Left me Sidebar Toggle + Magic AI Logo, Right me Export & Dark/Light Theme Toggle
import { Menu, Sun, Moon, FileDown } from "lucide-react";

export default function Header({
  activeTitle,
  theme,
  onToggleTheme,
  onToggleSidebar,
  onExportChat,
  hasMessages,
  serverStatus,
}) {
  return (
    <header
      className="h-14 shrink-0 sticky top-0 z-20 px-4 flex items-center justify-between gap-3 border-b"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Top-Left Sidebar Toggle Button */}
        <button
          onClick={onToggleSidebar}
          title="Toggle Chat History"
          className="w-9 h-9 rounded-lg flex items-center justify-center border cursor-pointer transition-colors"
          style={{
            backgroundColor: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          <Menu size={18} />
        </button>

        {/* Custom Minimal SVG Brand Logo + Name */}
        <div className="flex items-center gap-2.5 shrink-0">
          <svg className="w-7 h-7" viewBox="0 0 64 64" fill="none">
            <rect width="64" height="64" rx="16" fill="var(--accent)" />
            <path
              d="M32 14L36.2 27.8L50 32L36.2 36.2L32 50L27.8 36.2L14 32L27.8 27.8L32 14Z"
              fill="#FAF9F6"
            />
            <circle cx="46" cy="18" r="3" fill="#FAF9F6" opacity="0.85" />
          </svg>
          <span className="font-bold text-[15px] tracking-tight">Magic AI</span>
        </div>

        {/* Active Chat Title Breadcrumb */}
        {activeTitle && (
          <div
            className="hidden sm:block text-sm truncate pl-3 border-l"
            style={{
              color: "var(--muted)",
              borderColor: "var(--border)",
            }}
          >
            {activeTitle}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {serverStatus === "waking" && (
          <span
            className="hidden md:inline-block text-xs px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            Waking server...
          </span>
        )}

        {hasMessages && (
          <button
            onClick={onExportChat}
            title="Download Chat as Notes (.md)"
            className="px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--surface-2)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <FileDown size={14} />
            <span className="hidden sm:inline">Export</span>
          </button>
        )}

        {/* Dark / Light Mode Toggle Button */}
        <button
          onClick={onToggleTheme}
          className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </button>
      </div>
    </header>
  );
}
