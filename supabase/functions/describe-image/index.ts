/**
 * AcessiWeb - Edge Function: describe-image
 * Recebe uma imagem (data URL base64) e devolve uma descrição em português
 * gerada pela OpenAI Vision. A chave fica no secret OPENAI_API_KEY.
 */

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

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return jsonResponse({ error: "OPENAI_API_KEY não configurada no Supabase" }, 500);

  const { imageDataUrl } = await req.json().catch(() => ({}));
  if (typeof imageDataUrl !== "string" || !imageDataUrl.startsWith("data:image/")) {
    return jsonResponse({ error: "Campo imageDataUrl inválido" }, 400);
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      max_tokens: 200,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Descreva esta imagem de forma breve, clara e objetiva, em português, para uma pessoa com deficiência visual. Foque no conteúdo essencial, sem floreios.",
            },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`Erro da OpenAI (status ${response.status}): ${errorBody}`);
    return jsonResponse({ error: "Falha ao consultar a OpenAI" }, 502);
  }

  const data = await response.json();
  const description =
    data.choices?.[0]?.message?.content?.trim() ||
    "Não foi possível gerar uma descrição para esta imagem.";

  return jsonResponse({ description });
});
