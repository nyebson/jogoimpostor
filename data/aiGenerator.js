// Gerador opcional de rodadas inéditas usando a Gemini REST API (Node 18+ fetch nativo)
// Requer GEMINI_API_KEY e AI_PIN configurados no ambiente (ex.: Render -> Environment).
const crypto = require('crypto');

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const pinFailures = new Map(); // socketId -> { count, lockedUntil }

function isAIConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

function isAIPinConfigured() {
  return Boolean(process.env.AI_PIN && process.env.AI_PIN.trim().length >= 3);
}

function verifyAIPin(socketId, inputPin) {
  if (!isAIPinConfigured()) {
    return { ok: false, error: 'Defina também a variável AI_PIN no Render (mín. 3 caracteres) para proteger sua chave.' };
  }

  const now = Date.now();
  // Limpa registros expirados para evitar acúmulo em memória no Render
  if (pinFailures.size > 100) {
    for (const [sid, st] of pinFailures.entries()) {
      if ((st.lockedUntil || 0) < now && now - (st.lastAttempt || 0) > 300_000) {
        pinFailures.delete(sid);
      }
    }
  }
  const state = pinFailures.get(socketId);
  if (state && state.lockedUntil > now) {
    const secs = Math.ceil((state.lockedUntil - now) / 1000);
    return { ok: false, error: `Muitas tentativas de PIN errado. Aguarde ${secs}s.` };
  }

  const expected = Buffer.from(process.env.AI_PIN.trim(), 'utf8');
  const provided = Buffer.from(String(inputPin || '').trim(), 'utf8');

  let match = false;
  if (expected.length === provided.length && expected.length > 0) {
    match = crypto.timingSafeEqual(expected, provided);
  }

  if (match) {
    pinFailures.delete(socketId);
    return { ok: true };
  }

  const nextCount = (state ? state.count : 0) + 1;
  pinFailures.set(socketId, {
    count: nextCount,
    lastAttempt: now,
    lockedUntil: nextCount >= 5 ? now + 60_000 : 0
  });
  return { ok: false, error: 'PIN secreto incorreto!' };
}

function buildPromptForMode(mode, topic, count) {
  const safeTopic = String(topic || 'Futebol Brasileiro e Mundial').trim().slice(0, 80);
  const n = Math.min(5, Math.max(1, Number(count) || 3));

  const schemas = {
    pergunta_secreta: `Retorne um JSON array com ${n} objetos no formato:
[{"topic":"curto (1-2 palavras)","variant":"sutil ou oposta","civil":"pergunta para inocentes","impostor":"pergunta parecida ou oposta para o impostor"}]
Regras: Em português do Brasil, estilo resenha divertida. A pergunta do impostor deve gerar respostas compatíveis com a pergunta civil (mesmo tipo de resposta, ex: nome de jogador, time, estádio, comida).`,

    impostor_desenho: `Retorne um JSON array com ${n} objetos no formato:
[{"word":"PALAVRA EM MAIUSCULO","hint":"dica curta sem entregar a palavra exata","duploSentido":true}]
Regras: Palavras fáceis de desenhar em poucos traços, em português do Brasil. A dica deve ajudar o impostor a fingir sem revelar a palavra exata.`,

    palavra_secreta: `Retorne um JSON array com ${n} objetos no formato:
[{"civil":"Palavra A","impostor":"Palavra B parecida"}]
Regras: Pares bem parecidos e famosos (diferença sutil) em português do Brasil, divertidos para jogo Undercover.`,

    locais_funcoes: `Retorne um JSON array com ${n} objetos no formato:
[{"location":"Nome do Local","roles":["Função 1","Função 2","Função 3","Função 4","Função 5"]}]
Regras: Locais criativos e reconhecíveis em português do Brasil, com 5 funções distintas.`,

    categoria_item: `Retorne um JSON array com ${n} objetos no formato:
[{"category":"Categoria","item":"Item específico famoso","hint":"Dica mais específica sem entregar o item (ex: Fruta vermelha pequena, Clube carioca rubro-negro)"}]
Regras: Em português do Brasil, a dica deve permitir ao impostor imaginar poucas opções e dar all-in.`,

    filmes_series: `Retorne um JSON array com ${n} objetos no formato:
[{"title":"Título em português","genre":"Gênero / Subgênero","year":"AAAA","hint":"Dica curta de 3 a 6 palavras sem o título"}]
Regras: Filmes, séries, animes ou documentários reais e conhecidos.`,

    palavra_pergunta: `Retorne um JSON array com ${n} objetos no formato:
[{"civil":"Palavra A","impostor":"Palavra B parecida","questions":["Pergunta 1 compatível com ambas","Pergunta 2 compatível com ambas","Pergunta 3 compatível com ambas"]}]
Regras: Pares parecidos e 3 perguntas estratégicas cujas respostas soem parecidas para ambas as palavras em pt-BR.`,

    palavra_proibida: `Retorne um JSON array com ${n} objetos no formato:
[{"category":"Categoria ampla","correctDisplay":"Resposta Correta","correct":["resposta correta","apelido"],"forbiddenDisplay":"Resposta Proibida","forbidden":["resposta proibida","apelido"]}]
Regras: A categoria deve ter dezenas de respostas possíveis. "correct" e "forbidden" devem ser duas respostas famosas e diferentes da categoria (aliases em minúsculas sem acento).`,

    melhor_letra: `Retorne um JSON array com ${n} objetos no formato:
[{"prompt":"Critério engraçado ou opinativo","letters":["A","B","C","D","F","G","J","L","M","P","R","S"]}]
Regras: Critérios divertidos de resenha em português do Brasil, acompanhados de 8 a 12 letras comuns que tenham boas respostas.`,

    ache_dupla: `Retorne um JSON array com ${n} objetos no formato:
[{"universe":"Nome do Universo/Nicho","cards":["Carta 1","Carta 2","Carta 3","Carta 4"]}]
Regras: 4 cartas famosas e bem parecidas dentro do mesmo universo/nicho em pt-BR (ex: Anitta, Ludmilla, Ivete Sangalo, Luísa Sonza) para gerar ambiguidade nas dicas!`
  };

  const schemaText = schemas[mode] || schemas.pergunta_secreta;
  return `Você é o roteirista de um jogo brasileiro multiplayer de resenha com amigos (estilo Sport Resenha).
Tema pedido pelo jogador: "${safeTopic}".
Gere conteúdo inédito, criativo, natural e bem-humorado em pt-BR.
${schemaText}
IMPORTANTE: Responda SOMENTE com o JSON array válido, sem markdown e sem texto fora do JSON.`;
}

function sanitizeCard(mode, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = (v, max = 120) => String(v || '').trim().slice(0, max);

  switch (mode) {
    case 'pergunta_secreta': {
      const civil = s(raw.civil, 140);
      const impostor = s(raw.impostor, 140);
      if (!civil || !impostor || civil === impostor) return null;
      return {
        theme: 'custom',
        custom: true,
        ai: true,
        topic: s(raw.topic || 'IA Resenha', 24),
        variant: raw.variant === 'oposta' ? 'oposta' : 'sutil',
        civil,
        impostor
      };
    }
    case 'impostor_desenho': {
      const word = s(raw.word, 40).toUpperCase();
      const hint = s(raw.hint, 80);
      if (!word || !hint) return null;
      return { theme: 'custom', custom: true, ai: true, word, hint, duploSentido: Boolean(raw.duploSentido) };
    }
    case 'palavra_secreta': {
      const civil = s(raw.civil, 50);
      const impostor = s(raw.impostor, 50);
      if (!civil || !impostor || civil.toLowerCase() === impostor.toLowerCase()) return null;
      return { theme: 'custom', custom: true, ai: true, civil, impostor };
    }
    case 'locais_funcoes': {
      const location = s(raw.location, 60);
      const roles = Array.isArray(raw.roles) ? raw.roles.map(r => s(r, 40)).filter(Boolean).slice(0, 7) : [];
      if (!location || roles.length < 3) return null;
      return { theme: 'custom', custom: true, ai: true, location, roles };
    }
    case 'categoria_item': {
      const category = s(raw.category, 50);
      const item = s(raw.item, 50);
      const hint = s(raw.hint || category, 80);
      if (!category || !item) return null;
      return { theme: 'custom', custom: true, ai: true, category, item, hint };
    }
    case 'filmes_series': {
      const title = s(raw.title, 70);
      const genre = s(raw.genre, 50);
      const year = s(raw.year, 10);
      const hint = s(raw.hint || `${genre} (${year || '2020'})`, 80);
      if (!title || !genre) return null;
      return { theme: 'custom', custom: true, ai: true, title, genre, year: year || '2020', hint };
    }
    case 'palavra_pergunta': {
      const civil = s(raw.civil, 50);
      const impostor = s(raw.impostor, 50);
      const questions = Array.isArray(raw.questions) ? raw.questions.map(q => s(q, 140)).filter(Boolean).slice(0, 3) : [];
      if (!civil || !impostor || civil.toLowerCase() === impostor.toLowerCase() || questions.length < 1) return null;
      while (questions.length < 3) questions.push(questions[0]);
      return { theme: 'custom', custom: true, ai: true, civil, impostor, questions };
    }
    case 'palavra_proibida': {
      const category = s(raw.category, 70);
      const correctDisplay = s(raw.correctDisplay, 45);
      const forbiddenDisplay = s(raw.forbiddenDisplay, 45);
      if (!category || !correctDisplay || !forbiddenDisplay) return null;
      const correct = Array.isArray(raw.correct) && raw.correct.length > 0
        ? raw.correct.map(x => s(x, 45)).filter(Boolean)
        : [correctDisplay];
      const forbidden = Array.isArray(raw.forbidden) && raw.forbidden.length > 0
        ? raw.forbidden.map(x => s(x, 45)).filter(Boolean)
        : [forbiddenDisplay];
      if (!correct.some(x => x.toLowerCase() === correctDisplay.toLowerCase())) correct.push(correctDisplay);
      if (!forbidden.some(x => x.toLowerCase() === forbiddenDisplay.toLowerCase())) forbidden.push(forbiddenDisplay);
      return { theme: 'custom', custom: true, ai: true, category, correctDisplay, correct, forbiddenDisplay, forbidden };
    }
    case 'melhor_letra': {
      const prompt = s(raw.prompt, 80);
      const letters = Array.isArray(raw.letters)
        ? [...new Set(raw.letters.map(l => String(l || '').trim().toUpperCase().slice(0, 1)).filter(l => /^[A-Z]$/.test(l)))]
        : ['A', 'B', 'C', 'D', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'S'];
      if (!prompt || letters.length < 3) return null;
      return { theme: 'custom', custom: true, ai: true, prompt, letters };
    }
    case 'ache_dupla': {
      const universe = s(raw.universe, 50);
      const cards = Array.isArray(raw.cards)
        ? [...new Set(raw.cards.map(c => s(c, 40)).filter(Boolean))].slice(0, 6)
        : [];
      if (!universe || cards.length < 2) return null;
      return { theme: 'custom', custom: true, ai: true, universe, cards };
    }
    default:
      return null;
  }
}

async function generateCardsWithGemini({ mode, topic, count = 3 }) {
  if (!isAIConfigured()) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }

  const apiKey = process.env.GEMINI_API_KEY.trim();
  const prompt = buildPromptForMode(mode, topic, count);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(DEFAULT_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 1.0,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Erro na API Gemini (${resp.status}): ${errText.slice(0, 160)}`);
  }

  const data = await resp.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) {
    throw new Error('Resposta da IA não retornou uma lista de cartas.');
  }

  const cards = parsed.map(item => sanitizeCard(mode, item)).filter(Boolean);
  if (cards.length === 0) {
    throw new Error('Nenhuma carta válida gerada pela IA. Tente outro tema.');
  }
  return cards;
}

module.exports = {
  isAIConfigured,
  isAIPinConfigured,
  verifyAIPin,
  generateCardsWithGemini,
  sanitizeCard
};
