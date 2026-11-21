"use client";

import { useRef, useEffect, useState } from "react";
import type { Message } from "@/app/page";

interface ChatProps {
  messages: Message[];
  isStreaming: boolean;
  onStop: () => void;
  onRegenerate: () => void;
  onInstruction: (instruction: string) => void;
  error: string;
}

export default function Chat({
  messages,
  isStreaming,
  onStop,
  onRegenerate,
  onInstruction,
  error,
}: ChatProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [instruction, setInstruction] = useState("");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const lastAssistant = messages.filter((m) => m.role === "assistant").at(-1);

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
  }

  function downloadAs(text: string, ext: string) {
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `conversation.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleInstruction(e: React.FormEvent) {
    e.preventDefault();
    if (!instruction.trim()) return;
    onInstruction(instruction.trim());
    setInstruction("");
  }

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
        <div className="text-5xl mb-4">✍️</div>
        <h2 className="text-xl font-semibold text-white mb-2">Ready to generate</h2>
        <p className="text-gray-500 text-sm max-w-md">
          Fill in the topic, prices, and days below — then press{" "}
          <span className="text-green-400 font-medium">Generate</span>. You&apos;ll watch a full
          Fiverr-style conversation appear in seconds.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
      {messages.map((msg, i) => (
        <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
          <div
            className={`max-w-3xl rounded-2xl px-5 py-4 text-sm leading-relaxed whitespace-pre-wrap ${
              msg.role === "user"
                ? "bg-green-500/10 border border-green-500/20 text-green-100 ml-12"
                : "bg-[#1a1a1a] border border-[#2a2a2a] text-gray-200 mr-4"
            }`}
          >
            {msg.content}
            {msg.role === "assistant" && i === messages.length - 1 && isStreaming && (
              <span className="inline-block w-2 h-4 bg-green-400 ml-1 animate-pulse rounded-sm" />
            )}
          </div>
        </div>
      ))}

      {/* Error state */}
      {error && (
        <div className="flex justify-center">
          <div className="bg-red-900/30 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-xl max-w-lg text-center">
            {error}
          </div>
        </div>
      )}

      {/* Action buttons after generation */}
      {lastAssistant && !isStreaming && (
        <div className="flex flex-wrap gap-2 justify-center pt-2">
          <button
            onClick={() => copyToClipboard(lastAssistant.content)}
            className="text-xs bg-[#1a1a1a] hover:bg-[#222] border border-[#2a2a2a] hover:border-green-500/50 text-gray-300 px-3 py-1.5 rounded-lg transition"
          >
            📋 Copy
          </button>
          <button
            onClick={() => downloadAs(lastAssistant.content, "txt")}
            className="text-xs bg-[#1a1a1a] hover:bg-[#222] border border-[#2a2a2a] hover:border-green-500/50 text-gray-300 px-3 py-1.5 rounded-lg transition"
          >
            ⬇ .txt
          </button>
          <button
            onClick={() => downloadAs(lastAssistant.content, "md")}
            className="text-xs bg-[#1a1a1a] hover:bg-[#222] border border-[#2a2a2a] hover:border-green-500/50 text-gray-300 px-3 py-1.5 rounded-lg transition"
          >
            ⬇ .md
          </button>
          <button
            onClick={onRegenerate}
            className="text-xs bg-[#1a1a1a] hover:bg-[#222] border border-[#2a2a2a] hover:border-green-500/50 text-gray-300 px-3 py-1.5 rounded-lg transition"
          >
            🔄 Regenerate
          </button>
        </div>
      )}

      {/* Stop streaming button */}
      {isStreaming && (
        <div className="flex justify-center pt-2">
          <button
            onClick={onStop}
            className="text-xs bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 px-4 py-2 rounded-lg transition"
          >
            ⏹ Stop
          </button>
        </div>
      )}

      {/* Follow-up instruction */}
      {lastAssistant && !isStreaming && (
        <form onSubmit={handleInstruction} className="flex gap-2 max-w-2xl mx-auto">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder='Follow-up: "make the buyer more hesitant" or "extend by 4 messages"…'
            className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-green-500 transition"
          />
          <button
            type="submit"
            disabled={!instruction.trim()}
            className="bg-green-500/10 hover:bg-green-500/20 border border-green-500/30 text-green-400 px-4 py-2 rounded-xl text-sm font-medium transition disabled:opacity-40"
          >
            Apply
          </button>
        </form>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
