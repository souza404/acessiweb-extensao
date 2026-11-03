/**
 * AcessiWeb - Configuração do Supabase
 * Preencha com os dados do seu projeto (Supabase > Project Settings > API).
 * A anon key é pública por natureza; as chaves da OpenAI e da ElevenLabs
 * ficam apenas como secrets nas Edge Functions, nunca aqui.
 */

const ACESSIWEB_CONFIG = {
  SUPABASE_URL: "https://xxqudvyjsuwvhnhheaxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh4cXVkdnlqc3V3dmhuaGhlYXh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIzNzAxNDAsImV4cCI6MjEwNzk0NjE0MH0.bnM6Bvmia7qOZU28zP_U39XtGskmG2dwXjzmYoqPLHc",
};

/**
 * Chama uma Edge Function do Supabase com os cabeçalhos de autenticação.
 */
function callSupabaseFunction(name, body) {
  return fetch(`${ACESSIWEB_CONFIG.SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ACESSIWEB_CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${ACESSIWEB_CONFIG.SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
}
