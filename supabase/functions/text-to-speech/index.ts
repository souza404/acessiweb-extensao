/**
 * AcessiWeb - Edge Function: text-to-speech
 * Recebe um texto e devolve o áudio (audio/mpeg) gerado pela ElevenLabs.
 * A chave fica no secret ELEVENLABS_API_KEY.
 */

// Voz fixa da ElevenLabs (disponível no plano gratuito; vozes da biblioteca exigem plano pago)
const VOICE_ID = "EXAVITQu4vr4xnSDxMaL"; // Sarah (multilíngue)
const MAX_TEXT_LENGTH = 2500;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Método não permitido" }, 405);

  const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!apiKey) return jsonResponse({ error: "ELEVENLABS_API_KEY não configurada no Supabase" }, 500);

  const { text } = await req.json().catch(() => ({}));
  if (typeof text !== "string" || text.trim() === "") {
    return jsonResponse({ error: "Campo text inválido" }, 400);
  }

  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: text.slice(0, MAX_TEXT_LENGTH),
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`Erro da ElevenLabs (status ${response.status}): ${errorBody}`);
    return jsonResponse({ error: "Falha ao consultar a ElevenLabs", status: response.status }, 502);
  }

  return new Response(response.body, {
    headers: { ...corsHeaders, "Content-Type": "audio/mpeg" },
  });
});
