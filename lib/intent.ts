/**
 * INTENT DETECTOR — Classifies incoming user messages as:
 *  - "new": Start a fresh generation (triggers full pipeline with retrieval)
 *  - "edit": Modify the current conversation (skips retrieval, edits in-place)
 *  - "question": The user is asking a clarifying question
 */

export type Intent = "new" | "edit" | "question";

/** Phrases that signal an edit/follow-up intent */
const EDIT_TRIGGERS = [
  "make", "change", "shorten", "extend", "longer", "shorter",
  "more formal", "less formal", "add", "remove", "rewrite",
  "edit", "update", "adjust", "fix the", "tone", "make the buyer",
  "make the seller", "make it", "can you make", "try again",
  "regenerate", "do it again",
];

/** Phrases that signal the user wants a fresh new conversation */
const NEW_TRIGGERS = [
  "topic:", "generate", "new conversation", "create", "write a",
  "write me a", "build a", "start fresh", "new chat", "fresh conversation",
  "i want a", "i need a",
];

/**
 * Detects intent from the most recent user message.
 * "edit" takes priority when the conversation already has an assistant reply.
 */
export function detectIntent(
  userMessage: string,
  hasExistingConversation: boolean
): Intent {
  const lower = userMessage.toLowerCase().trim();

  // If there's already a generated conversation and the message
  // contains an edit trigger, treat it as an edit
  if (hasExistingConversation) {
    if (EDIT_TRIGGERS.some((t) => lower.includes(t))) return "edit";
  }

  // Explicit new conversation triggers
  if (NEW_TRIGGERS.some((t) => lower.includes(t))) return "new";

  // If the message is very short and there's no context, it's a new request
  if (!hasExistingConversation) return "new";

  // Default to edit if there is an existing conversation
  return hasExistingConversation ? "edit" : "new";
}
