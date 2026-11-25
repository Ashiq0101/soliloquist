"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

interface Generation {
  id: string;
  params: { topic?: string };
  created_at: string;
}

interface HistoryListProps {
  open: boolean;
  onClose: () => void;
  onSelect: (output: string, params: { topic?: string }) => void;
}

export default function HistoryList({ open, onClose, onSelect }: HistoryListProps) {
  const [items, setItems] = useState<Generation[]>([]);
  const [loading, setLoading] = useState(false);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  async function getHeaders() {
    let token: string | null = null;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      token = session?.access_token || null;
    } catch {}
    if (!token) {
      try {
        token = localStorage.getItem("soliloquist_token");
      } catch {}
    }
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
  }

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    getHeaders().then((headers) =>
      fetch("/api/history", { headers })
        .then((r) => r.json())
        .then((d) => setItems(d.generations ?? []))
        .catch(() => setItems([]))
        .finally(() => setLoading(false))
    );
  }, [open]);

  async function openItem(id: string) {
    const headers = await getHeaders();
    const res = await fetch(`/api/history/${id}`, { headers });
    const data = await res.json();
    if (data.generation) {
      onSelect(data.generation.output, data.generation.params);
      onClose();
    }
  }

  async function deleteItem(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const headers = await getHeaders();
    await fetch(`/api/history/${id}`, { method: "DELETE", headers });
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50 z-10" onClick={onClose} />

      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-72 bg-[#111] border-r border-[#2a2a2a] z-20 flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a2a]">
          <span className="font-semibold text-sm">History</span>
          <button onClick={onClose} className="text-gray-500 hover:text-white text-lg transition">×</button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="text-center text-gray-600 text-sm py-8">Loading…</div>
          )}

          {!loading && items.length === 0 && (
            <div className="text-center text-gray-600 text-sm py-8">No conversations yet</div>
          )}

          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => openItem(item.id)}
              className="flex items-start gap-2 px-4 py-3 border-b border-[#1f1f1f] hover:bg-[#1a1a1a] cursor-pointer group transition"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-200 truncate">
                  {item.params?.topic || "Untitled conversation"}
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  {new Date(item.created_at).toLocaleDateString()}
                </p>
              </div>
              <button
                onClick={(e) => deleteItem(item.id, e)}
                className="text-gray-700 hover:text-red-400 opacity-0 group-hover:opacity-100 transition text-xs mt-0.5"
                title="Delete"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}
