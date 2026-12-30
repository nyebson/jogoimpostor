// Lógica dos modos extras:
// - Ache Sua Dupla
// - Leilão de Time (Reduzido 5v com trava de posição + Time Completo 11v com polivalentes!)
// - Jogo da Maleta (maletas = jogadores + 3, todos abrem -> volta pro 1º decidir Ficar ou escolher Choque manual!)
// - Troque pelo Timer (tempos aleatórios de 1.50s a 7.50s)
const { PAIR_GROUPS_DB, DRAFT_POOL, FULL_FOOTBALL_SLOTS, FULL_FOOTBALL_PLAYERS } = require('../data/content');

function pickDraftTheme(roomTheme) {
  if (roomTheme === 'geral') return 'geral';
  if (roomTheme === 'futebol') return 'futebol';
  return Math.random() < 0.75 ? 'futebol' : 'geral';
}

function slotBase(slotName) {
  return String(slotName || '').replace(/\s+\d+$/, '').trim();
}

function getUsedSet(room, mode) {
  if (!room.usedKeysByMode) room.usedKeysByMode = {};
  if (!(room.usedKeysByMode[mode] instanceof Set)) {
    room.usedKeysByMode[mode] = new Set(Array.isArray(room.usedKeysByMode[mode]) ? room.usedKeysByMode[mode] : []);
  }
  return room.usedKeysByMode[mode];
}

// Sorteia priorizando nomes ainda não usados na sala (anti-repetição entre jogos!)
function drawUnusedSlotItems(room, mode, poolTheme, slot, count, shuffle) {
  const src = (DRAFT_POOL[poolTheme] && DRAFT_POOL[poolTheme].bySlot[slot]) || DRAFT_POOL.futebol.bySlot[slot];
  const used = getUsedSet(room, mode);
  const keyOf = (item) => `${poolTheme}:${slot}:${item.name}`;

  let fresh = shuffle(src.filter(x => !used.has(keyOf(x))));
  let picked = fresh.slice(0, count);

  // Se acabaram os inéditos nesta posição, limpa só essa posição do histórico e completa
  if (picked.length < count) {
    const prefix = `${poolTheme}:${slot}:`;
    for (const k of Array.from(used)) {
      if (k.startsWith(prefix)) used.delete(k);
    }
    const pickedNames = new Set(picked.map(x => x.name));
    const refill = shuffle(src.filter(x => !pickedNames.has(x.name)));
    picked = [...picked, ...refill].slice(0, count);
  }

  picked.forEach(item => used.add(keyOf(item)));
  return picked.map(x => ({ ...x, slot, positions: [slot] }));
}

function buildShuffledSlotPool(poolTheme, slot, shuffle) {
  const src = (DRAFT_POOL[poolTheme] && DRAFT_POOL[poolTheme].bySlot[slot]) || DRAFT_POOL.futebol.bySlot[slot];
  return shuffle(src.map(x => ({ ...x, slot, positions: [slot] })));
}

// Retorna lista de vagas VAZIAS compatíveis com aquele item para um jogador
function getOpenCompatibleSlots(auction, playerName, item) {
  if (!auction || !item) return [];
  const team = auction.teams[playerName] || [];
  const filled = new Set(team.map(c => c.assignedSlot || c.slot));
  const openSlots = auction.slots.filter(s => !filled.has(s));
  if (openSlots.length === 0) return [];

  if (auction.format === 'completo') {
    const posList = Array.isArray(item.positions) ? item.positions : [slotBase(item.slot)];
    return openSlots.filter(s => posList.includes(slotBase(s)));
  }

  // Modo Reduzido: respeita posição exata + vaga 'Coringa' aceita qualquer jogador!
  const itemPos = item.slot;
  const compat = openSlots.filter(s => s === itemPos || s === 'Coringa');
  return compat;
}

// Deduplica opções equivalentes (ex.: "ZAG 1" e "ZAG 2" -> mostra só "ZAG 1")
function getDistinctSlotChoices(slots) {
  const seen = new Set();
  const out = [];
  for (const s of slots) {
    const b = slotBase(s);
    if (!seen.has(b)) {
      seen.add(b);
      out.push(s);
    }
  }
  return out;
}

function initExtraMode(room, active, helpers) {
  const { drawCard, shuffle } = helpers;

  room.dupla = null;
  room.auction = null;
  room.maleta = null;
  room.timerDraft = null;

  // 1. ACHE SUA DUPLA!
  if (room.mode === 'ache_dupla') {
    const group = drawCard(room, 'ache_dupla', PAIR_GROUPS_DB);
    room.roundData = group;
    room.phase = 'dupla_debate';

    const n = active.length;
    const impCount = n % 2 === 1 ? 1 : 2;
    const pairCount = Math.min(group.cards.length, Math.floor((n - impCount) / 2));
    const chosenCards = shuffle(group.cards).slice(0, pairCount);

    const deck = [];
    chosenCards.forEach(card => {
      deck.push({ role: 'Dupla', card });
      deck.push({ role: 'Dupla', card });
    });
    while (deck.length < n) {
      deck.push({ role: 'Impostor', card: null });
    }
    const dealt = shuffle(deck);

    active.forEach((p, idx) => {
      const d = dealt[idx];
      if (d.role === 'Impostor') {
        p.role = 'Impostor';
        p.word = `Universo: ${group.universe}`;
        p.clue = `Você é o IMPOSTOR! Não tem dupla. Use a dica do universo (${group.universe}) para dar pistas e convencer alguém a apertar a sua mão!`;
        p.extraTag = 'SEM DUPLA';
      } else {
        p.role = 'Dupla';
        p.word = d.card;
        p.clue = `Universo: ${group.universe}. Dê dicas para encontrar quem também tirou "${d.card}" — sem entregar pro Impostor!`;
        p.extraTag = 'ACHE SUA DUPLA';
      }
    });

    room.dupla = {
      universe: group.universe,
      pairCount,
      impostorCount: n - pairCount * 2,
      tips: [],
      handshakes: {},
      revealed: false
    };
    return true;
  }

  // 2. LEILÃO DE TIME! (Reduzido 5v R$50 ou Completo 11v 4-3-3 R$110 com polivalentes!)
  if (room.mode === 'leilao_time') {
    const poolTheme = pickDraftTheme(room.theme);
    const isFull = poolTheme === 'futebol' && room.auctionFormat === 'completo';
    const slots = isFull ? [...FULL_FOOTBALL_SLOTS] : [...DRAFT_POOL[poolTheme].slots];
    const startBudget = isFull ? 110 : 50;

    const teams = {};
    const budgets = {};
    active.forEach(p => {
      teams[p.name] = [];
      budgets[p.name] = startBudget;
      p.role = 'Participante';
      p.word = isFull ? 'Leilão Completo (11)' : 'Leilão Reduzido (5)';
      p.clue = `Você tem R$ ${startBudget} para preencher ${slots.length} vagas sem repetir posição!`;
      p.extraTag = `R$ ${startBudget}`;
    });

    let finalQueue = [];
    if (isFull) {
      // Monta fila bem distribuída garantindo opções suficientes em todas as posições
      const shuffledFull = shuffle(FULL_FOOTBALL_PLAYERS.map(x => ({
        ...x,
        slot: x.positions.join(' / ')
      })));
      finalQueue = shuffledFull;
    } else {
      const queue = [];
      const perSlot = Math.min(6, Math.max(3, active.length + 1));
      slots.forEach(slot => {
        if (slot === 'Coringa') {
          queue.push(...drawUnusedSlotItems(room, 'leilao_time', poolTheme, 'Coringa', Math.max(3, active.length), shuffle));
        } else {
          queue.push(...drawUnusedSlotItems(room, 'leilao_time', poolTheme, slot, perSlot, shuffle));
        }
      });
      finalQueue = shuffle(queue);
    }

    room.roundData = { poolTheme, slots, format: isFull ? 'completo' : 'reduzido' };
    room.phase = 'leilao';
    room.auction = {
      poolTheme,
      format: isFull ? 'completo' : 'reduzido',
      slots,
      startBudget,
      teams,
      budgets,
      queue: finalQueue,
      currentIndex: 0,
      currentBid: 0,
      highestBidder: null,
      passed: [],
      pendingPlacement: null, // { player, item, price, options }
      log: [],
      finished: false
    };
    return true;
  }

  // 3. JOGO DA MALETA! (sempre jogadores + 3 maletas, mín 5; todos abrem -> volta pro 1º decidir!)
  if (room.mode === 'jogo_maleta') {
    const poolTheme = pickDraftTheme(room.theme);
    const slots = DRAFT_POOL[poolTheme].slots;
    const teams = {};
    active.forEach(p => {
      teams[p.name] = [];
      p.role = 'Participante';
      p.word = 'Jogo da Maleta';
      p.clue = 'Todos abrem 1 maleta; depois volta pro 1º decidir se fica ou vai pro choque!';
      p.extraTag = 'MALETAS';
    });

    room.roundData = { poolTheme, slots };
    room.phase = 'maleta';
    room.maleta = {
      poolTheme,
      slots,
      roundIdx: 0,
      teams,
      turnOrder: shuffle(active.map(p => p.name)),
      turnIndex: 0,
      cases: [],
      stage: 'escolher', // 'escolher' | 'decidir' | 'revelar_rodada'
      finished: false
    };
    setupMaletaRound(room, active, shuffle);
    return true;
  }

  // 4. TROQUE PELO TIMER!
  if (room.mode === 'troque_timer') {
    const poolTheme = pickDraftTheme(room.theme);
    const slots = DRAFT_POOL[poolTheme].slots;
    const teams = {};
    active.forEach(p => {
      teams[p.name] = [];
      p.role = 'Participante';
      p.word = 'Troque pelo Timer';
      p.clue = 'Pare o cronômetro o mais perto do alvo para escolher primeiro!';
      p.extraTag = 'CRONÔMETRO';
    });

    room.roundData = { poolTheme, slots };
    room.phase = 'timer_draft';
    room.timerDraft = {
      poolTheme,
      slots,
      roundIdx: 0,
      teams,
      targetMs: 2000,
      shownCard: null,
      mysteryCard: null,
      extraCards: [],
      attempts: {},
      startedAt: {},
      stage: 'cronometro',
      roundWinner: null,
      winnerChoice: null,
      roundSummary: [],
      finished: false
    };
    setupTimerDraftRound(room, active, shuffle);
    return true;
  }

  return false;
}

function setupMaletaRound(room, active, shuffle) {
  const m = room.maleta;
  const slot = m.slots[m.roundIdx];
  // Escala livremente com o número de jogadores (+3 sobrando p/ sempre haver choque!)
  const caseCount = Math.max(5, active.length + 3);
  // Anti-repetição entre jogos: prioriza nomes ainda não sorteados na sala!
  let pool = drawUnusedSlotItems(room, 'jogo_maleta', m.poolTheme, slot, caseCount, shuffle);
  if (pool.length < caseCount) {
    const extras = drawUnusedSlotItems(room, 'jogo_maleta', m.poolTheme, 'Coringa', caseCount - pool.length, shuffle)
      .map(x => ({ ...x, slot }));
    pool = [...pool, ...extras];
  }
  m.cases = pool.slice(0, caseCount).map((item, idx) => ({
    id: idx + 1,
    item,
    status: 'fechada', // 'fechada' | 'aberta_pendente' | 'pegada' | 'descartada'
    owner: null
  }));
  m.turnOrder = shuffle(active.map(p => p.name));
  m.turnIndex = 0;
  m.stage = 'escolher';
}

function setupTimerDraftRound(room, active, shuffle) {
  const td = room.timerDraft;
  const slot = td.slots[td.roundIdx];
  const prevTarget = td.targetMs;
  let nextTarget;
  do {
    nextTarget = 1500 + Math.floor(Math.random() * 6001);
  } while (prevTarget && Math.abs(nextTarget - prevTarget) < 600);
  td.targetMs = nextTarget;
  const pool = drawUnusedSlotItems(room, 'troque_timer', td.poolTheme, slot, Math.max(2, active.length + 1), shuffle);
  td.shownCard = pool[0];
  td.mysteryCard = pool[1];
  td.extraCards = pool.slice(2, Math.max(2, active.length + 1));
  td.attempts = {};
  td.startedAt = {};
  td.stage = 'cronometro';
  td.roundWinner = null;
  td.winnerChoice = null;
  td.roundSummary = [];
}

function serializeExtraState(room) {
  const out = { dupla: null, auction: null, maleta: null, timerDraft: null };

  if (room.mode === 'ache_dupla' && room.dupla) {
    out.dupla = {
      universe: room.dupla.universe,
      pairCount: room.dupla.pairCount,
      impostorCount: room.dupla.impostorCount,
      tips: room.dupla.tips.slice(-40),
      chosenPlayers: Object.keys(room.dupla.handshakes),
      handshakes: room.dupla.revealed ? room.dupla.handshakes : {},
      revealed: room.dupla.revealed
    };
  }

  if (room.mode === 'leilao_time' && room.auction) {
    const a = room.auction;
    const item = a.queue[a.currentIndex] || null;
    const compatByPlayer = {};
    Object.keys(a.teams).forEach(name => {
      compatByPlayer[name] = item ? getDistinctSlotChoices(getOpenCompatibleSlots(a, name, item)) : [];
    });
    out.auction = {
      format: a.format,
      slots: a.slots,
      startBudget: a.startBudget,
      teams: a.teams,
      budgets: a.budgets,
      currentItem: item,
      compatByPlayer,
      currentIndex: a.currentIndex,
      totalItems: a.queue.length,
      currentBid: a.currentBid,
      highestBidder: a.highestBidder,
      passed: a.passed,
      pendingPlacement: a.pendingPlacement,
      log: a.log.slice(-6),
      finished: a.finished
    };
  }

  if (room.mode === 'jogo_maleta' && room.maleta) {
    const m = room.maleta;
    const showAll = m.stage === 'revelar_rodada' || m.finished;
    out.maleta = {
      slots: m.slots,
      roundIdx: m.roundIdx,
      currentSlot: m.slots[m.roundIdx] || '',
      teams: m.teams,
      turnOrder: m.turnOrder,
      turnIndex: m.turnIndex,
      currentPlayer: m.turnOrder[m.turnIndex] || null,
      stage: m.stage,
      // Todos veem qualquer maleta que já foi aberta!
      cases: m.cases.map(c => ({
        id: c.id,
        status: c.status,
        owner: c.owner,
        item: (showAll || c.status !== 'fechada') ? c.item : null
      })),
      finished: m.finished
    };
  }

  if (room.mode === 'troque_timer' && room.timerDraft) {
    const td = room.timerDraft;
    const revealMystery = td.stage === 'revelado' || td.finished;
    out.timerDraft = {
      slots: td.slots,
      roundIdx: td.roundIdx,
      currentSlot: td.slots[td.roundIdx] || '',
      teams: td.teams,
      targetMs: td.targetMs,
      shownCard: td.shownCard,
      mysteryCard: revealMystery ? td.mysteryCard : null,
      stoppedPlayers: Object.keys(td.attempts),
      attempts: td.stage === 'cronometro' ? {} : td.attempts,
      stage: td.stage,
      roundWinner: td.roundWinner,
      winnerChoice: td.winnerChoice,
      roundSummary: td.roundSummary,
      finished: td.finished
    };
  }

  return out;
}

function finishExtraVoting(room, ctx) {
  const { io, broadcastRoom, serializePlayers, getPlayingParticipants, getLivesChampion, clearRoomTimer } = ctx;
  const playing = getPlayingParticipants(room);

  if (room.mode === 'ache_dupla' && room.dupla) {
    room.dupla.revealed = true;
    room.votingRevealed = true;
    clearRoomTimer(room);

    const hs = room.dupla.handshakes;
    const scoreDelta = {};
    const livesDelta = {};
    room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

    const impostors = playing.filter(p => p.role === 'Impostor');
    const impostorNames = impostors.map(p => p.name);
    const matchedPairs = [];
    const matchedSet = new Set();
    const trickedPlayers = [];

    playing.forEach(p => {
      const targetName = hs[p.name];
      if (!targetName) return;
      if (p.role !== 'Impostor' && impostorNames.includes(targetName)) {
        trickedPlayers.push({ victim: p.name, impostor: targetName });
      }
    });

    playing.forEach(p => {
      if (p.role === 'Impostor' || matchedSet.has(p.name)) return;
      const tName = hs[p.name];
      if (!tName) return;
      const target = playing.find(x => x.name === tName);
      if (target && target.role !== 'Impostor' && target.word === p.word && hs[target.name] === p.name) {
        matchedPairs.push({ card: p.word, players: [p.name, target.name] });
        matchedSet.add(p.name);
        matchedSet.add(target.name);
      }
    });

    const impostorWon = trickedPlayers.length > 0;
    if (room.scoringMode === 'vidas') {
      if (impostorWon) {
        playing.forEach(p => {
          if (p.role !== 'Impostor' && !matchedSet.has(p.name) && p.lives > 0) {
            p.lives = Math.max(0, p.lives - 1);
            livesDelta[p.name] = -1;
          }
        });
      } else {
        impostors.forEach(imp => {
          if (imp.lives > 0) {
            imp.lives = Math.max(0, imp.lives - 1);
            livesDelta[imp.name] = -1;
          }
        });
      }
    } else {
      matchedSet.forEach(name => {
        const pl = room.players.find(x => x.name === name);
        if (pl) { pl.score += 2; scoreDelta[pl.name] = 2; }
      });
      trickedPlayers.forEach(({ impostor }) => {
        const imp = room.players.find(x => x.name === impostor);
        if (imp) { imp.score += 3; scoreDelta[imp.name] = (scoreDelta[imp.name] || 0) + 3; }
      });
    }

    const resObj = {
      mode: 'ache_dupla',
      scoringMode: room.scoringMode,
      startingLives: room.startingLives,
      championName: getLivesChampion(room),
      universe: room.dupla.universe,
      impostorName: impostorNames.join(' & '),
      impostorNames,
      impostorWon,
      matchedPairs,
      trickedPlayers,
      handshakes: { ...hs },
      identities: playing.map(p => ({ name: p.name, role: p.role, card: p.role === 'Impostor' ? 'IMPOSTOR' : p.word })),
      scoreDelta,
      livesDelta,
      players: serializePlayers(room)
    };

    room.lastResult = resObj;
    room.phase = 'resultado';
    io.to(room.code).emit('resultado_votacao', resObj);
    broadcastRoom(room);
    return true;
  }

  if (room.mode === 'leilao_time' || room.mode === 'jogo_maleta' || room.mode === 'troque_timer') {
    room.votingRevealed = true;
    clearRoomTimer(room);

    const voteCounts = {};
    playing.forEach(p => { voteCounts[p.name] = 0; });
    Object.values(room.votes).forEach(t => {
      if (voteCounts[t] !== undefined) voteCounts[t]++;
    });

    let maxVotes = 0;
    let mostVoted = [];
    Object.entries(voteCounts).forEach(([name, cnt]) => {
      if (cnt > maxVotes) { maxVotes = cnt; mostVoted = [name]; }
      else if (cnt === maxVotes && cnt > 0) mostVoted.push(name);
    });

    const scoreDelta = {};
    const livesDelta = {};
    room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });
    const pts = mostVoted.length === 1 ? 3 : 2;

    if (maxVotes > 0) {
      if (room.scoringMode === 'vidas') {
        if (mostVoted.length < playing.length) {
          playing.forEach(p => {
            if (!mostVoted.includes(p.name) && p.lives > 0) {
              p.lives = Math.max(0, p.lives - 1);
              livesDelta[p.name] = -1;
            }
          });
        }
      } else {
        mostVoted.forEach(name => {
          const w = room.players.find(p => p.name === name);
          if (w) { w.score += pts; scoreDelta[w.name] = pts; }
        });
      }
    }

    const teams = room.auction ? room.auction.teams : room.maleta ? room.maleta.teams : room.timerDraft ? room.timerDraft.teams : {};
    const resObj = {
      mode: room.mode,
      isDraftResult: true,
      scoringMode: room.scoringMode,
      startingLives: room.startingLives,
      championName: getLivesChampion(room),
      votes: { ...room.votes },
      voteCounts,
      mostVoted,
      isTie: mostVoted.length > 1,
      maxVotes,
      pointsAwarded: maxVotes > 0 ? pts : 0,
      teams,
      scoreDelta,
      livesDelta,
      players: serializePlayers(room)
    };

    room.lastResult = resObj;
    room.phase = 'resultado';
    io.to(room.code).emit('resultado_votacao', resObj);
    broadcastRoom(room);
    return true;
  }

  return false;
}

function registerExtraModeHandlers(socket, ctx) {
  const { io, findRoomBySocketId, isPlayerSpectator, getPlayingParticipants, broadcastRoom, shuffle } = ctx;

  // ==================== ACHE SUA DUPLA ====================
  socket.on('dupla_dica', ({ text }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'ache_dupla' || !room.dupla || room.dupla.revealed) {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    if (isPlayerSpectator(room, player)) return callback && callback({ success: false, error: 'Espectadores não enviam dicas.' });
    const clean = String(text || '').trim().slice(0, 35);
    if (!clean) return callback && callback({ success: false, error: 'Escreva uma palavra-dica!' });
    room.dupla.tips.push({ player: player.name, text: clean });
    io.to(room.code).emit('dupla_dica_nova', { player: player.name, text: clean });
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('dupla_escolher', ({ targetName }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'ache_dupla' || !room.dupla || room.dupla.revealed || room.phase === 'contagem') {
      return callback && callback({ success: false, error: 'Escolha indisponível agora.' });
    }
    if (isPlayerSpectator(room, player)) return callback && callback({ success: false, error: 'Espectadores não escolhem dupla.' });
    if (!targetName) {
      delete room.dupla.handshakes[player.name];
    } else {
      if (targetName === player.name) return callback && callback({ success: false, error: 'Você não pode ser sua própria dupla!' });
      const target = getPlayingParticipants(room).find(p => p.name === targetName);
      if (!target) return callback && callback({ success: false, error: 'Jogador inválido.' });
      room.dupla.handshakes[player.name] = targetName;
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // ==================== LEILÃO DE TIME (com trava de posição & polivalentes!) ====================
  function auctionMaxBid(room, playerName, item) {
    const a = room.auction;
    const compat = getOpenCompatibleSlots(a, playerName, item);
    if (compat.length === 0) return 0;
    const slotsLeft = a.slots.length - (a.teams[playerName] || []).length;
    const budget = a.budgets[playerName] ?? 0;
    return Math.max(0, budget - (slotsLeft - 1));
  }

  function advanceToNextValidAuctionLot(room) {
    const a = room.auction;
    const playing = getPlayingParticipants(room);
    while (a.currentIndex < a.queue.length) {
      const nextItem = a.queue[a.currentIndex];
      const anyoneCanBuy = playing.some(p => auctionMaxBid(room, p.name, nextItem) > 0);
      if (anyoneCanBuy) break;
      a.currentIndex += 1;
    }
    a.currentBid = 0;
    a.highestBidder = null;
    a.passed = [];

    const anyoneLeft = playing.some(p => (a.teams[p.name] || []).length < a.slots.length && (a.budgets[p.name] ?? 0) > 0);
    if (a.currentIndex >= a.queue.length || !anyoneLeft) {
      a.finished = true;
      room.phase = 'draft_votacao';
    }
  }

  function finalizeAuctionPurchase(room, buyerName, item, price, assignedSlot) {
    const a = room.auction;
    a.teams[buyerName].push({ ...item, assignedSlot, slot: assignedSlot, price });
    a.budgets[buyerName] = Math.max(0, a.budgets[buyerName] - price);
    a.log.push(`🔨 ${buyerName} levou ${item.name} (${assignedSlot}) por R$ ${price}!`);
    io.to(room.code).emit('leilao_vendido', { buyer: buyerName, item: { ...item, slot: assignedSlot }, price });
    a.pendingPlacement = null;
    a.currentIndex += 1;
    advanceToNextValidAuctionLot(room);
    broadcastRoom(room);
  }

  function advanceAuctionLot(room) {
    const a = room.auction;
    if (a.pendingPlacement) return;
    const item = a.queue[a.currentIndex];
    if (item && a.highestBidder) {
      const openCompat = getOpenCompatibleSlots(a, a.highestBidder, item);
      const distinct = getDistinctSlotChoices(openCompat);
      if (distinct.length > 1) {
        // Jogador polivalente: vencedor escolhe em qual vaga encaixar!
        a.pendingPlacement = {
          player: a.highestBidder,
          item,
          price: a.currentBid,
          options: distinct
        };
        broadcastRoom(room);
        return;
      }
      const chosenSlot = openCompat[0] || item.slot;
      finalizeAuctionPurchase(room, a.highestBidder, item, a.currentBid, chosenSlot);
      return;
    }
    if (item) {
      a.log.push(`💨 Ninguém quis ${item.name}!`);
    }
    a.currentIndex += 1;
    advanceToNextValidAuctionLot(room);
    broadcastRoom(room);
  }

  function checkAuctionAutoHammer(room) {
    const a = room.auction;
    const item = a.queue[a.currentIndex];
    if (!item || a.pendingPlacement) return;
    const playing = getPlayingParticipants(room);
    const eligible = playing.filter(p => auctionMaxBid(room, p.name, item) > 0);
    const activeBidders = eligible.filter(p => !a.passed.includes(p.name));
    if (activeBidders.length === 0) {
      advanceAuctionLot(room);
      return;
    }
    if (a.highestBidder) {
      const challengers = activeBidders.filter(p => p.name !== a.highestBidder && auctionMaxBid(room, p.name, item) > a.currentBid);
      if (challengers.length === 0) {
        advanceAuctionLot(room);
      }
    }
  }

  socket.on('leilao_lance', ({ amount }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'leilao_time' || !room.auction || room.auction.finished || room.phase !== 'leilao') {
      return callback && callback({ success: false, error: 'Leilão indisponível.' });
    }
    const a = room.auction;
    if (a.pendingPlacement) return callback && callback({ success: false, error: `Aguarde ${a.pendingPlacement.player} escolher a posição!` });
    if (isPlayerSpectator(room, player)) return callback && callback({ success: false, error: 'Espectadores não dão lances.' });
    if (a.passed.includes(player.name)) return callback && callback({ success: false, error: 'Você já passou este lote.' });
    if (a.highestBidder === player.name) return callback && callback({ success: false, error: 'Seu lance já é o maior!' });

    const item = a.queue[a.currentIndex];
    const compat = getOpenCompatibleSlots(a, player.name, item);
    if (compat.length === 0) {
      return callback && callback({ success: false, error: `Você não tem vaga aberta compatível com ${item.name} (${item.slot})!` });
    }

    const bid = Math.floor(Number(amount));
    const maxAllowed = auctionMaxBid(room, player.name, item);
    if (!Number.isFinite(bid) || bid <= a.currentBid) {
      return callback && callback({ success: false, error: `O lance precisa ser maior que R$ ${a.currentBid}.` });
    }
    if (bid > maxAllowed) {
      return callback && callback({ success: false, error: `Lance máximo permitido para fechar suas vagas: R$ ${maxAllowed}.` });
    }

    a.currentBid = bid;
    a.highestBidder = player.name;
    io.to(room.code).emit('leilao_novo_lance', { player: player.name, bid });
    checkAuctionAutoHammer(room);
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('leilao_encaixar', ({ slot }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'leilao_time' || !room.auction || !room.auction.pendingPlacement) {
      return callback && callback({ success: false, error: 'Nenhuma escolha de posição pendente.' });
    }
    const pp = room.auction.pendingPlacement;
    if (pp.player !== player.name && !player.isHost) {
      return callback && callback({ success: false, error: `Aguarde ${pp.player} escolher a posição!` });
    }
    const valid = pp.options.includes(slot) ? slot : pp.options[0];
    finalizeAuctionPurchase(room, pp.player, pp.item, pp.price, valid);
    if (callback) callback({ success: true });
  });

  socket.on('leilao_passar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'leilao_time' || !room.auction || room.auction.finished || room.phase !== 'leilao') {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    const a = room.auction;
    if (a.pendingPlacement) return callback && callback({ success: false, error: 'Aguarde a escolha da posição.' });
    if (a.highestBidder === player.name) return callback && callback({ success: false, error: 'Você já está vencendo este lote!' });
    if (!a.passed.includes(player.name)) a.passed.push(player.name);
    checkAuctionAutoHammer(room);
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('leilao_martelo', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'leilao_time' || !room.auction || room.auction.finished) {
      return callback && callback({ success: false, error: 'Apenas o host pode bater o martelo.' });
    }
    advanceAuctionLot(room);
    if (callback) callback({ success: true });
  });

  socket.on('leilao_ir_votacao', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'leilao_time' || !room.auction) {
      return callback && callback({ success: false, error: 'Apenas o host pode encerrar o leilão.' });
    }
    room.auction.pendingPlacement = null;
    room.auction.finished = true;
    room.phase = 'draft_votacao';
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // ==================== JOGO DA MALETA (todos abrem -> volta pro 1º decidir Ficar ou Choque manual!) ====================
  socket.on('maleta_abrir', ({ caseId }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'jogo_maleta' || !room.maleta || room.maleta.finished || room.maleta.stage !== 'escolher') {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    const m = room.maleta;
    if (m.turnOrder[m.turnIndex] !== player.name) {
      return callback && callback({ success: false, error: 'Não é sua vez de escolher maleta!' });
    }
    const target = m.cases.find(c => c.id === Number(caseId) && c.status === 'fechada');
    if (!target) return callback && callback({ success: false, error: 'Maleta indisponível.' });

    target.status = 'aberta_pendente';
    target.owner = player.name;
    io.to(room.code).emit('maleta_aberta', { player: player.name, caseId: target.id, item: target.item });

    m.turnIndex += 1;
    if (m.turnIndex >= m.turnOrder.length) {
      // TODOS já abriram! Volta pro 1º jogador decidir Ficar ou Ir pro Choque!
      m.stage = 'decidir';
      m.turnIndex = 0;
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('maleta_decidir', ({ action, targetCaseId }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'jogo_maleta' || !room.maleta || room.maleta.finished || room.maleta.stage !== 'decidir') {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    const m = room.maleta;
    if (m.turnOrder[m.turnIndex] !== player.name) {
      return callback && callback({ success: false, error: 'Não é sua vez de decidir!' });
    }
    const pending = m.cases.find(c => c.owner === player.name && c.status === 'aberta_pendente');
    if (!pending) return callback && callback({ success: false, error: 'Sua maleta inicial não foi encontrada.' });

    if (action === 'trocar') {
      const chosen = m.cases.find(c => c.id === Number(targetCaseId) && c.status === 'fechada');
      if (!chosen) {
        return callback && callback({ success: false, error: 'Clique em uma maleta fechada para ir pro choque!' });
      }
      pending.status = 'descartada';
      pending.owner = null;
      chosen.status = 'pegada';
      chosen.owner = player.name;
      m.teams[player.name].push(chosen.item);
      io.to(room.code).emit('maleta_decisao', { player: player.name, shocked: true, item: chosen.item, dropped: pending.item, caseId: chosen.id });
    } else {
      pending.status = 'pegada';
      pending.owner = player.name;
      m.teams[player.name].push(pending.item);
      io.to(room.code).emit('maleta_decisao', { player: player.name, shocked: false, item: pending.item });
    }

    m.turnIndex += 1;
    if (m.turnIndex >= m.turnOrder.length) {
      m.stage = 'revelar_rodada';
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('maleta_proxima', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'jogo_maleta' || !room.maleta || room.maleta.finished) {
      return callback && callback({ success: false, error: 'Apenas o host pode avançar.' });
    }
    const m = room.maleta;
    m.roundIdx += 1;
    if (m.roundIdx >= m.slots.length) {
      m.finished = true;
      room.phase = 'draft_votacao';
    } else {
      setupMaletaRound(room, getPlayingParticipants(room), shuffle);
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // ==================== TROQUE PELO TIMER (medido no servidor — anti-trapaça) ====================
  function finalizeTimerCronometro(room) {
    const td = room.timerDraft;
    const playing = getPlayingParticipants(room);
    const ranked = playing.map(p => {
      const att = td.attempts[p.name];
      return { name: p.name, diffMs: att ? att.diffMs : 999999 };
    }).sort((a, b) => a.diffMs - b.diffMs);

    td.roundWinner = ranked[0] ? ranked[0].name : null;
    td.stage = 'escolher';
    io.to(room.code).emit('timer_vencedor_rodada', { winner: td.roundWinner, targetMs: td.targetMs, attempts: td.attempts });
    broadcastRoom(room);
  }

  socket.on('timer_iniciar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'troque_timer' || !room.timerDraft || room.timerDraft.stage !== 'cronometro') {
      return callback && callback({ success: false, error: 'Cronômetro não está ativo.' });
    }
    if (isPlayerSpectator(room, player)) return callback && callback({ success: false, error: 'Espectadores não participam.' });
    const td = room.timerDraft;
    if (td.attempts[player.name]) return callback && callback({ success: false, error: 'Você já parou o cronômetro!' });
    if (!td.startedAt) td.startedAt = {};
    if (!td.startedAt[player.name]) {
      td.startedAt[player.name] = Date.now();
    }
    if (callback) callback({ success: true });
  });

  socket.on('timer_parar', (_payload, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'troque_timer' || !room.timerDraft || room.timerDraft.stage !== 'cronometro') {
      return callback && callback({ success: false, error: 'Cronômetro não está ativo.' });
    }
    if (isPlayerSpectator(room, player)) return callback && callback({ success: false, error: 'Espectadores não participam.' });
    const td = room.timerDraft;
    if (td.attempts[player.name]) return callback && callback({ success: false, error: 'Você já parou o cronômetro!' });

    // Ignora qualquer tempo enviado pelo cliente e mede estritamente pelo relógio do servidor
    const started = td.startedAt && td.startedAt[player.name];
    if (!started) {
      return callback && callback({ success: false, error: 'Inicie o cronômetro antes de parar!' });
    }
    const ms = Math.min(20000, Math.max(0, Date.now() - started));
    td.attempts[player.name] = { elapsedMs: ms, diffMs: Math.abs(ms - td.targetMs) };

    const playing = getPlayingParticipants(room);
    if (playing.every(p => Boolean(td.attempts[p.name]))) {
      finalizeTimerCronometro(room);
    } else {
      broadcastRoom(room);
    }
    if (callback) callback({ success: true, elapsedMs: ms });
  });

  socket.on('timer_fechar_cronometro', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'troque_timer' || !room.timerDraft || room.timerDraft.stage !== 'cronometro') {
      return callback && callback({ success: false, error: 'Apenas o host pode fechar o cronômetro.' });
    }
    finalizeTimerCronometro(room);
    if (callback) callback({ success: true });
  });

  socket.on('timer_escolher', ({ choice }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'troque_timer' || !room.timerDraft || room.timerDraft.stage !== 'escolher') {
      return callback && callback({ success: false, error: 'Escolha indisponível.' });
    }
    const td = room.timerDraft;
    if (td.roundWinner !== player.name && !player.isHost) {
      return callback && callback({ success: false, error: `Aguarde ${td.roundWinner} escolher!` });
    }

    const pickMystery = choice === 'misteriosa';
    td.winnerChoice = pickMystery ? 'misteriosa' : 'revelada';
    const winnerCard = pickMystery ? td.mysteryCard : td.shownCard;
    const secondCard = pickMystery ? td.shownCard : td.mysteryCard;

    const playing = getPlayingParticipants(room);
    const ranked = playing.map(p => ({
      name: p.name,
      diffMs: td.attempts[p.name] ? td.attempts[p.name].diffMs : 999999
    })).sort((a, b) => a.diffMs - b.diffMs);

    const cardsForRank = [winnerCard, secondCard, ...td.extraCards];
    td.roundSummary = [];
    ranked.forEach((entry, idx) => {
      const card = cardsForRank[idx] || td.extraCards[idx % Math.max(1, td.extraCards.length)] || secondCard;
      td.teams[entry.name].push(card);
      td.roundSummary.push({ player: entry.name, card, isWinner: idx === 0 });
    });

    td.stage = 'revelado';
    io.to(room.code).emit('timer_rodada_revelada', {
      winner: td.roundWinner,
      choice: td.winnerChoice,
      mysteryCard: td.mysteryCard,
      summary: td.roundSummary
    });
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('timer_proxima', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'troque_timer' || !room.timerDraft || room.timerDraft.finished) {
      return callback && callback({ success: false, error: 'Apenas o host pode avançar.' });
    }
    const td = room.timerDraft;
    td.roundIdx += 1;
    if (td.roundIdx >= td.slots.length) {
      td.finished = true;
      room.phase = 'draft_votacao';
    } else {
      setupTimerDraftRound(room, getPlayingParticipants(room), shuffle);
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });
}

/**
 * Limpa referências a um jogador removido (saída, kick ou expiração de 30s)
 * nos modos Maleta, Troque pelo Timer, Ache Sua Dupla e Leilão, evitando travamentos.
 */
function handleExtraPlayerRemoved(room, playerName, { io, getPlayingParticipants }) {
  // 1) Jogo da Maleta: remove da fila de turnos, devolve maleta pendente e avança fase se necessário
  if (room.maleta && !room.maleta.finished) {
    const m = room.maleta;
    delete m.teams[playerName];

    // Se saiu segurando uma maleta aberta pendente, devolve ela para o jogo como fechada
    m.cases.forEach(c => {
      if (c.owner === playerName && c.status === 'aberta_pendente') {
        c.status = 'fechada';
        c.owner = null;
      }
    });

    const idx = m.turnOrder.indexOf(playerName);
    if (idx !== -1) {
      m.turnOrder.splice(idx, 1);
      if (idx < m.turnIndex) {
        m.turnIndex = Math.max(0, m.turnIndex - 1);
      }
    }

    if (m.stage === 'escolher' && m.turnIndex >= m.turnOrder.length) {
      if (m.turnOrder.length > 0) {
        m.stage = 'decidir';
        m.turnIndex = 0;
      } else {
        m.stage = 'revelar_rodada';
      }
    } else if (m.stage === 'decidir' && m.turnIndex >= m.turnOrder.length) {
      m.stage = 'revelar_rodada';
    }
  }

  // 2) Troque pelo Timer: limpa tentativa/time e destrava cronômetro ou escolha do vencedor
  if (room.timerDraft && !room.timerDraft.finished) {
    const td = room.timerDraft;
    delete td.teams[playerName];
    delete td.attempts[playerName];
    if (td.startedAt) delete td.startedAt[playerName];
    td.roundSummary = (td.roundSummary || []).filter(s => s.player !== playerName);

    const playing = getPlayingParticipants(room);
    if (playing.length > 0) {
      if (td.stage === 'cronometro' && playing.every(p => Boolean(td.attempts[p.name]))) {
        const ranked = playing.map(p => ({
          name: p.name,
          diffMs: td.attempts[p.name] ? td.attempts[p.name].diffMs : 999999
        })).sort((a, b) => a.diffMs - b.diffMs);
        td.roundWinner = ranked[0] ? ranked[0].name : null;
        td.stage = 'escolher';
        io.to(room.code).emit('timer_vencedor_rodada', {
          winner: td.roundWinner,
          targetMs: td.targetMs,
          attempts: td.attempts
        });
      } else if (td.stage === 'escolher' && td.roundWinner === playerName) {
        const ranked = playing.map(p => ({
          name: p.name,
          diffMs: td.attempts[p.name] ? td.attempts[p.name].diffMs : 999999
        })).sort((a, b) => a.diffMs - b.diffMs);
        td.roundWinner = ranked[0] ? ranked[0].name : null;
      }
    }
  }

  // 3) Ache Sua Dupla: remove apertos de mão do jogador e os que apontavam para ele
  if (room.dupla && !room.dupla.revealed) {
    delete room.dupla.handshakes[playerName];
    Object.entries(room.dupla.handshakes).forEach(([from, to]) => {
      if (to === playerName) delete room.dupla.handshakes[from];
    });
  }

  // 4) Leilão: remove do time/lances e cancela encaixe pendente se era dele
  if (room.auction && !room.auction.finished) {
    const a = room.auction;
    delete a.teams[playerName];
    delete a.budgets[playerName];
    a.passed = a.passed.filter(n => n !== playerName);
    if (a.highestBidder === playerName) {
      a.highestBidder = null;
      a.currentBid = 0;
    }
    if (a.pendingPlacement && a.pendingPlacement.player === playerName) {
      a.pendingPlacement = null;
      a.currentIndex += 1;
      a.currentBid = 0;
      a.highestBidder = null;
      a.passed = [];
      if (a.currentIndex >= a.queue.length) {
        a.finished = true;
        room.phase = 'draft_votacao';
      }
    }
  }
}

module.exports = {
  initExtraMode,
  serializeExtraState,
  finishExtraVoting,
  registerExtraModeHandlers,
  handleExtraPlayerRemoved
};
