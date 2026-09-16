// Fonction serverless Vercel : synchronise l'historique d'un code personnel
// avec une base Redis (Upstash) via son API REST. Aucune dépendance npm —
// utilise fetch (disponible nativement dans le runtime Node de Vercel).
//
// Configuration requise côté projet Vercel : ajouter une intégration
// "Upstash Redis" (Storage → Create Database → Upstash) qui injecte
// automatiquement KV_REST_API_URL et KV_REST_API_TOKEN (ou, si Upstash est
// connecté directement, UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).

const MAX_ENTRIES = 2000;
const CODE_PATTERN = /^[A-Za-z0-9]{4,32}$/;

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return { url, token };
}

module.exports = async (req, res) => {
  const { url, token } = getRedisConfig();
  if (!url || !token) {
    res.status(500).json({ error: "sync_not_configured" });
    return;
  }

  const code = req.method === "GET" ? req.query.code : (req.body && req.body.code);
  if (typeof code !== "string" || !CODE_PATTERN.test(code)) {
    res.status(400).json({ error: "invalid_code" });
    return;
  }
  const key = `aerocaca:sync:${code}`;

  try {
    if (req.method === "GET") {
      const r = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) throw new Error("redis_get_failed");
      const data = await r.json();
      let entries = [];
      if (data.result) {
        try {
          entries = JSON.parse(data.result);
          if (!Array.isArray(entries)) entries = [];
        } catch (e) {
          entries = [];
        }
      }
      res.status(200).json({ entries });
      return;
    }

    if (req.method === "POST") {
      let entries = req.body && req.body.entries;
      if (!Array.isArray(entries)) {
        res.status(400).json({ error: "invalid_entries" });
        return;
      }
      if (entries.length > MAX_ENTRIES) entries = entries.slice(0, MAX_ENTRIES);

      const r = await fetch(`${url}/set/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(entries),
      });
      if (!r.ok) throw new Error("redis_set_failed");
      res.status(200).json({ ok: true, count: entries.length });
      return;
    }

    res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    res.status(502).json({ error: "upstream_error" });
  }
};
