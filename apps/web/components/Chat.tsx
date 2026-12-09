"use client";

import { Children, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import {
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  History,
  Loader2,
  Moon,
  Plus,
  Sun,
  Trash2,
  X,
} from "lucide-react";

// Accessibility

type Language = "en" | "it";
type Theme = "light" | "dark";
type Status = "answered" | "insufficient" | "out_of_scope";

type Source = {
  id: string;
  title: string;
  url: string;
  type?: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  status?: Status;
};

type ChatResponse = {
  status?: Status;
  answer?: string;
  sources?: Source[];
  error?: string;
};

type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
};

// config

const STORAGE_KEYS = {
  language: "mi-chat-language",
  theme: "mi-chat-theme",
  history: "mi-chat-history-v1",
};

const MAX_CONVERSATIONS = 30;
const MAX_HISTORY_TURNS_SENT = 10;

const ALLOWED_HOSTS = ["machinesitalia.org", "www.machinesitalia.org"];

const HUB_CHILDREN: Record<string, string[]> = {
  events: ["event"],
  "event-archives": ["event"],
  news: ["news"],
  companies: ["company"],
  associations: ["association"],
  sectors: ["sectors"],
  magazine: ["magazine"],
  videos: ["videos", "video"],
  publications: ["publications", "publication"],
  universities: ["universities"],
};

const LOCALE_SEGMENTS = new Set(["en", "it", "fr", "es"]);

// translations

const STRINGS = {
  en: {
    subtitle: "AI Knowledge Assistant",
    welcomeTitle: "What would you like to know about Machines Italia?",
    welcomeText:
      "Ask about Machines Italia, its sectors, events, and programs.",
    suggestedLabel: "Suggested questions",
    suggestions: [
      "What is Machines Italia?",
      "Which machinery sectors does Machines Italia cover?",
      "When and where is EMO MILANO 2027?",
      "What is the Italian Technology Award and who can enter?",
      "How does Machines Italia help Canadian manufacturers?",
      "How can a company join the Machines Italia directory?",
    ],
    placeholder: "Ask a question about Machines Italia...",
    send: "Send question",
    yourQuestion: "Your question",
    newChat: "New chat",
    history: "History",
    historyEmpty: "Your past chats will appear here.",
    historyNote: "History is saved in this browser only.",
    clearAll: "Clear all history",
    deleteChat: "Delete chat",
    close: "Close",
    copy: "Copy",
    copied: "Copied",
    copyAnswer: "Copy answer",
    answerCopied: "Answer copied",
    source: "Source",
    sources: "Sources",
    searching: "Searching Machines Italia...",
    error: "Sorry, I couldn't get an answer right now. Please try again.",
    noAnswer: "I couldn't find enough information to answer that question.",
    outOfScope:
      "I'm sorry, but that question is beyond the scope of my expertise. I'm designed to assist with questions about Machines Italia, Italian manufacturing, industrial machinery, companies, and industry events.",
    footer:
      "Answers are based on Machines Italia content. Check the linked sources for details.",
    switchToDark: "Switch to dark mode",
    switchToLight: "Switch to light mode",
    language: "Language",
    locale: "en-US",
  },
  it: {
    subtitle: "Assistente di conoscenza AI",
    welcomeTitle: "Cosa vuoi sapere sui macchinari italiani?",
    welcomeText:
      "Fai una domanda su Machines Italia, i suoi settori, gli eventi e i programmi. Ogni risposta rimanda alla pagina da cui proviene.",
    suggestedLabel: "Domande suggerite",
    suggestions: [
      "Che cos'è Machines Italia?",
      "Quali settori di macchinari copre Machines Italia?",
      "Quando e dove si svolge EMO MILANO 2027?",
      "Che cos'è l'Italian Technology Award e chi può partecipare?",
      "Come aiuta Machines Italia i produttori canadesi?",
      "Come può un'azienda entrare nella directory di Machines Italia?",
    ],
    placeholder: "Fai una domanda su Machines Italia...",
    send: "Invia domanda",
    yourQuestion: "La tua domanda",
    newChat: "Nuova chat",
    history: "Cronologia",
    historyEmpty: "Le tue chat precedenti appariranno qui.",
    historyNote: "La cronologia è salvata solo in questo browser.",
    clearAll: "Cancella tutta la cronologia",
    deleteChat: "Elimina chat",
    close: "Chiudi",
    copy: "Copia",
    copied: "Copiato",
    copyAnswer: "Copia risposta",
    answerCopied: "Risposta copiata",
    source: "Fonte",
    sources: "Fonti",
    searching: "Sto cercando su Machines Italia...",
    error: "Spiacente, al momento non riesco a rispondere. Riprova.",
    noAnswer:
      "Non ho trovato abbastanza informazioni per rispondere a questa domanda.",
    outOfScope:
      "Mi dispiace, ma questa domanda esula dal mio ambito. Posso aiutarti con domande su Machines Italia, la manifattura italiana, i macchinari industriali, le aziende e gli eventi del settore.",
    footer:
      "Le risposte si basano sui contenuti di Machines Italia. Consulta le fonti collegate per i dettagli.",
    switchToDark: "Passa alla modalità scura",
    switchToLight: "Passa alla modalità chiara",
    language: "Lingua",
    locale: "it-IT",
  },
} as const;

const THEME_CSS = `
.mi-root {
  --mi-bg: #ffffff;
  --mi-surface: #f6f7f4;
  --mi-surface-2: #eceee9;
  --mi-border: #dcdfd8;
  --mi-text: #14211a;
  --mi-muted: #556158;
  --mi-accent: #00793c;
  --mi-accent-hover: #006232;
  --mi-accent-ink: #ffffff;
  --mi-accent-soft: #e3f2e9;
  --mi-red: #cd1c2b;
  --mi-green: #008836;
  --mi-stripe-mid: #dcdfd8;
  --mi-user-bg: #255a3f;
  --mi-user-fg: #ffffff;
  --mi-disabled-bg: #e3e6e0;
  --mi-disabled-fg: #8b958d;
  --mi-code-bg: #1a2620;
  --mi-code-fg: #e8f0ea;
  --mi-overlay: rgba(10, 20, 14, 0.45);
  color-scheme: light;
}
.mi-root[data-theme="dark"] {
  --mi-bg: #000000;
  --mi-surface: #040e09;
  --mi-surface-2: #1c2620;
  --mi-border: #2a362e;
  --mi-text: #e7ede8;
  --mi-muted: #799a82;
  --mi-accent: #4cc38a;
  --mi-accent-hover: #6bd3a1;
  --mi-accent-ink: #06140c;
  --mi-accent-soft: #17291f;
  --mi-red: #cd1c2b;
  --mi-green: #008836;
  --mi-stripe-mid: #e7ede8;
  --mi-user-bg: #1f3d2d;
  --mi-user-fg: #eaf4ed;
  --mi-disabled-bg: #1c2620;
  --mi-disabled-fg: #5f6d63;
  --mi-code-bg: #070b09;
  --mi-code-fg: #e7ede8;
  --mi-overlay: rgba(0, 0, 0, 0.6);
  color-scheme: dark;
}
.mi-root { background: var(--mi-bg); color: var(--mi-text); }
.mi-bg { background: var(--mi-bg); }
.mi-surface { background: var(--mi-surface); }
.mi-surface-2 { background: var(--mi-surface-2); }
.mi-fg { color: var(--mi-text); }
.mi-muted { color: var(--mi-muted); }
.mi-bd { border-color: var(--mi-border); }
.mi-bd-hover:hover { border-color: var(--mi-accent); }
.mi-bg-hover:hover { background: var(--mi-surface-2); }
.mi-active { background: var(--mi-accent-soft); border-color: var(--mi-accent); }
.mi-avatar { background: var(--mi-accent); color: var(--mi-accent-ink); }
.mi-user { background: var(--mi-user-bg); color: var(--mi-user-fg); }
.mi-btn { background: var(--mi-accent); color: var(--mi-accent-ink); }
.mi-btn:hover:not(:disabled) { background: var(--mi-accent-hover); }
.mi-btn:disabled { background: var(--mi-disabled-bg); color: var(--mi-disabled-fg); }
.mi-pressed { background: var(--mi-accent); color: var(--mi-accent-ink); }
.mi-link {
  color: var(--mi-accent);
  text-decoration: underline;
  text-underline-offset: 2px;
  text-decoration-thickness: 1px;
}
.mi-link:hover { text-decoration-thickness: 2px; }
.mi-pre { background: var(--mi-code-bg); color: var(--mi-code-fg); }
.mi-overlay { background: var(--mi-overlay); }
.mi-tricolor {
  height: 4px;
  background: linear-gradient(
    to right,
    var(--mi-green) 0 33.33%,
    var(--mi-stripe-mid) 33.33% 66.66%,
    var(--mi-red) 66.66% 100%
  );
}
.mi-focus:focus-visible {
  outline: 2px solid var(--mi-accent);
  outline-offset: 2px;
}
.mi-root ::placeholder { color: var(--mi-muted); opacity: 0.8; }
@media (prefers-reduced-motion: reduce) {
  .mi-root * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

// response

function isValidSource(source: unknown): source is Source {
  if (!source || typeof source !== "object") return false;

  const item = source as Record<string, unknown>;

  if (
    typeof item.id !== "string" ||
    typeof item.title !== "string" ||
    typeof item.url !== "string"
  ) {
    return false;
  }

  try {
    const url = new URL(item.url);
    return url.protocol === "https:" && ALLOWED_HOSTS.includes(url.hostname);
  } catch {
    return false;
  }
}

function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();

    const params = [...parsed.searchParams.entries()]
      .filter(([key]) => !/^(utm_|fbclid|gclid|ref$)/i.test(key))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");

    return `${host}${path}${params ? `?${params}` : ""}`;
  } catch {
    return url;
  }
}

function getSegments(url: string): string[] {
  try {
    const segments = new URL(url).pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => segment.toLowerCase());

    if (segments.length > 0 && LOCALE_SEGMENTS.has(segments[0])) {
      segments.shift();
    }

    return segments;
  } catch {
    return [];
  }
}

// return unique sources
function getUniqueSpecificSources(sources: Source[]): Source[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const unique: Source[] = [];

  for (const source of sources) {
    const urlKey = normalizeUrl(source.url);
    const titleKey = source.title.trim().toLowerCase();

    if (seenIds.has(source.id) || seenUrls.has(urlKey)) continue;
    if (titleKey && seenTitles.has(titleKey)) continue;

    seenIds.add(source.id);
    seenUrls.add(urlKey);
    if (titleKey) seenTitles.add(titleKey);
    unique.push(source);
  }

  const items = unique.map((source) => ({
    source,
    segments: getSegments(source.url),
  }));

  const specific = items.filter(({ segments }, index) => {
    // Homepage
    if (segments.length === 0) return false;

    const others = items.filter((_, otherIndex) => otherIndex !== index);

    // Parent of a deeper source, e.g. /sectors vs /sectors/packaging
    const isParent = others.some(
      (other) =>
        other.segments.length > segments.length &&
        segments.every((segment, i) => other.segments[i] === segment)
    );
    if (isParent) return false;

    // Listing page whose detail pages use a different prefix,
    // e.g. /events vs /event/emo-milano-2027
    if (segments.length === 1) {
      const children = HUB_CHILDREN[segments[0]];

      if (children) {
        return !others.some(
          (other) =>
            other.segments.length > 1 && children.includes(other.segments[0])
        );
      }
    }

    return true;
  });
  return (specific.length > 0 ? specific : items).map(({ source }) => source);
}

function normalizeResponse(data: unknown): ChatResponse {
  const response = Array.isArray(data) ? data[0] : data;

  if (!response || typeof response !== "object") {
    throw new Error("Invalid response received from the assistant.");
  }

  const result = response as ChatResponse;

  if (typeof result.answer !== "string") {
    throw new Error("The assistant response does not contain an answer.");
  }

  return {
    status: result.status,
    answer: result.answer,
    sources: Array.isArray(result.sources)
      ? getUniqueSpecificSources(result.sources.filter(isValidSource))
      : [],
  };
}

//helper functions
function formatUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\/+|\/+$/g, "");

    if (!path) return parsed.hostname;

    const lastPart = path.split("/").pop() || parsed.hostname;

    return decodeURIComponent(lastPart)
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  } catch {
    return "Source";
  }
}

function formatUrlPath(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${host}${path}`;
  } catch {
    return url;
  }
}

function getPlainText(children: ReactNode): string | null {
  const nodes = Children.toArray(children);
  if (nodes.length === 1 && typeof nodes[0] === "string") return nodes[0];
  return null;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.updatedAt === "number" &&
    Array.isArray(item.messages)
  );
}

//format response
const markdownComponents: Components = {
  a: ({ href, children }) => {
    const text = getPlainText(children);
    const label = href && text === href ? formatUrl(href) : children;

    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mi-link mi-focus font-medium"
      >
        {label}
      </a>
    );
  },
  h1: ({ children }) => (
    <h2 className="mi-fg mb-3 mt-1 text-xl font-semibold">{children}</h2>
  ),
  h2: ({ children }) => (
    <h3 className="mi-fg mb-2 mt-5 text-lg font-semibold">{children}</h3>
  ),
  h3: ({ children }) => (
    <h4 className="mi-fg mb-2 mt-4 text-base font-semibold">{children}</h4>
  ),
  h4: ({ children }) => (
    <h5 className="mi-fg mb-1 mt-3 text-sm font-semibold">{children}</h5>
  ),
  p: ({ children }) => <p className="my-2 leading-7">{children}</p>,
  strong: ({ children }) => (
    <strong className="mi-fg font-semibold">{children}</strong>
  ),
  ul: ({ children }) => (
    <ul className="my-3 list-disc space-y-1.5 pl-6 marker:text-[var(--mi-accent)]">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-3 list-decimal space-y-1.5 pl-6 marker:font-medium marker:text-[var(--mi-accent)]">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="mi-muted my-3 border-l-4 border-[var(--mi-accent)] pl-4">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="mi-bd my-4 border-t" />,
  code: ({ children }) => (
    <code className="mi-surface-2 rounded px-1 py-0.5 text-[13px]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="mi-pre my-3 overflow-x-auto rounded-lg p-3 text-[13px] [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="mi-bd mi-bg my-3 overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead className="mi-surface-2">{children}</thead>,
  th: ({ children }) => (
    <th className="mi-bd mi-fg border-b px-3 py-2 font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="mi-bd border-b px-3 py-2 align-top">{children}</td>
  ),
};

function AnswerContent({ content }: { content: string }) {
  return (
    <div className="mi-fg text-[15px] leading-7 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// UI

type UiStrings = (typeof STRINGS)[Language];

function Sources({ sources, t }: { sources: Source[]; t: UiStrings }) {
  if (sources.length === 0) return null;

  return (
    <div className="mi-bd mt-5 border-t pt-4">
      <div className="mi-muted mb-2 text-sm font-medium">
        {sources.length === 1
          ? t.source
          : `${t.sources} (${sources.length})`}
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {sources.map((source) => (
          <li key={source.id} className="min-w-0">
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              title={source.url}
              className="mi-bg mi-bd mi-bd-hover mi-focus group flex h-full items-start gap-2.5 rounded-xl border p-3 transition"
            >
              <div className="min-w-0 flex-1">
                <div className="mi-fg line-clamp-2 text-sm font-medium leading-snug">
                  {source.title || formatUrl(source.url)}
                </div>

                <div className="mi-muted mt-1 truncate text-xs">
                  {formatUrlPath(source.url)}
                </div>

                {source.type && (
                  <span className="mi-surface-2 mi-muted mt-2 inline-block rounded-md px-1.5 py-0.5 text-xs">
                    {source.type}
                  </span>
                )}
              </div>

              <ExternalLink
                aria-hidden="true"
                className="mi-muted mt-0.5 h-3.5 w-3.5 shrink-0"
              />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CopyButton({ text, t }: { text: string; t: UiStrings }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable; ignore
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? t.answerCopied : t.copyAnswer}
      className="mi-muted mi-bg-hover mi-focus inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs transition"
    >
      {copied ? (
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <Copy aria-hidden="true" className="h-3.5 w-3.5" />
      )}
      {copied ? t.copied : t.copy}
    </button>
  );
}

function Avatar() {
  return (
    <div
      aria-hidden="true"
      className="mi-avatar flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
    >
      MI
    </div>
  );
}

function SuggestedQuestions({
  t,
  onSelect,
  disabled,
}: {
  t: UiStrings;
  onSelect: (question: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center py-10">
      <div className="mb-8">
        <div className="mi-avatar mb-5 flex h-12 w-12 items-center justify-center rounded-2xl text-base font-bold">
          MI
        </div>

        <h2 className="mi-fg text-3xl font-semibold tracking-tight sm:text-4xl">
          {t.welcomeTitle}
        </h2>

        <p className="mi-muted mt-3 max-w-lg text-base leading-7">
          {t.welcomeText}
        </p>
      </div>

      <div
        role="group"
        aria-label={t.suggestedLabel}
        className="grid gap-2 sm:grid-cols-2"
      >
        {t.suggestions.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(question)}
            className="mi-surface mi-bd mi-fg mi-bd-hover mi-focus rounded-xl border px-4 py-3 text-left text-sm leading-snug transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}

function LanguageSwitch({
  language,
  onChange,
  label,
}: {
  language: Language;
  onChange: (language: Language) => void;
  label: string;
}) {
  const options: { value: Language; short: string; name: string }[] = [
    { value: "en", short: "EN", name: "English" },
    { value: "it", short: "IT", name: "Italiano" },
  ];

  return (
    <div
      role="group"
      aria-label={label}
      className="mi-bd flex overflow-hidden rounded-lg border text-xs font-semibold"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.value}
          aria-pressed={language === option.value}
          aria-label={option.name}
          title={option.name}
          onClick={() => onChange(option.value)}
          className={`mi-focus px-2.5 py-1.5 transition ${
            language === option.value ? "mi-pressed" : "mi-fg mi-bg-hover"
          }`}
        >
          {option.short}
        </button>
      ))}
    </div>
  );
}

function HistoryDrawer({
  t,
  history,
  activeId,
  onClose,
  onOpen,
  onDelete,
  onClear,
  onNew,
}: {
  t: UiStrings;
  history: Conversation[];
  activeId: string | null;
  onClose: () => void;
  onOpen: (conversation: Conversation) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onNew: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex">
      <div
        className="mi-overlay absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.history}
        className="mi-bg mi-bd relative flex h-full w-80 max-w-[88vw] flex-col border-r shadow-xl"
      >
        <div className="mi-bd flex items-center justify-between border-b px-4 py-3">
          <h2 className="mi-fg text-base font-semibold">{t.history}</h2>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="mi-muted mi-bg-hover mi-focus rounded-lg p-1.5"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={onNew}
            className="mi-btn mi-focus flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            {t.newChat}
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {history.length === 0 ? (
            <p className="mi-muted px-1 py-4 text-sm">{t.historyEmpty}</p>
          ) : (
            <ul className="space-y-1.5">
              {history.map((conversation) => (
                <li
                  key={conversation.id}
                  className={`mi-bd flex items-center gap-1 rounded-xl border ${
                    conversation.id === activeId ? "mi-active" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpen(conversation)}
                    className="mi-focus min-w-0 flex-1 rounded-xl px-3 py-2 text-left"
                  >
                    <div className="mi-fg truncate text-sm font-medium">
                      {conversation.title}
                    </div>
                    <div className="mi-muted text-xs">
                      {new Date(conversation.updatedAt).toLocaleDateString(
                        t.locale,
                        { day: "numeric", month: "short" }
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(conversation.id)}
                    aria-label={`${t.deleteChat}: ${conversation.title}`}
                    className="mi-muted mi-bg-hover mi-focus mr-1 rounded-lg p-2"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>

        <div className="mi-bd space-y-2 border-t p-3">
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="mi-muted mi-bg-hover mi-focus w-full rounded-lg px-3 py-2 text-left text-sm"
            >
              {t.clearAll}
            </button>
          )}
          <p className="mi-muted px-3 text-xs">{t.historyNote}</p>
        </div>
      </aside>
    </div>
  );
}

//MAIN
export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<Theme>("light");

  const [history, setHistory] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sessionRef = useRef(0);

  const t = STRINGS[language];

  //Load saved preferences and history (browser only)
  useEffect(() => {
    try {
      const savedLanguage = localStorage.getItem(STORAGE_KEYS.language);
      if (savedLanguage === "en" || savedLanguage === "it") {
        setLanguage(savedLanguage);
      } else if (navigator.language?.toLowerCase().startsWith("it")) {
        setLanguage("it");
      }

      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
      } else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
        setTheme("dark");
      }

      const savedHistory = localStorage.getItem(STORAGE_KEYS.history);
      if (savedHistory) {
        const parsed: unknown = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          setHistory(parsed.filter(isConversation));
        }
      }
    } catch {
      // storage unavailable or corrupted; start fresh
    }

    setHydrated(true);
  }, []);

  //keep preferences
  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.lang = language;
    try {
      localStorage.setItem(STORAGE_KEYS.language, language);
    } catch {
      // ignore
    }
  }, [language, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore
    }
  }, [theme, hydrated]);

  // keep history
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // storage full or unavailable; ignore
    }
  }, [history, hydrated]);

  // keep active convo as it grows
  useEffect(() => {
    if (!activeId || messages.length === 0) return;

    setHistory((previous) => {
      const existing = previous.find(
        (conversation) => conversation.id === activeId
      );

      // Opening a saved chat should not re-order or rewrite it.
      if (existing && existing.messages.length === messages.length) {
        return previous;
      }

      const firstQuestion =
        messages.find((message) => message.role === "user")?.content ?? "";

      const updated: Conversation = {
        id: activeId,
        title: firstQuestion.slice(0, 60) || "Chat",
        updatedAt: Date.now(),
        messages,
      };

      return [
        updated,
        ...previous.filter((conversation) => conversation.id !== activeId),
      ].slice(0, MAX_CONVERSATIONS);
    });
  }, [messages, activeId]);

  // scroll and text area
  useEffect(() => {
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    bottomRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isLoading]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;

    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [input]);

  // chat options
  function resetChat() {
    sessionRef.current += 1;
    setMessages([]);
    setActiveId(null);
    setInput("");
    setIsLoading(false);
    setHistoryOpen(false);
    textareaRef.current?.focus();
  }

  function openConversation(conversation: Conversation) {
    sessionRef.current += 1;
    setMessages(conversation.messages);
    setActiveId(conversation.id);
    setInput("");
    setIsLoading(false);
    setHistoryOpen(false);
  }

  function deleteConversation(id: string) {
    setHistory((previous) =>
      previous.filter((conversation) => conversation.id !== id)
    );
    if (id === activeId) resetChat();
  }

  function clearHistory() {
    setHistory([]);
    resetChat();
  }

  async function sendMessage(override?: string) {
    const question = (override ?? input).trim();

    if (!question || isLoading) return;

    const session = sessionRef.current;
    const sessionId = activeId ?? newId();
    if (!activeId) setActiveId(sessionId);

    const recentHistory = messages
      .slice(-MAX_HISTORY_TURNS_SENT)
      .map(({ role, content }) => ({ role, content }));

    setMessages((current) => [...current, { role: "user", content: question }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        // `language`, `sessionId`, and `history` for n8n
        body: JSON.stringify({
          question,
          language,
          sessionId,
          history: recentHistory,
        }),
      });

      const responseText = await response.text();

      if (!response.ok) {
        console.error("Chat API error:", {
          status: response.status,
          body: responseText,
        });

        throw new Error(
          `Chat API failed (${response.status}): ${responseText}`
        );
      }

      let rawData: unknown;

      try {
        rawData = JSON.parse(responseText);
      } catch {
        throw new Error("The API returned invalid JSON.");
      }

      const data = normalizeResponse(rawData);

      if (session !== sessionRef.current) return;

      if (data.status === "out_of_scope") {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: data.answer || t.outOfScope,
            status: "out_of_scope",
            sources: [],
          },
        ]);

        return;
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.answer || t.noAnswer,
          sources: data.sources || [],
          status: data.status,
        },
      ]);
    } catch (error) {
      console.error("Chat error:", error);

      if (session !== sessionRef.current) return;

      setMessages((current) => [
        ...current,
        { role: "assistant", content: t.error },
      ]);
    } finally {
      if (session === sessionRef.current) {
        setIsLoading(false);
        textareaRef.current?.focus();
      }
    }
  }

  const isEmpty = messages.length === 0;
  const isDark = theme === "dark";

  return (
    <div className="mi-root flex h-dvh flex-col" data-theme={theme}>
      <style>{THEME_CSS}</style>

      {/* Header */}
      <header className="mi-bg mi-bd z-10 shrink-0 border-b">
        <div className="mi-tricolor" aria-hidden="true" />

        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="mi-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
            >
              MI
            </div>

            <div className="min-w-0">
              <h1 className="mi-fg truncate text-base font-semibold">
                Machines Italia
              </h1>
              <p className="mi-muted hidden truncate text-xs sm:block">
                {t.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <LanguageSwitch
              language={language}
              onChange={setLanguage}
              label={t.language}
            />

            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label={isDark ? t.switchToLight : t.switchToDark}
              title={isDark ? t.switchToLight : t.switchToDark}
              className="mi-fg mi-bd mi-bg-hover mi-focus flex h-8 w-8 items-center justify-center rounded-lg border"
            >
              {isDark ? (
                <Sun aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Moon aria-hidden="true" className="h-4 w-4" />
              )}
            </button>

            {!isEmpty && (
              <button
                type="button"
                onClick={resetChat}
                aria-label={t.newChat}
                title={t.newChat}
                className="mi-fg mi-bd mi-bg-hover mi-focus flex h-8 w-8 items-center justify-center rounded-lg border"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label={t.history}
              title={t.history}
              aria-haspopup="dialog"
              className="mi-fg mi-bd mi-bg-hover mi-focus flex h-8 w-8 items-center justify-center rounded-lg border"
            >
              <History aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Messages */}
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 sm:px-6">
        {isEmpty ? (
          <SuggestedQuestions
            t={t}
            onSelect={(question) => sendMessage(question)}
            disabled={isLoading}
          />
        ) : (
          <div
            className="mx-auto flex w-full max-w-3xl flex-col gap-7 py-8"
            aria-live="polite"
          >
            {messages.map((message, index) => (
              <div key={index} className="w-full">
                {message.role === "user" ? (
                  <div className="flex justify-end">
                    <div className="mi-user max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md px-4 py-3 text-sm leading-6 shadow-sm">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <Avatar />

                    <div className="min-w-0 max-w-full flex-1">
                      <div className="mi-surface mi-bd rounded-2xl rounded-tl-md border px-5 py-4">
                        <AnswerContent content={message.content} />
                        <Sources sources={message.sources || []} t={t} />
                      </div>

                      <div className="mt-1.5 flex items-center pl-1">
                        <CopyButton text={message.content} t={t} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-3" role="status">
                <Avatar />

                <div className="mi-muted flex items-center gap-2 text-sm">
                  <div className="flex gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--mi-accent)]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--mi-accent)] [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--mi-accent)] [animation-delay:300ms]" />
                  </div>
                  <span>{t.searching}</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </main>

      {/* Input */}
      <footer className="mi-bg mi-bd shrink-0 border-t px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="mx-auto max-w-3xl">
          <div className="mi-surface mi-bd flex items-end gap-2 rounded-2xl border p-1.5 transition focus-within:border-[var(--mi-accent)]">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              disabled={isLoading}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={t.placeholder}
              aria-label={t.yourQuestion}
              className="mi-fg max-h-40 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-6 outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />

            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!input.trim() || isLoading}
              aria-label={t.send}
              className="mi-btn mi-focus flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
          </div>

          <p className="mi-muted mt-2 text-center text-xs">{t.footer}</p>
        </div>
      </footer>

      {historyOpen && (
        <HistoryDrawer
          t={t}
          history={history}
          activeId={activeId}
          onClose={() => setHistoryOpen(false)}
          onOpen={openConversation}
          onDelete={deleteConversation}
          onClear={clearHistory}
          onNew={resetChat}
        />
      )}
    </div>
  );
}
