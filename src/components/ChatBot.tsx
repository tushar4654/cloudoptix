// CloudOptix ChatBot - v3 enhanced with platform knowledge
"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  X, Send, Loader2, Sparkles,
  History, Plus, Trash2, ChevronDown, BookOpen, Copy, Check,
  ExternalLink, MessageSquare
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
  { label: "💰 Top cost drivers", prompt: "What are my top 5 most expensive cloud services and how can I optimize them?" },
  { label: "📉 Find savings", prompt: "Analyze my cloud spend and suggest the top 3 ways to reduce costs immediately" },
  { label: "📊 Spend breakdown", prompt: "Give me a breakdown of my spending by cloud provider" },
  { label: "⚡ Quick wins", prompt: "What are the lowest-effort, highest-impact optimizations I can make today?" },
  { label: "🧭 Guide me", prompt: "What features does CloudOptix have and where should I look to find cost savings?" },
];

// Platform knowledge for guiding users
const PLATFORM_CONTEXT = `
You also serve as a navigation guide for the CloudOptix platform. When users ask about features or where to find things, guide them to the correct pages:

PLATFORM PAGES:
- **Dashboard** (/) — Overview of total cloud spend, potential savings, spending trends chart, cloud spend distribution by provider
- **Recommendations** (/recommendations) — AI-generated cost optimization suggestions with savings estimates, effort ratings, and implementation steps
- **Codebase Analysis** (/codebase) — Scan repositories for serverless candidates, container-ready services, and cloud lock-in detection
- **Services** (/services) — Detailed per-service cost breakdown with real-time tracking and month-end projections
- **Resources** (/resources) — Full resource inventory with CPU/memory utilization, cost attribution, and status tracking
- **Kubernetes** (/kubernetes) — Namespace-level cost tracking for EKS, GKE, and AKS clusters
- **Commitments** (/commitments) — Track Reserved Instances and Savings Plans with coverage and utilization metrics
- **Budgets & Alerts** (/budgets) — Set spending limits, alert thresholds, and forecasted spend projections
- **Settings** (/settings) — Account settings and preferences
- **Connect Account** (/onboarding) — Add new AWS, GCP, or Azure cloud accounts

When users ask navigational questions like "where can I see my costs?" or "how do I check recommendations?", provide the page name and URL path.
`;

export function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "👋 Hi! I'm **CloudOptix AI**, your intelligent cloud cost advisor.\n\nI can help you with:\n- 💰 **Analyzing** your cloud costs and spending\n- 📉 **Finding** optimization opportunities\n- 🧭 **Navigating** the platform — just ask where to find anything!\n\nWhat would you like to know?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showCitations, setShowCitations] = useState(false);
  const [activeCitations, setActiveCitations] = useState<Citation[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [kbDocCount, setKbDocCount] = useState(0);
  const [activeModel, setActiveModel] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<(() => void) | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, isLoading, scrollToBottom]);

  // Auto-open on first visit
  useEffect(() => {
    const hasVisited = localStorage.getItem("cloudoptix-chatbot-visited");
    if (!hasVisited) {
      const timer = setTimeout(() => {
        setIsOpen(true);
        localStorage.setItem("cloudoptix-chatbot-visited", "true");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, []);

  // Fetch KB stats on mount
  useEffect(() => {
    chatApi.getStatus().then(res => {
      const data = res.data as any;
      if (data?.knowledgeBase?.totalDocuments) {
        setKbDocCount(data.knowledgeBase.totalDocuments);
      }
      if (data?.modelRouter?.activeProvider) {
        setActiveModel(data.modelRouter.activeProvider);
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (showHistory) {
      chatApi.getConversations().then(res => {
        if (res.data?.conversations) setConversations(res.data.conversations);
      });
    }
  }, [showHistory]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  const handleSend = async (overrideMessage?: string) => {
    const msg = overrideMessage || input.trim();
    if (!msg) return;

    const userMsg: Message = { id: Date.now().toString(), role: "user", content: msg };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setActiveCitations([]);
    setShowCitations(false);

    const history = messages.filter(m => m.id !== "welcome").map(m => ({ role: m.role, content: m.content }));
    const assistantId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: assistantId, role: "assistant", content: "", isStreaming: true }]);

    const abort = chatApi.streamMessage(msg, history, conversationId, {
      onToken: (token) => {
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: m.content + token } : m));
      },
      onCitations: (citations) => {
        setActiveCitations(citations);
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, citations } : m));
      },
      onDone: (newConversationId) => {
        if (newConversationId) setConversationId(newConversationId);
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, isStreaming: false } : m));
        setIsLoading(false);
        abortRef.current = null;
      },
      onError: (error) => {
        setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, content: "Sorry, I encountered an error. Please try again.", isStreaming: false } : m));
        setIsLoading(false);
        abortRef.current = null;
      },
    });
    abortRef.current = abort;
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const loadConversation = async (convId: string) => {
    const res = await chatApi.getConversation(convId);
    if (res.data?.conversation) {
      const conv = res.data.conversation;
      setConversationId(conv._id);
      setMessages(conv.messages.map((m: any, i: number) => ({ id: `loaded-${i}`, role: m.role, content: m.content, citations: m.citations })));
      setShowHistory(false);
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
    setMessages([{
      id: "welcome", role: "assistant",
      content: "👋 Hi! I'm **CloudOptix AI**, your intelligent cloud cost advisor.\n\nI can help you with:\n- 💰 **Analyzing** your cloud costs and spending\n- 📉 **Finding** optimization opportunities\n- 🧭 **Navigating** the platform — just ask where to find anything!\n\nWhat would you like to know?",
    }]);
    setActiveCitations([]);
    setShowHistory(false);
  };

  const copyMessage = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderInline = (text: string): React.ReactNode => {
    const parts = text.split(/(\*\*.*?\*\*|`[^`]+`|\$[\d,]+\.?\d*\/?\w*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**'))
        return <strong key={i} style={{ color: 'var(--primary)', fontWeight: 600 }}>{part.slice(2, -2)}</strong>;
      if (part.startsWith('`') && part.endsWith('`'))
        return <code key={i} style={{ background: 'var(--surface)', color: 'var(--chart-1)', padding: '1px 6px', borderRadius: 4, fontSize: '0.75rem', fontFamily: 'monospace' }}>{part.slice(1, -1)}</code>;
      if (part.match(/^\$[\d,]+\.?\d*\/?\w*/))
        return <span key={i} style={{ color: 'var(--success)', fontWeight: 600 }}>{part}</span>;
      return part;
    });
  };

  const renderMarkdown = (content: string) => {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let listItems: string[] = [];
    let inCodeBlock = false;
    let codeContent = '';

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${elements.length}`} style={{ listStyle: 'disc', paddingLeft: 20, margin: '8px 0' }}>
            {listItems.map((item, i) => (
              <li key={i} style={{ color: 'var(--foreground-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>{renderInline(item)}</li>
            ))}
          </ul>
        );
        listItems = [];
      }
    };

    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          elements.push(
            <pre key={`code-${elements.length}`} style={{ background: 'var(--background)', border: '1px solid var(--glass-border)', borderRadius: 8, padding: 12, margin: '8px 0', overflowX: 'auto' }}>
              <code style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--foreground-secondary)' }}>{codeContent.trim()}</code>
            </pre>
          );
          codeContent = '';
          inCodeBlock = false;
        } else { flushList(); inCodeBlock = true; }
        continue;
      }
      if (inCodeBlock) { codeContent += line + '\n'; continue; }

      if (line.startsWith('### ')) { flushList(); elements.push(<h4 key={`h-${elements.length}`} style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--foreground)', margin: '12px 0 4px' }}>{renderInline(line.slice(4))}</h4>); }
      else if (line.startsWith('## ')) { flushList(); elements.push(<h3 key={`h-${elements.length}`} style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--foreground)', margin: '12px 0 4px' }}>{renderInline(line.slice(3))}</h3>); }
      else if (line.match(/^[-*•]\s/)) listItems.push(line.replace(/^[-*•]\s/, ''));
      else if (line.match(/^\d+\.\s/)) listItems.push(line);
      else if (line.startsWith('|')) {
        flushList();
        elements.push(<div key={`t-${elements.length}`} style={{ fontSize: '0.7rem', fontFamily: 'monospace', color: 'var(--foreground-muted)', lineHeight: 1.6 }}>{line}</div>);
      }
      else if (line.trim() === '') flushList();
      else { flushList(); elements.push(<p key={`p-${elements.length}`} style={{ fontSize: '0.875rem', lineHeight: 1.6, color: 'var(--foreground-secondary)', margin: '4px 0' }}>{renderInline(line)}</p>); }
    }
    flushList();
    return <>{elements}</>;
  };

  const hasUserMessages = messages.some(m => m.role === "user");

  return (
    <>
      {/* Floating Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: 'var(--gradient-primary)',
          border: 'none',
          cursor: 'pointer',
          zIndex: 9999,
          display: isOpen ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 20px rgba(13, 148, 136, 0.4)',
          transition: 'transform 0.2s, box-shadow 0.2s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)';
          e.currentTarget.style.boxShadow = '0 6px 24px rgba(13, 148, 136, 0.5)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = '0 4px 20px rgba(13, 148, 136, 0.4)';
        }}
      >
        <Sparkles style={{ width: 24, height: 24, color: 'white' }} />
        <span style={{
          position: 'absolute',
          top: -2,
          right: -2,
          width: 12,
          height: 12,
          background: 'var(--success)',
          borderRadius: '50%',
          border: '2px solid var(--background)',
          animation: 'pulse 2s infinite',
        }} />
      </button>

      {/* Chat Panel */}
      <div style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        width: 420,
        height: 650,
        maxHeight: '85vh',
        display: isOpen ? 'flex' : 'none',
        flexDirection: 'column',
        background: 'var(--card)',
        border: '1px solid var(--glass-border)',
        borderRadius: 16,
        boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
        zIndex: 10000,
        overflow: 'hidden',
        backdropFilter: 'blur(20px)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: '1px solid var(--glass-border)',
          background: 'var(--surface)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              position: 'relative',
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--primary-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(13, 148, 136, 0.2)',
            }}>
              <Sparkles style={{ width: 20, height: 20, color: 'var(--primary)' }} />
              <span style={{
                position: 'absolute',
                bottom: -2,
                right: -2,
                width: 10,
                height: 10,
                background: 'var(--success)',
                borderRadius: '50%',
                border: '2px solid var(--card)',
              }} />
            </div>
            <div>
              <h3 style={{ fontWeight: 600, color: 'var(--foreground)', fontSize: '0.875rem', margin: 0 }}>CloudOptix AI</h3>
              <p style={{ fontSize: '0.625rem', color: 'var(--foreground-muted)', display: 'flex', alignItems: 'center', gap: 4, margin: 0 }}>
                <BookOpen style={{ width: 12, height: 12 }} /> RAG-Enhanced • {kbDocCount || '...'} knowledge docs
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Link href="/chat" style={{ padding: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)', borderRadius: 8, display: 'flex' }} title="Open full chat">
              <ExternalLink style={{ width: 16, height: 16 }} />
            </Link>
            <button onClick={() => setShowHistory(!showHistory)} style={{ padding: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)', borderRadius: 8 }} title="History">
              <History style={{ width: 16, height: 16 }} />
            </button>
            <button onClick={startNewConversation} style={{ padding: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)', borderRadius: 8 }} title="New chat">
              <Plus style={{ width: 16, height: 16 }} />
            </button>
            <button onClick={() => setIsOpen(false)} style={{ padding: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)', borderRadius: 8 }}>
              <X style={{ width: 16, height: 16 }} />
            </button>
          </div>
        </div>

        {/* History Panel */}
        {showHistory && (
          <div style={{
            position: 'absolute',
            inset: 0,
            top: 52,
            background: 'var(--card)',
            zIndex: 10,
            display: 'flex',
            flexDirection: 'column',
          }}>
            <div style={{ padding: 12, borderBottom: '1px solid var(--glass-border)' }}>
              <h4 style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--foreground)', margin: 0 }}>Conversation History</h4>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
              {conversations.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--foreground-muted)', fontSize: '0.875rem', paddingTop: 40 }}>No conversations yet</p>
              ) : (
                conversations.map(conv => (
                  <button
                    key={conv.id}
                    onClick={() => loadConversation(conv.id)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 12,
                      border: conversationId === conv.id ? '1px solid rgba(13,148,136,0.2)' : '1px solid transparent',
                      background: conversationId === conv.id ? 'var(--primary-subtle)' : 'transparent',
                      cursor: 'pointer',
                      marginBottom: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '80%' }}>{conv.title}</span>
                      <button onClick={(e) => deleteConversation(conv.id, e)} style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.5, padding: 4, color: 'var(--foreground-muted)' }}>
                        <Trash2 style={{ width: 12, height: 12 }} />
                      </button>
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--foreground-muted)', margin: '4px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conv.lastMessage}</p>
                  </button>
                ))
              )}
            </div>
            <div style={{ padding: 8, borderTop: '1px solid var(--glass-border)' }}>
              <button onClick={() => setShowHistory(false)} style={{ width: '100%', padding: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)', fontSize: '0.875rem' }}>
                Back to chat
              </button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
          {messages.map((msg) => (
            <div key={msg.id} style={{
              display: 'flex',
              gap: 12,
              marginBottom: 16,
              flexDirection: msg.role === "user" ? 'row-reverse' : 'row',
            }}>
              {msg.role === "assistant" && (
                <div style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: 'var(--primary-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  border: '1px solid rgba(13,148,136,0.1)',
                }}>
                  <Sparkles style={{ width: 14, height: 14, color: 'var(--primary)' }} />
                </div>
              )}
              <div style={{
                maxWidth: '82%',
                padding: msg.role === "user" ? '10px 16px' : '12px 16px',
                borderRadius: msg.role === "user" ? '16px 6px 16px 16px' : '6px 16px 16px 16px',
                background: msg.role === "user" ? 'var(--primary)' : 'var(--surface)',
                color: msg.role === "user" ? 'white' : 'var(--foreground)',
                border: msg.role === "user" ? 'none' : '1px solid var(--glass-border)',
                position: 'relative',
              }}>
                <div style={{ fontSize: '0.875rem', lineHeight: 1.6 }}>
                  {msg.role === "assistant" ? renderMarkdown(msg.content) : msg.content}
                  {msg.isStreaming && <span style={{ display: 'inline-block', width: 6, height: 16, background: 'var(--primary)', animation: 'pulse 1s infinite', marginLeft: 2, marginBottom: -2, borderRadius: 2 }} />}
                </div>

                {msg.role === "assistant" && msg.content && !msg.isStreaming && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                    <button onClick={() => copyMessage(msg.id, msg.content)} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.675rem', color: 'var(--foreground-muted)' }}>
                      {copiedId === msg.id ? <Check style={{ width: 12, height: 12, color: 'var(--success)' }} /> : <Copy style={{ width: 12, height: 12 }} />}
                      {copiedId === msg.id ? "Copied" : "Copy"}
                    </button>
                    {msg.citations && msg.citations.length > 0 && (
                      <button onClick={() => { setActiveCitations(msg.citations || []); setShowCitations(!showCitations); }} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.675rem', color: 'var(--primary)' }}>
                        <BookOpen style={{ width: 12, height: 12 }} />
                        {msg.citations.length} source{msg.citations.length > 1 ? 's' : ''}
                        <ChevronDown style={{ width: 12, height: 12, transform: showCitations ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && messages[messages.length - 1]?.role === "user" && (
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{
                width: 28, height: 28, borderRadius: 8, background: 'var(--primary-subtle)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Sparkles style={{ width: 14, height: 14, color: 'var(--primary)' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', background: 'var(--surface)', borderRadius: '6px 16px 16px 16px', border: '1px solid var(--glass-border)' }}>
                <Loader2 style={{ width: 14, height: 14, color: 'var(--primary)', animation: 'spin 1s linear infinite' }} />
                <span style={{ fontSize: '0.75rem', color: 'var(--foreground-muted)' }}>Searching knowledge base...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Citations drawer */}
        {showCitations && activeCitations.length > 0 && (
          <div style={{ borderTop: '1px solid var(--glass-border)', background: 'var(--surface)', padding: '8px 16px', maxHeight: 100, overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: '0.625rem', fontWeight: 600, color: 'var(--foreground-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sources</span>
              <button onClick={() => setShowCitations(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--foreground-muted)' }}>
                <X style={{ width: 12, height: 12 }} />
              </button>
            </div>
            {activeCitations.map((c, i) => (
              <div key={i} style={{ fontSize: '0.7rem', color: 'var(--foreground-secondary)', padding: '2px 0', display: 'flex', gap: 6 }}>
                <span style={{ color: 'var(--primary)', fontFamily: 'monospace', flexShrink: 0 }}>[{i + 1}]</span>
                <span>{c}</span>
              </div>
            ))}
          </div>
        )}

        {/* Suggested prompts */}
        {!hasUserMessages && (
          <div style={{ padding: '0 16px 8px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {SUGGESTED_PROMPTS.map((sp, i) => (
              <button
                key={i}
                onClick={() => handleSend(sp.prompt)}
                style={{
                  fontSize: '0.7rem',
                  padding: '6px 12px',
                  borderRadius: 20,
                  border: '1px solid rgba(13,148,136,0.2)',
                  background: 'transparent',
                  color: 'var(--primary)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary-subtle)'; e.currentTarget.style.borderColor = 'rgba(13,148,136,0.4)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(13,148,136,0.2)'; }}
              >
                {sp.label}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--glass-border)', background: 'var(--card)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="Ask about your cloud costs..."
              style={{
                flex: 1,
                background: 'var(--surface)',
                border: '1px solid var(--glass-border)',
                borderRadius: 12,
                padding: '10px 16px',
                fontSize: '0.875rem',
                color: 'var(--foreground)',
                resize: 'none',
                minHeight: 42,
                maxHeight: 120,
                outline: 'none',
                fontFamily: 'inherit',
              }}
              rows={1}
              disabled={isLoading}
            />
            <button
              onClick={() => handleSend()}
              disabled={!input.trim() || isLoading}
              style={{
                padding: 10,
                borderRadius: 12,
                background: 'var(--primary)',
                color: 'white',
                border: 'none',
                cursor: !input.trim() || isLoading ? 'not-allowed' : 'pointer',
                opacity: !input.trim() || isLoading ? 0.3 : 1,
                flexShrink: 0,
                transition: 'opacity 0.2s, transform 0.1s',
              }}
            >
              {isLoading ? <Loader2 style={{ width: 16, height: 16, animation: 'spin 1s linear infinite' }} /> : <Send style={{ width: 16, height: 16 }} />}
            </button>
          </div>
          <p style={{ fontSize: '0.5625rem', color: 'var(--foreground-muted)', textAlign: 'center', marginTop: 6, opacity: 0.4 }}>
            {activeModel ? `via ${activeModel}` : 'AI-powered'} • RAG-enhanced with {kbDocCount || '...'} knowledge docs
          </p>
        </div>
      </div>
    </>
  );
}
