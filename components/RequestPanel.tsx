"use client";

import { useState } from "react";
import type { RequestFields } from "@/app/page";

interface RequestPanelProps {
  fields: RequestFields;
  onChange: (f: RequestFields) => void;
  onGenerate: () => void;
  isStreaming: boolean;
}

const BUYER_TYPES = [
  "hesitant", "price-focused", "friendly and trusting", "rushed",
  "detail-oriented", "first-time buyer", "cautious", "enthusiastic",
];

export default function RequestPanel({ fields, onChange, onGenerate, isStreaming }: RequestPanelProps) {
  const [expanded, setExpanded] = useState(true);

  function set(key: keyof RequestFields, value: string) {
    onChange({ ...fields, [key]: value });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      onGenerate();
    }
  }

  return (
    <div className="border-t border-[#2a2a2a] bg-[#111] shrink-0">
      {/* Toggle header */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-2 text-xs text-gray-500 hover:text-gray-300 transition"
      >
        <span>⚙ Request fields {expanded ? "(collapse)" : "(expand)"}</span>
        <span className="text-gray-600">Ctrl+Enter to generate</span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 grid grid-cols-2 md:grid-cols-3 gap-3" onKeyDown={handleKeyDown}>
          {/* Topic */}
          <div className="col-span-2 md:col-span-3">
            <label className="label">Topic / Service</label>
            <input
              className="input"
              value={fields.topic}
              onChange={(e) => set("topic", e.target.value)}
              placeholder="e.g. WordPress booking website for a dental clinic"
            />
          </div>

          {/* Budget */}
          <div>
            <label className="label">Buyer Budget ($)</label>
            <input className="input" type="number" value={fields.buyerBudget} onChange={(e) => set("buyerBudget", e.target.value)} placeholder="e.g. 80" />
          </div>

          {/* Final price */}
          <div>
            <label className="label">Final Agreed Price ($)</label>
            <input className="input" type="number" value={fields.finalPrice} onChange={(e) => set("finalPrice", e.target.value)} placeholder="e.g. 110" />
          </div>

          {/* Days */}
          <div>
            <label className="label">Delivery (days)</label>
            <input className="input" type="number" value={fields.days} onChange={(e) => set("days", e.target.value)} placeholder="e.g. 7" />
          </div>

          {/* Buyer type */}
          <div>
            <label className="label">Buyer Personality</label>
            <select className="input" value={fields.buyerType} onChange={(e) => set("buyerType", e.target.value)}>
              {BUYER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {/* Length */}
          <div>
            <label className="label">Conversation Length</label>
            <select className="input" value={fields.length} onChange={(e) => set("length", e.target.value as RequestFields["length"])}>
              <option value="short">Short (~10 messages)</option>
              <option value="medium">Medium (~20 messages)</option>
              <option value="long">Long (~30 messages)</option>
            </select>
          </div>

          {/* Format */}
          <div>
            <label className="label">Format</label>
            <select className="input" value={fields.format} onChange={(e) => set("format", e.target.value)}>
              <option value="default">Default (11 stages)</option>
              <option value="custom">Custom template</option>
            </select>
          </div>

          {/* Extra notes */}
          <div className="col-span-2 md:col-span-3">
            <label className="label">Extra Notes (optional)</label>
            <input className="input" value={fields.extraNotes} onChange={(e) => set("extraNotes", e.target.value)} placeholder='e.g. "buyer is a returning client", "include logo redesign discussion"' />
          </div>

          {/* Generate button */}
          <div className="col-span-2 md:col-span-3">
            <button
              onClick={onGenerate}
              disabled={isStreaming}
              className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-semibold py-3 rounded-xl text-sm transition"
            >
              {isStreaming ? "Generating…" : "✦ Generate Conversation"}
            </button>
          </div>
        </div>
      )}

      <style jsx>{`
        .label { display: block; font-size: 0.65rem; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.25rem; }
        .input { width: 100%; background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 0.5rem; padding: 0.5rem 0.75rem; color: white; font-size: 0.8rem; outline: none; transition: border-color 0.2s; }
        .input:focus { border-color: #4ade80; }
      `}</style>
    </div>
  );
}
