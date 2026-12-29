// Agregador do banco massivo de conteúdo do Impostor Resenha
const { SECRET_QUESTIONS } = require('./questions');
const { DRAWING_WORDS, WORD_PAIRS } = require('./words');
const { LOCATIONS_DB, CATEGORIES_DB, MOVIES_DB } = require('./places_categories');
const { FORBIDDEN_ROUNDS, LETTER_PROMPTS } = require('./party_modes');
const { PAIR_GROUPS_DB, DRAFT_POOL, FULL_FOOTBALL_SLOTS, FULL_FOOTBALL_PLAYERS } = require('./draft_modes');
const { WORD_QUESTIONS_DB } = require('./word_questions');

function keyOfItem(item) {
  if (item.category && item.item) return `${item.category}:${item.item}`;
  return (
    item.civil ||
    item.word ||
    item.location ||
    item.item ||
    item.title ||
    item.category ||
    item.prompt ||
    item.universe ||
    ''
  );
}

// Seleciona um item respeitando o tema ('futebol', 'geral', ou 'misto' = ~65% futebol / ~35% geral)
// e sem repetir nenhum item presente em avoidSet até que todo o baralho disponível se esgote.
function pickByTheme(list, theme, avoidSet = null) {
  const isFresh = (item) => !avoidSet || !avoidSet.has(keyOfItem(item));

  if (theme === 'futebol') {
    const allFut = list.filter(i => i.theme === 'futebol');
    const base = allFut.length > 0 ? allFut : list;
    const fresh = base.filter(isFresh);
    const pool = fresh.length > 0 ? fresh : base;
    return { item: pool[Math.floor(Math.random() * pool.length)], exhausted: fresh.length === 0 };
  }

  if (theme === 'geral') {
    const allGer = list.filter(i => i.theme === 'geral');
    const base = allGer.length > 0 ? allGer : list;
    const fresh = base.filter(isFresh);
    const pool = fresh.length > 0 ? fresh : base;
    return { item: pool[Math.floor(Math.random() * pool.length)], exhausted: fresh.length === 0 };
  }

  // 'misto': foco em futebol (~65%) sem ser 100%, priorizando sempre cartas inéditas
  const freshFut = list.filter(i => i.theme === 'futebol' && isFresh(i));
  const freshGer = list.filter(i => i.theme === 'geral' && isFresh(i));

  if (freshFut.length > 0 && freshGer.length > 0) {
    const pool = Math.random() < 0.65 ? freshFut : freshGer;
    return { item: pool[Math.floor(Math.random() * pool.length)], exhausted: false };
  }
  if (freshFut.length > 0) {
    return { item: freshFut[Math.floor(Math.random() * freshFut.length)], exhausted: false };
  }
  if (freshGer.length > 0) {
    return { item: freshGer[Math.floor(Math.random() * freshGer.length)], exhausted: false };
  }

  // Esgotou tudo na sala: recomeça o baralho respeitando a proporção 65/35
  const allFut = list.filter(i => i.theme === 'futebol');
  const allGer = list.filter(i => i.theme === 'geral');
  const pool = allFut.length > 0 && allGer.length > 0
    ? (Math.random() < 0.65 ? allFut : allGer)
    : list;
  return { item: pool[Math.floor(Math.random() * pool.length)], exhausted: true };
}

module.exports = {
  SECRET_QUESTIONS,
  DRAWING_WORDS,
  WORD_PAIRS,
  LOCATIONS_DB,
  CATEGORIES_DB,
  MOVIES_DB,
  FORBIDDEN_ROUNDS,
  LETTER_PROMPTS,
  PAIR_GROUPS_DB,
  DRAFT_POOL,
  FULL_FOOTBALL_SLOTS,
  FULL_FOOTBALL_PLAYERS,
  WORD_QUESTIONS_DB,
  pickByTheme,
  keyOfItem
};
