"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Send, Bot, Loader2, Sparkles, History, Plus, Trash2,
  ChevronDown, BookOpen, Copy, Check, ArrowLeft, MoreVertical,
  Zap, DollarSign, TrendingDown
} from "lucide-react";
import { chatApi } from "@/lib/api";
import Link from "next/link";

type Citation = string;

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
};

type ConversationSummary = {
  id: string;
  title: string;
  messageCount: number;
  lastMessage: string;
  updatedAt: string;
};

const SUGGESTED_PROMPTS = [
  { icon: <DollarSign className="w-4 h-4" />, label: "Analyze my spending", prompt: "What are my top 5 most expensive cloud services and how can I optimize them?" },
  { icon: <TrendingDown className="w-4 h-4" />, label: "Find savings opportunities", prompt: "Analyze my cloud spend and suggest the top 3 ways to reduce costs immediately" },
  { icon: <Zap className="w-4 h-4" />, label: "Quick wins", prompt: "What are the lowest-effort, highest-impact optimizations I can make today?" },
  { icon: <BookOpen className="w-4 h-4" />, label: "Reserved instance analysis", prompt: "Which services should I buy reserved instances for based on my usage patterns?" },
];

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showSidebar, setShowSidebar] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCitations, setShowCitations] = useState<string | null>(null);
  const [kbDocCount, setKbDocCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<(() => void) | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Load conversations and KB status
  useEffect(() => {
    chatApi.getConversations().then(res => {
      if (res.data?.conversations) {
        setConversations(res.data.conversations);
      }
    });
    chatApi.getStatus().then(res => {
      if (res.data?.knowledgeBase?.totalDocuments) {
        setKbDocCount(res.data.knowledgeBase.totalDocuments);
      }
    });
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 150) + "px";
    }
  }, [input]);

  const handleSend = async (overrideMessage?: string) => {
    const msg = overrideMessage || input.trim();
    if (!msg) return;

    const userMsg: Message = { id: Date.now().toString(), role: "user", content: msg };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    const history = messages.map(m => ({ role: m.role, content: m.content }));
    const assistantId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: assistantId, role: "assistant", content: "", isStreaming: true }]);

    const abort = chatApi.streamMessage(msg, history, conversationId, {
      onToken: (token) => {
        setMessages(prev => prev.map(m =>
          m.id === assistantId ? { ...m, content: m.content + token } : m
        ));
      },
      onCitations: (citations) => {
        setMessages(prev => prev.map(m =>
          m.id === assistantId ? { ...m, citations } : m
        ));
      },
      onDone: (newConversationId) => {
        if (newConversationId) {
          setConversationId(newConversationId);
          // Refresh conversation list
          chatApi.getConversations().then(res => {
            if (res.data?.conversations) setConversations(res.data.conversations);
          });
        }
        setMessages(prev => prev.map(m =>
          m.id === assistantId ? { ...m, isStreaming: false } : m
        ));
        setIsLoading(false);
        abortRef.current = null;
      },
      onError: (error) => {
        setMessages(prev => prev.map(m =>
          m.id === assistantId ? { ...m, content: `Error: ${error}`, isStreaming: false } : m
        ));
        setIsLoading(false);
      },
    });
    abortRef.current = abort;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const loadConversation = async (convId: string) => {
    const res = await chatApi.getConversation(convId);
    if (res.data?.conversation) {
      const conv = res.data.conversation;
      setConversationId(conv._id);
      setMessages(conv.messages.map((m, i) => ({
        id: `loaded-${i}`, role: m.role, content: m.content, citations: m.citations,
      })));
    }
  };

  const deleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await chatApi.deleteConversation(convId);
    setConversations(prev => prev.filter(c => c.id !== convId));
    if (conversationId === convId) startNewConversation();
  };

  const startNewConversation = () => {
    setConversationId(undefined);
    setMessages([]);
  };

  const copyMessage = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Markdown rendering
  const renderMarkdown = (content: string) => {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let listItems: string[] = [];
    let inCodeBlock = false;
    let codeContent = '';

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${elements.length}`} className="list-disc list-inside space-y-1 my-2">
            {listItems.map((item, i) => (
              <li key={i} className="text-[var(--foreground-secondary)] text-sm">{renderInline(item)}</li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    const renderInline = (text: string): React.ReactNode => {
      const parts = text.split(/(\*\*.*?\*\*|`[^`]+`|\$[\d,]+\.?\d*\/?\w*)/g);
      return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**'))
          return <strong key={i} className="text-[var(--primary)] font-semibold">{part.slice(2, -2)}</strong>;
        if (part.startsWith('`') && part.endsWith('`'))
          return <code key={i} className="bg-[var(--surface)] text-[var(--chart-1)] px-1.5 py-0.5 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
        if (part.match(/^\$[\d,]+\.?\d*\/?\w*/))
          return <span key={i} className="text-[var(--success)] font-semibold">{part}</span>;
        return part;
      });
    };

    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          elements.push(
            <pre key={`code-${elements.length}`} className="bg-[var(--background)] border border-[var(--glass-border)] rounded-lg p-3 my-2 overflow-x-auto">
              <code className="text-xs font-mono text-[var(--foreground-secondary)]">{codeContent.trim()}</code>
            </pre>
          );
          codeContent = '';
          inCodeBlock = false;
        } else { flushList(); inCodeBlock = true; }
        continue;
      }
      if (inCodeBlock) { codeContent += line + '\n'; continue; }

      if (line.startsWith('#### ')) { flushList(); elements.push(<h5 key={`h-${elements.length}`} className="text-sm font-bold text-[var(--foreground)] mt-3 mb-1">{renderInline(line.slice(5))}</h5>); }
      else if (line.startsWith('### ')) { flushList(); elements.push(<h4 key={`h-${elements.length}`} className="text-sm font-bold text-[var(--foreground)] mt-3 mb-1">{renderInline(line.slice(4))}</h4>); }
      else if (line.startsWith('## ')) { flushList(); elements.push(<h3 key={`h-${elements.length}`} className="text-base font-bold text-[var(--foreground)] mt-4 mb-1">{renderInline(line.slice(3))}</h3>); }
      else if (line.match(/^[-*•]\s/)) listItems.push(line.replace(/^[-*•]\s/, ''));
      else if (line.match(/^\d+\.\s/)) listItems.push(line);
      else if (line.startsWith('|')) {
        flushList();
        // Parse markdown table rows
        const cells = line.split('|').filter(c => c.trim() !== '');
        const isSeparator = cells.every(c => /^[\s-:]+$/.test(c));
        if (!isSeparator) {
          elements.push(
            <div key={`t-${elements.length}`} className="flex gap-0 text-xs font-mono overflow-x-auto">
              {cells.map((cell, ci) => (
                <div key={ci} className="flex-1 px-3 py-1.5 border border-[var(--glass-border)] text-[var(--foreground-secondary)] bg-[var(--surface)]/50 min-w-[80px]">
                  {renderInline(cell.trim())}
                </div>
              ))}
            </div>
          );
        }
      }
      else if (line.trim() === '') flushList();
      else { flushList(); elements.push(<p key={`p-${elements.length}`} className="text-sm leading-relaxed text-[var(--foreground-secondary)] my-1">{renderInline(line)}</p>); }
    }
    flushList();
    return <>{elements}</>;
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex h-[calc(100vh-2rem)] m-4 gap-0 rounded-2xl overflow-hidden border border-[var(--glass-border)] bg-[var(--card)]">
      {/* Sidebar - Conversation History */}
      {showSidebar && (
        <div className="w-72 border-r border-[var(--glass-border)] flex flex-col bg-[var(--surface)]/50">
          <div className="p-4 border-b border-[var(--glass-border)]">
            <button
              onClick={startNewConversation}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] font-medium text-sm transition-all border border-[var(--primary)]/20 hover:border-[var(--primary)]/40"
            >
              <Plus className="w-4 h-4" />
              New Chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.length === 0 ? (
              <div className="text-center py-12">
                <History className="w-8 h-8 text-[var(--foreground-muted)] mx-auto mb-3 opacity-40" />
                <p className="text-sm text-[var(--foreground-muted)]">No conversations yet</p>
                <p className="text-xs text-[var(--foreground-muted)] mt-1">Start a new chat above</p>
              </div>
            ) : (
              conversations.map(conv => (
                <button
                  key={conv.id}
                  onClick={() => loadConversation(conv.id)}
                  className={`w-full text-left p-3 rounded-xl transition-all group ${
                    conversationId === conv.id
                      ? "bg-[var(--primary)]/10 border border-[var(--primary)]/20"
                      : "hover:bg-[var(--surface-hover)] border border-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[var(--foreground)] truncate pr-2">{conv.title}</span>
                    <button
                      onClick={(e) => deleteConversation(conv.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[var(--foreground-muted)] hover:text-[var(--danger)] transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--foreground-muted)] mt-1 truncate">{conv.lastMessage}</p>
                  <p className="text-[10px] text-[var(--foreground-muted)]/50 mt-1">
                    {new Date(conv.updatedAt).toLocaleDateString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSidebar(!showSidebar)}
              className="p-2 rounded-lg hover:bg-[var(--surface)] text-[var(--foreground-muted)] transition-colors"
            >
              <History className="w-4 h-4" />
            </button>
            <div className="relative">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--primary)]/30 to-[var(--primary)]/10 flex items-center justify-center border border-[var(--primary)]/20">
                <Sparkles className="w-5 h-5 text-[var(--primary)]" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-[var(--success)] rounded-full border-2 border-[var(--card)]" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--foreground)]">CloudOptix AI</h2>
              <p className="text-xs text-[var(--foreground-muted)] flex items-center gap-1">
                <BookOpen className="w-3 h-3" /> RAG-Enhanced • GPT-4.1 • {kbDocCount || '...'} knowledge docs
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Link>
        </div>

        {/* Empty state / Messages */}
        <div className="flex-1 overflow-y-auto">
          {isEmpty ? (
            <div className="flex flex-col items-center justify-center h-full px-8">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[var(--primary)]/20 to-[var(--primary)]/5 flex items-center justify-center mb-6 border border-[var(--primary)]/10">
                <Sparkles className="w-8 h-8 text-[var(--primary)]" />
              </div>
              <h3 className="text-2xl font-bold text-[var(--foreground)] mb-2">How can I help you today?</h3>
              <p className="text-[var(--foreground-muted)] text-center max-w-md mb-8">
                I can analyze your cloud costs, find savings, compare pricing across providers, and recommend optimizations — all backed by a knowledge base of real cloud pricing data.
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-lg w-full">
                {SUGGESTED_PROMPTS.map((sp, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(sp.prompt)}
                    className="flex items-start gap-3 p-4 rounded-xl border border-[var(--glass-border)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)]/30 transition-all text-left group"
                  >
                    <div className="p-2 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] group-hover:bg-[var(--primary)]/20 transition-colors shrink-0">
                      {sp.icon}
                    </div>
                    <span className="text-sm text-[var(--foreground-secondary)]">{sp.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">
              {messages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                  {msg.role === "assistant" && (
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[var(--primary)]/20 to-[var(--primary)]/5 flex items-center justify-center shrink-0 border border-[var(--primary)]/10 mt-1">
                      <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                    </div>
                  )}
                  <div className={`group relative max-w-[80%] ${
                    msg.role === "user"
                      ? "bg-[var(--primary)] text-white rounded-2xl rounded-tr-md px-5 py-3"
                      : "text-[var(--foreground)]"
                  }`}>
                    <div className="text-sm leading-relaxed">
                      {msg.role === "assistant" ? renderMarkdown(msg.content) : msg.content}
                      {msg.isStreaming && <span className="inline-block w-1.5 h-5 bg-[var(--primary)] animate-pulse ml-0.5 -mb-1 rounded-sm" />}
                    </div>

                    {msg.role === "assistant" && msg.content && !msg.isStreaming && (
                      <div className="flex items-center gap-2 mt-3 pt-2 border-t border-[var(--glass-border)]">
                        <button
                          onClick={() => copyMessage(msg.id, msg.content)}
                          className="flex items-center gap-1 text-xs text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors"
                        >
                          {copiedId === msg.id ? <Check className="w-3 h-3 text-[var(--success)]" /> : <Copy className="w-3 h-3" />}
                          {copiedId === msg.id ? "Copied" : "Copy"}
                        </button>

                        {msg.citations && msg.citations.length > 0 && (
                          <button
                            onClick={() => setShowCitations(showCitations === msg.id ? null : msg.id)}
                            className="flex items-center gap-1 text-xs text-[var(--primary)]/70 hover:text-[var(--primary)] transition-colors"
                          >
                            <BookOpen className="w-3 h-3" />
                            {msg.citations.length} source{msg.citations.length > 1 ? 's' : ''}
                            <ChevronDown className={`w-3 h-3 transition-transform ${showCitations === msg.id ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>
                    )}

                    {showCitations === msg.id && msg.citations && (
                      <div className="mt-2 p-3 rounded-lg bg-[var(--surface)] border border-[var(--glass-border)]">
                        <p className="text-[10px] font-semibold text-[var(--foreground-muted)] uppercase tracking-wider mb-2">Knowledge Base Sources</p>
                        {msg.citations.map((c, i) => (
                          <div key={i} className="text-xs text-[var(--foreground-secondary)] py-1 flex items-start gap-2">
                            <span className="text-[var(--primary)]/50 font-mono shrink-0">[{i + 1}]</span>
                            <span>{c}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isLoading && messages[messages.length - 1]?.role === "user" && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[var(--primary)]/20 to-[var(--primary)]/5 flex items-center justify-center shrink-0 border border-[var(--primary)]/10">
                    <Sparkles className="w-4 h-4 text-[var(--primary)] animate-pulse" />
                  </div>
                  <div className="flex items-center gap-2 text-sm text-[var(--foreground-muted)]">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                    Searching knowledge base & analyzing your data...
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="px-6 py-4 border-t border-[var(--glass-border)]">
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-end gap-3">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Ask about your cloud costs, pricing, or optimization strategies..."
                className="flex-1 bg-[var(--surface)] border border-[var(--glass-border)] rounded-xl pl-4 pr-4 py-3 text-sm text-[var(--foreground)] placeholder-[var(--foreground-muted)]/60 focus:outline-none focus:border-[var(--primary)]/50 focus:ring-1 focus:ring-[var(--primary)]/30 resize-none min-h-[48px] max-h-[150px] transition-all"
                rows={1}
                disabled={isLoading}
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || isLoading}
                className="p-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary)]/90 text-white disabled:opacity-30 transition-all hover:scale-105 active:scale-95 shrink-0"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </button>
            </div>
            <p className="text-[10px] text-[var(--foreground-muted)]/40 text-center mt-2">
              Powered by GPT-4.1 • RAG-enhanced with cloud pricing knowledge base
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
