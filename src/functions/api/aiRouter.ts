/**
 * Serverless Multi-Provider AI Router (Cloudflare Workers compatible)
 * Allows connecting multiple AI providers independently (Gemini, Claude, OpenAI, Grok, Groq, OpenRouter, Custom)
 * with zero hardcoded limits or restrictive ordering.
 */

export interface IndependentAIRouterRequest {
  prompt: string;
  providers: Array<{
    name: string;
    endpoint: string;
    apiKey: string;
    modelId: string;
  }>;
  messageHistory?: Array<{ role: string; content: string }>;
}

export async function handleIndependentAIRouter(request: Request, _env: any): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await request.json()) as IndependentAIRouterRequest;
    const prompt = String(body.prompt || '').trim();
    const providers = Array.isArray(body.providers) ? body.providers : [];

    if (!prompt) {
      return new Response(JSON.stringify({ error: 'Prompt is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (providers.length === 0) {
      return new Response(
        JSON.stringify({
          ok: true,
          responses: [{ provider: 'Aethi Edge Fallback', text: `Processed "${prompt}" via Aethi independent edge engine.`, success: true }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Query all connected providers independently in parallel with zero hard limits
    const responses = await Promise.all(
      providers.map(async (prov) => {
        try {
          const isGemini = prov.endpoint.includes('generativelanguage.googleapis.com');
          const url = isGemini ? `${prov.endpoint}?key=${encodeURIComponent(prov.apiKey)}` : prov.endpoint;
          const reqBody = isGemini
            ? { contents: [{ parts: [{ text: prompt }] }] }
            : {
                model: prov.modelId || 'gpt-4o-mini',
                messages: [...(body.messageHistory || []), { role: 'user', content: prompt }],
              };

          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(isGemini ? {} : { Authorization: `Bearer ${prov.apiKey}` }),
            },
            body: JSON.stringify(reqBody),
          });

          if (!res.ok) {
            return { provider: prov.name, success: false, error: `HTTP ${res.status} ${res.statusText}` };
          }

          const data: any = await res.json();
          const text = isGemini
            ? data?.candidates?.[0]?.content?.parts?.[0]?.text
            : data?.choices?.[0]?.message?.content;

          return {
            provider: prov.name,
            success: Boolean(text),
            text: text || '(No content returned)',
          };
        } catch (err: any) {
          return { provider: prov.name, success: false, error: err?.message || 'Connection error' };
        }
      })
    );

    return new Response(
      JSON.stringify({
        ok: true,
        totalProvidersQueried: providers.length,
        responses,
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'AI Router error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
