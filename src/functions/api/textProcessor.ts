/**
 * Serverless Text Processor Handler (Cloudflare Workers compatible)
 * Interfaces independently with multiple AI providers for summarization, sentiment analysis, and translation.
 */

export interface TextProcessRequest {
  text: string;
  action: 'summarize' | 'sentiment' | 'translate' | 'extract_keywords';
  targetLang?: string;
  providerApiKey?: string;
  providerEndpoint?: string;
  modelId?: string;
}

export async function handleTextProcess(request: Request, env: any): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await request.json()) as TextProcessRequest;
    const text = String(body.text || '').trim();
    const action = body.action || 'summarize';
    if (!text) {
      return new Response(JSON.stringify({ error: 'Text is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const apiKey = body.providerApiKey || env.GEMINI_API_KEY || env.OPENAI_API_KEY;
    const endpoint = body.providerEndpoint || 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent';
    const modelId = body.modelId || 'gemini-4-hydrogen';

    let prompt = `Summarize the following text concisely:\n\n${text}`;
    if (action === 'sentiment') prompt = `Analyze the sentiment of the following text (positive, neutral, negative) with brief reasoning:\n\n${text}`;
    if (action === 'translate') prompt = `Translate the following text into ${body.targetLang || 'Roman Urdu'}:\n\n${text}`;
    if (action === 'extract_keywords') prompt = `Extract key topics and action items from the following text as a JSON array of strings:\n\n${text}`;

    let processedResult = `Processed [${action}]: ${text.slice(0, 300)}...`;
    let aiConnected = false;

    if (apiKey) {
      try {
        const res = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        });
        if (res.ok) {
          const data: any = await res.json();
          const out = data?.candidates?.[0]?.content?.parts?.[0]?.text || data?.choices?.[0]?.message?.content;
          if (out) {
            processedResult = out.trim();
            aiConnected = true;
          }
        }
      } catch {
        // Fallback to deterministic
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        action,
        result: processedResult,
        aiConnected,
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Text processing error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
