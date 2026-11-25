"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import RequestPanel from "@/components/RequestPanel";
import HistoryList from "@/components/HistoryList";
import Chat from "@/components/Chat";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface RequestFields {
  topic: string;
  buyerBudget: string;
  finalPrice: string;
  days: string;
  buyerType: string;
  length: "short" | "medium" | "long";
  format: string;
  extraNotes: string;
}

const DEFAULT_FIELDS: RequestFields = {
  topic: "",
  buyerBudget: "",
  finalPrice: "",
  days: "",
  buyerType: "hesitant",
  length: "medium",
  format: "default",
  extraNotes: "",
};

export default function HomePage() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [fields, setFields] = useState<RequestFields>(DEFAULT_FIELDS);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // Helper to obtain access token reliably
  const getToken = useCallback(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.access_token) {
        localStorage.setItem("soliloquist_token", sessionData.session.access_token);
        return sessionData.session.access_token;
      }
    } catch {}
    try {
      return localStorage.getItem("soliloquist_token") || null;
    } catch {
      return null;
    }
  }, [supabase]);

  // Auth gate: redirect to /login if not authenticated
  useEffect(() => {
    let mounted = true;

    async function check() {
      const token = await getToken();
      if (!token) {
        if (mounted) router.push("/login");
      } else {
        if (mounted) setAuthChecking(false);
      }
    }
    check();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        try { localStorage.removeItem("soliloquist_token"); } catch {}
        if (mounted) router.push("/login");
      } else {
        try { localStorage.setItem("soliloquist_token", session.access_token); } catch {}
        if (mounted) setAuthChecking(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router, supabase, getToken]);

  const generate = useCallback(async (instruction?: string) => {
    setError("");
    setIsStreaming(true);

    const isEdit = !!instruction && messages.some((m) => m.role === "assistant");

    const userMessage = instruction ?? buildUserMessage(fields);
    const updatedMessages: Message[] = [...messages, { role: "user", content: userMessage }];
    setMessages(updatedMessages);

    const body = {
      topic: fields.topic || undefined,
      buyerBudget: fields.buyerBudget ? Number(fields.buyerBudget) : undefined,
      finalPrice: fields.finalPrice ? Number(fields.finalPrice) : undefined,
      days: fields.days ? Number(fields.days) : undefined,
      format: fields.format,
      extras: {
        buyerType: fields.buyerType,
        length: fields.length,
        extraNotes: fields.extraNotes || undefined,
      },
      messages: updatedMessages,
    };

    try {
      const token = await getToken();
      if (!token) {
        router.push("/login");
        return;
      }

      abortRef.current = new AbortController();
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const data = await res.json();
        if (data.type === "clarification") {
          setMessages((prev) => [...prev, { role: "assistant", content: data.question }]);
        } else {
          setError(data.error ?? "Generation failed");
        }
        setIsStreaming(false);
        return;
      }

      // Stream response
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let assembled = "";

      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        for (const line of chunk.split("\n")) {
          if (line.startsWith("data: ") && line !== "data: [DONE]") {
            try {
              const data = JSON.parse(line.slice(6));
              assembled += data.text ?? "";
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: "assistant", content: assembled };
                return updated;
              });
            } catch { /* ignore parse errors */ }
          }
        }
      }
    } catch (err: unknown) {
      if ((err as Error).name !== "AbortError") {
        setError("Connection error. Please try again.");
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [fields, messages, router, getToken]);

  const stopStream = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerate = () => {
    setMessages((prev) => prev.slice(0, -2));
    generate();
  };

  const handleNewChat = () => {
    stopStream();
    setMessages([]);
    setError("");
  };

  const handleSignOut = async () => {
    try { localStorage.removeItem("soliloquist_token"); } catch {}
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (authChecking) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#0f0f0f] text-gray-500 text-sm">
        Authenticating…
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#0f0f0f] text-gray-100 overflow-hidden font-sans">
      {/* Sidebar */}
      <HistoryList
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={(output, params) => {
          setMessages([{ role: "assistant", content: output }]);
          if (params?.topic) setFields((f) => ({ ...f, topic: params.topic ?? f.topic }));
        }}
      />

      {/* Main area */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-[#2a2a2a] shrink-0">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="text-gray-400 hover:text-white transition text-lg"
            title="History"
          >
            ☰
          </button>
          <span className="font-semibold tracking-tight text-white">Soliloquist</span>
          <div className="flex-1" />
          <button
            onClick={handleNewChat}
            className="text-xs text-gray-300 hover:text-white border border-[#2a2a2a] hover:border-green-500 px-3 py-1.5 rounded-lg transition"
          >
            + New Chat
          </button>
          <button
            onClick={handleSignOut}
            className="text-xs text-gray-400 hover:text-red-400 border border-[#2a2a2a] hover:border-red-500/40 px-2.5 py-1.5 rounded-lg transition"
            title="Sign out"
          >
            Sign Out
          </button>
        </header>

        {/* Chat area */}
        <Chat
          messages={messages}
          isStreaming={isStreaming}
          onStop={stopStream}
          onRegenerate={handleRegenerate}
          onInstruction={(instruction) => generate(instruction)}
          error={error}
        />

        {/* Request panel at bottom */}
        <RequestPanel
          fields={fields}
          onChange={setFields}
          onGenerate={() => generate()}
          isStreaming={isStreaming}
        />
      </div>
    </div>
  );
}

function buildUserMessage(fields: RequestFields): string {
  const parts: string[] = [];
  if (fields.topic) parts.push(`Topic: ${fields.topic}`);
  if (fields.buyerBudget) parts.push(`Buyer budget: $${fields.buyerBudget}`);
  if (fields.finalPrice) parts.push(`Final price: $${fields.finalPrice}`);
  if (fields.days) parts.push(`Delivery: ${fields.days} days`);
  if (fields.buyerType) parts.push(`Buyer type: ${fields.buyerType}`);
  if (fields.extraNotes) parts.push(`Notes: ${fields.extraNotes}`);
  return parts.join(" | ") || "Generate a Fiverr conversation";
}
