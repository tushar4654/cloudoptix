/**
 * ModelRouter — Unified AI model routing service
 * 
 * Priority chain:
 * 1. NVIDIA NIM (free tier, OpenAI-compatible API)
 * 2. OpenRouter Free (smart router, picks best free model)
 * 3. OpenRouter Paid (fallback to gpt-4.1-mini)
 */

export interface ModelRequest {
  messages: Array<{ role: string; content: string }>;
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

export interface ModelResponse {
  content: string;
  model: string;
  provider: 'nvidia' | 'groq' | 'openrouter-free' | 'openrouter-paid';
}

interface ProviderConfig {
  name: string;
  provider: 'nvidia' | 'groq' | 'openrouter-free' | 'openrouter-paid';
  baseUrl: string;
  model: string;
  apiKey: string | undefined;
  headers: Record<string, string>;
}

// Track provider health
const providerHealth: Record<string, { failures: number; lastFailure: number }> = {};
const FAILURE_COOLDOWN_MS = 60_000; // 1 minute cooldown after failures
const MAX_FAILURES = 3;

function isProviderHealthy(name: string): boolean {
  const health = providerHealth[name];
  if (!health) return true;
  if (health.failures >= MAX_FAILURES) {
    // Check if cooldown has passed
    if (Date.now() - health.lastFailure > FAILURE_COOLDOWN_MS) {
      // Reset and try again
      providerHealth[name] = { failures: 0, lastFailure: 0 };
      return true;
    }
    return false;
  }
  return true;
}

function markProviderFailure(name: string): void {
  const health = providerHealth[name] || { failures: 0, lastFailure: 0 };
  health.failures++;
  health.lastFailure = Date.now();
  providerHealth[name] = health;
}

function markProviderSuccess(name: string): void {
  providerHealth[name] = { failures: 0, lastFailure: 0 };
}

function getProviders(): ProviderConfig[] {
  const providers: ProviderConfig[] = [];

  // 1. NVIDIA NIM (primary — free tier)
  if (process.env.NVIDIA_API_KEY) {
    providers.push({
      name: 'nvidia-nim',
      provider: 'nvidia',
      baseUrl: 'https://integrate.api.nvidia.com/v1/chat/completions',
      model: 'meta/llama-3.1-70b-instruct',
      apiKey: process.env.NVIDIA_API_KEY,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  // 2. Groq (ultra-fast inference, free tier)
  if (process.env.GROQ_API_KEY) {
    providers.push({
      name: 'groq',
      provider: 'groq',
      baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'llama-3.3-70b-versatile',
      apiKey: process.env.GROQ_API_KEY,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  // 3. OpenRouter Free (smart router)
  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      name: 'openrouter-free',
      provider: 'openrouter-free',
      baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'openrouter/auto',
      apiKey: process.env.OPENROUTER_API_KEY,
      headers: {
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://cloudoptix.io',
        'X-Title': 'CloudOptix',
      },
    });
  }

  // 4. OpenRouter Paid (last resort)
  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      name: 'openrouter-paid',
      provider: 'openrouter-paid',
      baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'openai/gpt-4.1-mini',
      apiKey: process.env.OPENROUTER_API_KEY,
      headers: {
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://cloudoptix.io',
        'X-Title': 'CloudOptix',
      },
    });
  }

  return providers;
}

/**
 * Non-streaming completion with automatic failover
 */
export async function completeChat(request: ModelRequest): Promise<ModelResponse> {
  const providers = getProviders();
  
  for (const provider of providers) {
    if (!isProviderHealthy(provider.name)) {
      console.log(`[ModelRouter] Skipping ${provider.name} (unhealthy)`);
      continue;
    }

    try {
      console.log(`[ModelRouter] Trying ${provider.name} (${provider.model})`);

      const response = await fetch(provider.baseUrl, {
        method: 'POST',
        headers: {
          ...provider.headers,
          'Authorization': `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages: request.messages,
          max_tokens: request.maxTokens || 2048,
          temperature: request.temperature || 0.7,
          stream: false,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error(`[ModelRouter] ${provider.name} error (${response.status}):`, errorBody);
        markProviderFailure(provider.name);
        continue;
      }

      const data: any = await response.json();
      let content = data.choices?.[0]?.message?.content || '';
      content = content.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '').trim();

      if (!content) {
        console.error(`[ModelRouter] ${provider.name} returned empty content`);
        markProviderFailure(provider.name);
        continue;
      }

      markProviderSuccess(provider.name);
      console.log(`[ModelRouter] ✓ ${provider.name} responded successfully`);

      return {
        content,
        model: data.model || provider.model,
        provider: provider.provider,
      };
    } catch (error) {
      console.error(`[ModelRouter] ${provider.name} failed:`, error);
      markProviderFailure(provider.name);
    }
  }

  throw new Error('All AI providers failed. Please try again later.');
}

/**
 * Streaming completion with automatic failover
 * Returns a ReadableStream-like interface
 */
export async function streamChat(
  request: ModelRequest,
  callbacks: {
    onToken: (token: string) => void;
    onDone: (fullResponse: string, model: string, provider: string) => void;
    onError: (error: string) => void;
  }
): Promise<void> {
  const providers = getProviders();

  for (const provider of providers) {
    if (!isProviderHealthy(provider.name)) {
      console.log(`[ModelRouter] Skipping ${provider.name} (unhealthy)`);
      continue;
    }

    try {
      console.log(`[ModelRouter] Streaming via ${provider.name} (${provider.model})`);

      const response = await fetch(provider.baseUrl, {
        method: 'POST',
        headers: {
          ...provider.headers,
          'Authorization': `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages: request.messages,
          max_tokens: request.maxTokens || 2048,
          temperature: request.temperature || 0.7,
          stream: true,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error(`[ModelRouter] ${provider.name} stream error (${response.status}):`, errorBody);
        markProviderFailure(provider.name);
        continue;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        markProviderFailure(provider.name);
        continue;
      }

      markProviderSuccess(provider.name);
      let fullResponse = '';
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]') continue;

            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) {
                const cleaned = content.replace(/<reasoning>[\s\S]*?<\/reasoning>/g, '');
                if (cleaned) {
                  fullResponse += cleaned;
                  callbacks.onToken(cleaned);
                }
              }
            } catch {
              // Skip malformed JSON
            }
          }
        }
      }

      callbacks.onDone(fullResponse, provider.model, provider.provider);
      return;
    } catch (error) {
      console.error(`[ModelRouter] ${provider.name} stream failed:`, error);
      markProviderFailure(provider.name);
    }
  }

  callbacks.onError('All AI providers failed. Please try again later.');
}

/**
 * Get current model router status
 */
export function getModelRouterStatus(): {
  providers: Array<{ name: string; model: string; healthy: boolean; provider: string }>;
  activeProvider: string;
} {
  const providers = getProviders();
  const status = providers.map(p => ({
    name: p.name,
    model: p.model,
    healthy: isProviderHealthy(p.name),
    provider: p.provider,
  }));

  const activeProvider = status.find(p => p.healthy)?.name || 'none';

  return { providers: status, activeProvider };
}
