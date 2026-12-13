// api/chat.js — Node.js Runtime (compatible Vercel)
const usage = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;
export default async function handler(req, res) {
  // This endpoint is same-origin. Reject cross-origin browser calls so other
  // sites cannot spend the owner's model quota through a visitor's browser.
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin) {
    try {
      if (new URL(origin).host !== host) return res.status(403).json({ error: 'Origine non autorisée' });
    } catch {
      return res.status(403).json({ error: 'Origine non autorisée' });
    }
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  // This deployment has no student accounts yet; use a modest per-IP cap to
  // protect the owner's API quota. A shared database is needed for account quotas.
  const client = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const recent = (usage.get(client) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) return res.status(429).json({ error: 'Limite temporaire atteinte (30 demandes par heure depuis cette connexion). Réessaie plus tard.' });
  recent.push(now); usage.set(client, recent);

  const apiKey  = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.groq.com/openai/v1';
  const model   = process.env.LLM_MODEL   || 'llama-3.3-70b-versatile';

  if (!apiKey) {
    return res.status(500).json({ error: 'LLM_API_KEY manquante dans Vercel Settings → Environment Variables' });
  }

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'JSON invalide' }); }

  const { system, messages, attachment } = body || {};
  if (typeof system !== 'string' || system.length > 16000 || !Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
    return res.status(400).json({ error: 'Requête invalide (instructions ou historique trop volumineux)' });
  }
  const validMessages = messages.every(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.length > 0 && m.content.length <= 12000);
  if (!validMessages || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Les messages doivent contenir un rôle et un texte valides' });
  }
  if (attachment && (typeof attachment !== 'object' || attachment.type !== 'image' || typeof attachment.data !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(attachment.data) || attachment.data.length > 1500000)) {
    return res.status(400).json({ error: 'Image invalide ou trop volumineuse (limite 1 Mo, formats PNG/JPEG/WebP).' });
  }
  if (attachment && !process.env.LLM_VISION_MODEL) return res.status(503).json({ error: 'L’analyse d’images n’est pas configurée. Ajoute LLM_VISION_MODEL dans les variables Vercel avec un modèle vision compatible.' });

  const payload = {
    model: attachment ? process.env.LLM_VISION_MODEL : model,
    stream: true,
    temperature: 0.7,
    max_tokens: 2048,
    messages: [
      { role: 'system', content: system },
      // Keep browser-only metadata (timestamps, IDs, UI state) out of the
      // provider schema. OpenAI-compatible APIs may reject unknown fields.
      ...messages.map(({ role, content }, index) => index === messages.length - 1 && attachment
        ? { role, content: [{ type: 'text', text: content }, { type: 'image_url', image_url: { url: attachment.data } }] }
        : { role, content })
    ]
  };

  let timeout;
  try {
    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), 60000); // 60s max, including streaming

    const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!upstream.ok) {
      clearTimeout(timeout);
      const errText = await upstream.text();
      let providerMessage = '';
      try {
        const providerError = JSON.parse(errText);
        providerMessage = providerError?.error?.message || providerError?.message || '';
      } catch {}
      const safeMessage = String(providerMessage)
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/Bearer\s+\S+/gi, 'Bearer [masqué]')
        .replace(/\b(?:gsk|sk)-[A-Za-z0-9_-]+\b/gi, '[clé masquée]')
        .slice(0, 240);
      return res.status(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502)
        .json({ error: safeMessage
          ? `Fournisseur IA [${upstream.status}] : ${safeMessage}`
          : `Le fournisseur IA a répondu avec le statut ${upstream.status}. Vérifie le modèle et les paramètres.` });
    }

    if (!upstream.body) { clearTimeout(timeout); return res.status(502).json({ error: 'Le fournisseur IA ne prend pas en charge le streaming.' }); }
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = pending.split('\n'); pending = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (raw === '[DONE]') { res.write('data: [DONE]\n\n'); continue; }
        try {
          const delta = JSON.parse(raw).choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta) res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        } catch {}
      }
      if (done) break;
    }
    clearTimeout(timeout);
    res.end();
  } catch (error) {
    clearTimeout(timeout);
    if (res.headersSent) { res.write(`data: ${JSON.stringify({ error: 'La connexion IA a été interrompue. Réessaie.' })}\n\n`); return res.end(); }
    if (error.name === 'AbortError') {
      return res.status(504).json({ error: 'Le fournisseur IA dépasse le délai de 60 secondes. Réessaie avec une demande plus courte.' });
    }
    return res.status(502).json({ error: 'Impossible de joindre le fournisseur IA. Vérifie ta connexion et réessaie.' });
  }
}
