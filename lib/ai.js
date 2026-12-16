// Reads form images with the provider chosen by AI_PROVIDER (anthropic | openai | gemini).
// Returns { text, provider } or { error, status }.
export async function callAI(prompt, images, env) {
  const provider = (env.AI_PROVIDER || "anthropic").toLowerCase();
  const missing = (...names) => names.some((n) => !env[n]);
  const post = (url, headers, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const fail = async (r, label) => { console.error(label, r.status, await r.text()); return { error: "ai_error", status: 502 }; };

  if (provider === "anthropic") {
    if (missing("ANTHROPIC_API_KEY")) return { error: "ai_not_configured", status: 501 };
    const content = [...images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.data } })), { type: "text", text: prompt }];
    const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      { model: env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 4000, messages: [{ role: "user", content }] });
    if (!r.ok) return fail(r, "anthropic");
    const out = await r.json();
    return { text: (out.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""), provider: "Claude" };
  }
  if (provider === "openai") { // OpenAI, or any OpenAI-compatible service via OPENAI_BASE_URL
    if (missing("OPENAI_API_KEY", "OPENAI_MODEL")) return { error: "ai_not_configured", status: 501 };
    const base = (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const content = [{ type: "text", text: prompt }, ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.type};base64,${i.data}` } }))];
    const r = await post(`${base}/chat/completions`, { authorization: `Bearer ${env.OPENAI_API_KEY}` }, { model: env.OPENAI_MODEL, messages: [{ role: "user", content }] });
    if (!r.ok) return fail(r, "openai");
    const out = await r.json();
    return { text: out.choices?.[0]?.message?.content || "", provider: env.OPENAI_MODEL };
  }
  if (provider === "gemini") {
    if (missing("GEMINI_API_KEY", "GEMINI_MODEL")) return { error: "ai_not_configured", status: 501 };
    const parts = [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.type, data: i.data } }))];
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`,
      { "x-goog-api-key": env.GEMINI_API_KEY }, { contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } });
    if (!r.ok) return fail(r, "gemini");
    const out = await r.json();
    return { text: (out.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(""), provider: env.GEMINI_MODEL };
  }
  return { error: "ai_not_configured", status: 501 };
}
