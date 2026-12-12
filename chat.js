// api/chat.js — Node.js Runtime (compatible Vercel)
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

  const apiKey  = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL || 'https://api.groq.com/openai/v1';
  const model   = process.env.LLM_MODEL   || 'llama-3.3-70b-versatile';

  if (!apiKey) {
    return res.status(500).json({ error: 'LLM_API_KEY manquante dans Vercel Settings → Environment Variables' });
  }

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'JSON invalide' }); }

  const { system, messages } = body || {};
  if (typeof system !== 'string' || system.length > 16000 || !Array.isArray(messages) || messages.length < 1 || messages.length > 40) {
    return res.status(400).json({ error: 'Requête invalide (instructions ou historique trop volumineux)' });
  }
  const validMessages = messages.every(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.length > 0 && m.content.length <= 12000);
  if (!validMessages || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Les messages doivent contenir un rôle et un texte valides' });
  }

  const payload = {
    model,
    stream: false,
    temperature: 0.7,
    max_tokens: 2048,
    messages: [
      { role: 'system', content: system },
      // Keep browser-only metadata (timestamps, IDs, UI state) out of the
      // provider schema. OpenAI-compatible APIs may reject unknown fields.
      ...messages.map(({ role, content }) => ({ role, content }))
    ]
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000); // 20s max

    const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!upstream.ok) {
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

    const data = await upstream.json();
    const reply = data.choices?.[0]?.message?.content || '';
    if (!reply) return res.status(502).json({ error: 'Le fournisseur IA a renvoyé une réponse vide.' });

    return res.status(200).json({ reply });
  } catch (error) {
    if (error.name === 'AbortError') {
      return res.status(504).json({ error: 'Timeout: Groq n\'a pas répondu en 20s' });
    }
    return res.status(502).json({ error: 'Impossible de joindre le fournisseur IA. Vérifie ta connexion et réessaie.' });
  }
}
