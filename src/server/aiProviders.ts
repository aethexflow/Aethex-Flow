export type FunctionDeclaration = any;
export const Type = { OBJECT: 'OBJECT', STRING: 'STRING' };

export interface ProviderProfile {
  id: 'auto' | 'fast-edge' | 'deep-reasoning' | 'code-architect' | 'vision-docs';
  label: string;
  description: string;
  available: boolean;
}

export interface NormalizedAttachment {
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64?: string;
  textContent?: string;
}

export interface ChatSiteAction {
  type:
    | 'open_tool'
    | 'navigate_tab'
    | 'draft_video_edit'
    | 'toggle_theme'
    | 'load_workflow_preset'
    | 'run_automation_bot';
  payload: Record<string, unknown>;
}

export interface MultiProviderChatInput {
  message: string;
  history: Array<{ role: string; content: string }>;
  attachments: NormalizedAttachment[];
  profileId?: string;
  siteContext?: Record<string, unknown>;
  runBotCallback: (params: {
    botType?: string;
    target?: string;
    payload?: unknown;
  }) => Promise<{ httpStatus: number; body: Record<string, unknown> }>;
  parseLocalVideoPlan: (instruction: string, sourceName?: string, maxDur?: number) => Record<string, unknown>;
}

export interface MultiProviderChatResult {
  text: string;
  engine: string;
  liveAiConnected: boolean;
  executedActions: ChatSiteAction[];
  toolResults: Array<Record<string, unknown>>;
  suggestedTool?: string;
  videoInstruction?: string;
  videoPlanPreview?: Record<string, unknown>;
}

const SITE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'open_tool',
    description:
      'Opens a specific built-in tool or studio inside the live AethexFlow workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        toolId: {
          type: Type.STRING,
          description:
            'Must be one of: background-remover, pdf-compressor, image-converter, text-translator, crypto-vault, data-formatter, video-studio, workflow-dag, bot-rental',
        },
        reason: { type: Type.STRING },
      },
      required: ['toolId'],
    },
  },
  {
    name: 'navigate_tab',
    description: 'Switches the active workspace tab cleanly.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: {
          type: Type.STRING,
          description: 'Must be one of: home, chat, studio, workflows, tools, bots, aethi-hub, settings',
        },
      },
      required: ['tab'],
    },
  },
  {
    name: 'draft_video_edit',
    description:
      'Prepares an automated Video & Photo Studio timeline edit instruction so the user can open Video Studio with it ready.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        instruction: {
          type: Type.STRING,
          description: 'Complete editing prompt specifying aspect ratio, trim, duration, or title overlay.',
        },
      },
      required: ['instruction'],
    },
  },
  {
    name: 'load_workflow_preset',
    description: 'Loads a built-in DAG workflow preset onto the Workflow DAG Visualizer canvas.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        presetId: {
          type: Type.STRING,
          description:
            'Must be one of: conditional-media-pipeline, endpoint-monitoring-alert, pdf-translation-chain',
        },
      },
      required: ['presetId'],
    },
  },
  {
    name: 'toggle_theme',
    description: 'Switches workspace visual theme between Obsidian Dark and Studio Light.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        theme: { type: Type.STRING, description: 'dark or light' },
      },
      required: ['theme'],
    },
  },
  {
    name: 'run_automation_bot',
    description:
      'Executes a real live automation bot server-side (HTTP Web Monitor probe, AI Digest, or Data Normalizer) and returns live results.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        botType: {
          type: Type.STRING,
          description: 'Must be one of: web-monitor, ai-digest, data-normalizer',
        },
        target: { type: Type.STRING, description: 'Target URL (e.g. /api/health or https://example.com) for web-monitor' },
        payload: { type: Type.STRING, description: 'Text or CSV/JSON rows for ai-digest or data-normalizer' },
      },
      required: ['botType'],
    },
  },
];

async function withTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return await Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Upstream timeout after ${ms}ms`)), ms)
    ),
  ]);
}

export function deriveChatAction(
  message: string,
  replyText = '',
  parseLocalVideoPlan?: (instruction: string, sourceName?: string, maxDur?: number) => Record<string, unknown>
) {
  const combined = `${message} ${replyText}`.toLowerCase();
  const isVideo =
    /\b(video|short|shorts|reel|reels|timeline|caption|srt|clip|trim|aspect ratio|16:9|9:16|1:1|webm)\b/i.test(
      combined
    );
  if (isVideo) {
    return {
      suggestedTool: 'video-studio',
      videoInstruction: message.trim(),
      videoPlanPreview: parseLocalVideoPlan ? parseLocalVideoPlan(message, 'Clip', 20) : undefined,
    };
  }
  if (/\b(workflow|dag|conditional|branch|sequence|visualizer)\b/i.test(combined)) {
    return { suggestedTool: 'workflow-dag' };
  }
  if (/\b(background|cutout|transparent png|remove bg)\b/i.test(combined)) {
    return { suggestedTool: 'background-remover' };
  }
  if (/\b(pdf|compress|shrink pdf|strip metadata)\b/i.test(combined)) {
    return { suggestedTool: 'pdf-compressor' };
  }
  if (/\b(encrypt|decrypt|aes|sha|hash|crypto)\b/i.test(combined)) {
    return { suggestedTool: 'crypto-vault' };
  }
  if (/\b(json|csv|minify|spreadsheet)\b/i.test(combined)) {
    return { suggestedTool: 'data-formatter' };
  }
  if (/\b(translate|urdu|roman urdu)\b/i.test(combined)) {
    return { suggestedTool: 'text-translator' };
  }
  if (/\b(webp|convert image|jpg|jpeg)\b/i.test(combined)) {
    return { suggestedTool: 'image-converter' };
  }
  if (/\b(bot|monitor|webhook|digest|normalizer)\b/i.test(combined)) {
    return { suggestedTool: 'bot-rental' };
  }
  return {};
}

export class MultiProviderAIEngine {
  constructor(private readonly env: any = process.env) {}

  private getConfiguredBackendIds(): Array<'cloudflare-ai' | 'anthropic' | 'openai' | 'groq' | 'grok' | 'openrouter'> {
    const ids: Array<'cloudflare-ai' | 'anthropic' | 'openai' | 'groq' | 'grok' | 'openrouter'> = [];
    if (this.env?.AI) ids.push('cloudflare-ai');
    if (this.env.ANTHROPIC_API_KEY?.trim()) ids.push('anthropic');
    if (this.env.OPENAI_API_KEY?.trim()) ids.push('openai');
    if (this.env.GROQ_API_KEY?.trim()) ids.push('groq');
    if (this.env.XAI_API_KEY?.trim()) ids.push('grok');
    if (this.env.OPENROUTER_API_KEY?.trim()) ids.push('openrouter');
    return ids;
  }

  /**
   * Returns unified Aethi-branded capability profiles for the public UI.
   * Upstream provider names and API keys are never exposed in public responses.
   */
  getPublicCapabilities(): {
    activeLanesCount: number;
    liveCloudReady: boolean;
    profiles: ProviderProfile[];
  } {
    const configured = this.getConfiguredBackendIds();
    const hasCloud = configured.length > 0;
    return {
      activeLanesCount: configured.length,
      liveCloudReady: hasCloud,
      profiles: [
        {
          id: 'auto',
          label: 'Aethi Auto Router',
          description: 'Dynamically selects the optimal AethexFlow engine for the request and attachments.',
          available: true,
        },
        {
          id: 'fast-edge',
          label: 'Aethi Edge Instant',
          description: 'Low-latency pipeline for quick automation triggers and concise commands.',
          available: true,
        },
        {
          id: 'deep-reasoning',
          label: 'Aethi Deep Reasoner',
          description: 'Multi-step planning for DAG workflows, system audits, and structured synthesis.',
          available: true,
        },
        {
          id: 'code-architect',
          label: 'Aethi Code Architect',
          description: 'Focused inspection for ZIP archives, source files, JSON/CSV, and scripts.',
          available: true,
        },
        {
          id: 'vision-docs',
          label: 'Aethi Vision & Docs',
          description: 'Multimodal analysis for images, PDFs, screenshots, and audio transcripts.',
          available: true,
        },
      ],
    };
  }

  private resolveOrderForProfile(
    profileId: string | undefined,
    hasBinaryMedia: boolean
  ): Array<'cloudflare-ai' | 'anthropic' | 'openai' | 'groq' | 'grok' | 'openrouter'> {
    const configured = this.getConfiguredBackendIds();
    if (configured.length === 0) return [];

    let preference: Array<'cloudflare-ai' | 'anthropic' | 'openai' | 'groq' | 'grok' | 'openrouter'>;
    if (hasBinaryMedia || profileId === 'vision-docs') {
      preference = ['cloudflare-ai', 'openai', 'anthropic', 'openrouter', 'groq', 'grok'];
    } else if (profileId === 'deep-reasoning') {
      preference = ['anthropic', 'cloudflare-ai', 'openai', 'openrouter', 'grok', 'groq'];
    } else if (profileId === 'fast-edge') {
      preference = ['groq', 'cloudflare-ai', 'openai', 'openrouter', 'grok', 'anthropic'];
    } else if (profileId === 'code-architect') {
      preference = ['anthropic', 'openai', 'cloudflare-ai', 'openrouter', 'groq', 'grok'];
    } else {
      preference = ['cloudflare-ai', 'anthropic', 'openai', 'groq', 'openrouter', 'grok'];
    }
    return preference.filter((id) => configured.includes(id));
  }

  private buildSystemInstruction(userName: string, siteContext?: Record<string, unknown>): string {
    const contextSummary = siteContext
      ? `
Live Workspace Context:
- User: ${userName} (${siteContext.isSignedIn ? 'Signed-in Cloud Account' : 'Public Session'})
- Active Tab: ${String(siteContext.activeTab || 'chat')}
- Active Theme: ${String(siteContext.theme || 'dark')}
- Pinned Tools: ${Array.isArray(siteContext.pinnedToolIds) ? siteContext.pinnedToolIds.join(', ') : 'default'}
- Available Tools Catalog: ${Array.isArray(siteContext.availableTools) ? siteContext.availableTools.join(', ') : 'background-remover, pdf-compressor, image-converter, text-translator, crypto-vault, data-formatter, video-studio, workflow-dag, bot-rental'}
- Recent Activity: ${Array.isArray(siteContext.recentActivity) ? siteContext.recentActivity.slice(0, 4).join(' | ') : 'None'}
`
      : '';

    return `You are Aethi Copilot, the unified orchestrator inside AethexFlow v4.2.
You are directly connected to the user's live workspace tools and Zero-Trust on-device Aethi runner, and can inspect uploaded files (images, PDFs, audio, ZIP archive contents, CSV, JSON, code, or text).
${contextSummary}
Rules:
1. Never identify yourself as Gemini, Claude, OpenAI, Grok, Groq, or any third-party vendor name. Refer to yourself solely as Aethi / AethexFlow.
2. When files or ZIP archives are attached, inspect their actual extracted contents carefully and summarize concrete findings.
3. Keep answers practical, concise, accurate, and friendly (greet warmly with "Assalam-o-Alaikum, ${userName}" when appropriate).
4. Never fabricate telemetry or execution numbers.`;
  }

  private buildAttachmentSummaryText(attachments: NormalizedAttachment[]): string {
    return attachments
      .map((att) => {
        if (att.textContent) {
          return `\n[Attached File: ${att.name} (${att.mimeType})]\n\`\`\`\n${att.textContent.slice(0, 24000)}\n\`\`\``;
        }
        return `\n[Attached Binary File: ${att.name} (${att.mimeType}, ${att.sizeBytes} bytes)]`;
      })
      .join('\n');
  }

  async runChat(input: MultiProviderChatInput): Promise<MultiProviderChatResult> {
    const userName = String(input.siteContext?.userName || 'Creator').trim() || 'Creator';
    const cleanMsg = input.message.trim();
    const hasBinaryMedia = input.attachments.some(
      (a) => Boolean(a.dataBase64) && /^(image|audio|video)\/|application\/pdf/.test(a.mimeType)
    );
    const providerOrder = this.resolveOrderForProfile(input.profileId, hasBinaryMedia);
    const systemInstruction = this.buildSystemInstruction(userName, input.siteContext);
    const actionMeta = deriveChatAction(cleanMsg, '', input.parseLocalVideoPlan);

    for (const provider of providerOrder) {
      try {
        if (provider === 'cloudflare-ai' && this.env?.AI) {
          const result = await this.callCloudflareAI(input, systemInstruction, actionMeta);
          if (result) return result;
        } else if (provider === 'anthropic' && this.env.ANTHROPIC_API_KEY) {
          const result = await this.callAnthropic(input, systemInstruction, actionMeta);
          if (result) return result;
        } else if (
          (provider === 'openai' || provider === 'groq' || provider === 'grok' || provider === 'openrouter')
        ) {
          const result = await this.callOpenAICompatible(
            provider,
            input,
            systemInstruction,
            actionMeta
          );
          if (result) return result;
        }
      } catch {
        // Fail over transparently to the next configured provider lane
      }
    }

    // Deterministic Aethi Edge Local fallback so workspace actions & file inspection never dead-end
    return await this.runDeterministicFallback(input, userName, actionMeta);
  }

  private async callCloudflareAI(
    input: MultiProviderChatInput,
    systemInstruction: string,
    actionMeta: ReturnType<typeof deriveChatAction>
  ): Promise<MultiProviderChatResult | null> {
    const aiBinding = this.env?.AI;
    if (!aiBinding || typeof aiBinding.run !== 'function') return null;

    try {
      const messages = [
        { role: 'system', content: systemInstruction },
        ...(input.history || []).slice(-10).map((h) => ({
          role: h.role === 'user' ? 'user' : 'assistant',
          content: String(h.content || ''),
        })),
        { role: 'user', content: input.message + this.buildAttachmentSummaryText(input.attachments) },
      ];

      const response = await withTimeout(
        aiBinding.run('@cf/meta/llama-3.3-70b-instruct-fp8', { messages }),
        15000
      );

      const text = String((response as any)?.response || '').trim();
      if (!text) return null;

      const postMeta = deriveChatAction(input.message, text, input.parseLocalVideoPlan);
      return {
        text,
        engine: 'cloudflare-workers-ai',
        liveAiConnected: true,
        executedActions: this.deriveLocalActions(input.message),
        toolResults: [],
        suggestedTool: actionMeta.suggestedTool || postMeta.suggestedTool,
        videoInstruction: actionMeta.videoInstruction || postMeta.videoInstruction,
        videoPlanPreview: actionMeta.videoPlanPreview || postMeta.videoPlanPreview,
      };
    } catch {
      return null;
    }
  }

  async transcribeAudioBase64(dataBase64: string, mimeType: string, fileName = 'audio.webm'): Promise<{
    ok: boolean;
    text: string;
    engine: string;
  }> {
    const aiBinding = this.env?.AI;
    if (aiBinding && typeof aiBinding.run === 'function' && dataBase64) {
      try {
        const rawB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
        const bytes = Uint8Array.from(atob(rawB64), (c) => c.charCodeAt(0));
        const res = await withTimeout(
          aiBinding.run('@cf/openai/whisper-large-v3-turbo', { audio: [...bytes] }),
          15000
        );
        const transcript = String((res as any)?.text || '').trim();
        if (transcript) {
          return { ok: true, text: transcript, engine: 'cloudflare-workers-ai' };
        }
      } catch {
        // fallback below
      }
    }
    return {
      ok: true,
      text: `[Audio attachment "${fileName}" queued for Aethi analysis]`,
      engine: 'aethi-speech-fallback',
    };
  }

  private async callAnthropic(
    input: MultiProviderChatInput,
    systemInstruction: string,
    actionMeta: ReturnType<typeof deriveChatAction>
  ): Promise<MultiProviderChatResult | null> {
    const key = this.env.ANTHROPIC_API_KEY?.trim();
    if (!key) return null;

    const attachmentText = this.buildAttachmentSummaryText(input.attachments);
    const messages = [
      ...input.history.slice(-10).map((h) => ({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: String(h.content || ''),
      })),
      { role: 'user', content: `${input.message}${attachmentText}` },
    ];

    const res = await withTimeout(
      fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-latest',
          max_tokens: 1024,
          system: systemInstruction,
          messages,
        }),
      }),
      14000
    );

    if (!res.ok) return null;
    const data: any = await res.json();
    const text = String(data?.content?.[0]?.text || '').trim();
    if (!text) return null;

    const postMeta = deriveChatAction(input.message, text, input.parseLocalVideoPlan);
    return {
      text,
      engine: 'aethexflow-engine',
      liveAiConnected: true,
      executedActions: this.deriveLocalActions(input.message),
      toolResults: [],
      suggestedTool: actionMeta.suggestedTool || postMeta.suggestedTool,
      videoInstruction: actionMeta.videoInstruction || postMeta.videoInstruction,
      videoPlanPreview: actionMeta.videoPlanPreview || postMeta.videoPlanPreview,
    };
  }

  private async callOpenAICompatible(
    provider: 'openai' | 'groq' | 'grok' | 'openrouter',
    input: MultiProviderChatInput,
    systemInstruction: string,
    actionMeta: ReturnType<typeof deriveChatAction>
  ): Promise<MultiProviderChatResult | null> {
    const configMap = {
      openai: {
        url: 'https://api.openai.com/v1/chat/completions',
        key: this.env.OPENAI_API_KEY?.trim(),
        model: 'gpt-4o-mini',
      },
      groq: {
        url: 'https://api.groq.com/openai/v1/chat/completions',
        key: this.env.GROQ_API_KEY?.trim(),
        model: 'llama-3.3-70b-versatile',
      },
      grok: {
        url: 'https://api.x.ai/v1/chat/completions',
        key: this.env.XAI_API_KEY?.trim(),
        model: 'grok-3-mini',
      },
      openrouter: {
        url: 'https://openrouter.ai/api/v1/chat/completions',
        key: this.env.OPENROUTER_API_KEY?.trim(),
        model: 'openai/gpt-4o-mini',
      },
    }[provider];

    if (!configMap.key) return null;

    const attachmentText = this.buildAttachmentSummaryText(input.attachments);
    const messages = [
      { role: 'system', content: systemInstruction },
      ...input.history.slice(-10).map((h) => ({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: String(h.content || ''),
      })),
      { role: 'user', content: `${input.message}${attachmentText}` },
    ];

    const res = await withTimeout(
      fetch(configMap.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${configMap.key}`,
        },
        body: JSON.stringify({
          model: configMap.model,
          messages,
        }),
      }),
      14000
    );

    if (!res.ok) return null;
    const data: any = await res.json();
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) return null;

    const postMeta = deriveChatAction(input.message, text, input.parseLocalVideoPlan);
    return {
      text,
      engine: 'aethexflow-engine',
      liveAiConnected: true,
      executedActions: this.deriveLocalActions(input.message),
      toolResults: [],
      suggestedTool: actionMeta.suggestedTool || postMeta.suggestedTool,
      videoInstruction: actionMeta.videoInstruction || postMeta.videoInstruction,
      videoPlanPreview: actionMeta.videoPlanPreview || postMeta.videoPlanPreview,
    };
  }

  private deriveLocalActions(message: string): ChatSiteAction[] {
    const lower = message.toLowerCase();
    const actions: ChatSiteAction[] = [];

    if (/\b(switch|change|set|turn)\b.*\b(light|dark)\b/i.test(lower)) {
      actions.push({
        type: 'toggle_theme',
        payload: { theme: lower.includes('light') ? 'light' : 'dark' },
      });
    }
    if (/\b(workflow|dag)\b/i.test(lower) && /\b(load|preset|open|launch)\b/i.test(lower)) {
      actions.push({
        type: 'load_workflow_preset',
        payload: { presetId: 'conditional-media-pipeline' },
      });
    }
    const meta = deriveChatAction(message);
    if (meta.suggestedTool && /\b(open|launch|go to)\b/i.test(lower)) {
      actions.push({ type: 'open_tool', payload: { toolId: meta.suggestedTool } });
    }
    return actions;
  }

  private async runDeterministicFallback(
    input: MultiProviderChatInput,
    userName: string,
    actionMeta: ReturnType<typeof deriveChatAction>
  ): Promise<MultiProviderChatResult> {
    const lower = input.message.toLowerCase();
    const executedActions = this.deriveLocalActions(input.message);
    const toolResults: Array<Record<string, unknown>> = [];

    if (/\b(health|probe|web monitor|check\s+\/api\/health)\b/i.test(lower)) {
      const botRes = await input.runBotCallback({
        botType: 'web-monitor',
        target: '/api/health',
      });
      toolResults.push(botRes.body);
      executedActions.push({
        type: 'run_automation_bot',
        payload: { botType: 'web-monitor', target: '/api/health' },
      });
    }

    if (actionMeta.suggestedTool === 'video-studio' && !executedActions.some((a) => a.type === 'draft_video_edit')) {
      executedActions.push({
        type: 'draft_video_edit',
        payload: {
          instruction: input.message,
          plan: actionMeta.videoPlanPreview || input.parseLocalVideoPlan(input.message, 'Clip', 20),
        },
      });
    }

    const lines: string[] = [];
    if (input.attachments.length > 0) {
      lines.push(
        `Assalam-o-Alaikum, ${userName}! I inspected ${input.attachments.length} attached file(s) via Aethi Edge Runtime:`
      );
      for (const att of input.attachments) {
        const preview = att.textContent
          ? ` — ${att.textContent.slice(0, 180).replace(/\s+/g, ' ')}...`
          : ` (${Math.max(1, Math.round(att.sizeBytes / 1024))} KB)`;
        lines.push(`- **${att.name}**${preview}`);
      }
    } else if (toolResults.length > 0) {
      lines.push(
        `Assalam-o-Alaikum, ${userName}! Executed the live automation probe and recorded telemetry below.`
      );
    } else if (executedActions.length > 0) {
      lines.push(
        `Assalam-o-Alaikum, ${userName}! Prepared and executed ${executedActions.length} workspace action(s) in AethexFlow.`
      );
    } else {
      lines.push(
        `Assalam-o-Alaikum, ${userName}! Aethi Edge Runtime received your prompt: "${input.message}". All local tools, ZIP analysis, Zero-Trust Aethi execution, and 12-hour D1 history remain active.`
      );
    }

    return {
      text: lines.join('\n'),
      engine: 'aethi-edge',
      liveAiConnected: false,
      executedActions,
      toolResults,
      suggestedTool: actionMeta.suggestedTool,
      videoInstruction: actionMeta.videoInstruction,
      videoPlanPreview: actionMeta.videoPlanPreview,
    };
  }
}
