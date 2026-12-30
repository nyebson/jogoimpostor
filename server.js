const express = require('express');
const http = require('http');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const path = require('path');
const { createRoomStore } = require('./server/persistence');
const {
  SECRET_QUESTIONS,
  DRAWING_WORDS,
  WORD_PAIRS,
  LOCATIONS_DB,
  CATEGORIES_DB,
  MOVIES_DB,
  FORBIDDEN_ROUNDS,
  LETTER_PROMPTS,
  WORD_QUESTIONS_DB,
  pickByTheme,
  keyOfItem
} = require('./data/content');
const {
  isAIConfigured,
  isAIPinConfigured,
  verifyAIPin,
  generateCardsWithGemini,
  sanitizeCard
} = require('./data/aiGenerator');
const {
  initExtraMode,
  serializeExtraState,
  finishExtraVoting,
  registerExtraModeHandlers,
  handleExtraPlayerRemoved
} = require('./server/extraModes');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Salas em memória + persistência em disco (sobrevive a reinícios do servidor)
const rooms = new Map();
const roomStore = createRoomStore();
roomStore.loadRooms(rooms);

// Endpoint de saúde (útil para Render / monitoramento)
app.get('/health', (req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Geração local de QR Code para convite no lobby (zero dependência de API externa)
app.get('/api/qr', async (req, res) => {
  try {
    const rawCode = String(req.query.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!rawCode) return res.status(400).send('Código inválido');
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const inviteUrl = `${proto}://${host}/?sala=${encodeURIComponent(rawCode)}`;
    const svg = await QRCode.toString(inviteUrl, {
      type: 'svg',
      margin: 1,
      width: 220,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  } catch (err) {
    console.error('[ERRO /api/qr]', err.message);
    res.status(500).send('Erro ao gerar QR Code');
  }
});

// Servir arquivos estáticos da pasta public
app.use(express.static(path.join(__dirname, 'public')));

// Rota padrão para servir a SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const VALID_MODES = [
  'pergunta_secreta',
  'palavra_pergunta',
  'impostor_desenho',
  'palavra_secreta',
  'locais_funcoes',
  'categoria_item',
  'filmes_series',
  'palavra_proibida',
  'melhor_letra',
  'ache_dupla',
  'leilao_time',
  'jogo_maleta',
  'troque_timer'
];
const VALID_THEMES = ['misto', 'futebol', 'geral'];
const VALID_TIMER_OPTIONS = [45, 60, 90, 120];
const VALID_SCORING_MODES = ['pontos', 'vidas'];
const DEFAULT_LIVES = 3;
const RECONNECT_GRACE_MS = 30_000;

function generateSessionId() {
  return crypto.randomBytes(12).toString('hex');
}

function getActivePlayers(room) {
  if (room.scoringMode === 'vidas') {
    return room.players.filter(p => (p.lives ?? room.startingLives) > 0);
  }
  return room.players;
}

function isPlayerSpectator(room, player) {
  return Boolean(room && player && room.state === 'jogando' && player.role === 'Espectador');
}

function getLivesChampion(room) {
  if (room.scoringMode !== 'vidas') return null;
  const alive = room.players.filter(p => (p.lives ?? room.startingLives) > 0);
  if (alive.length === 1 && room.players.length >= 2) return alive[0].name;
  return null;
}

function serializePlayers(room) {
  return room.players.map(p => ({
    name: p.name,
    isHost: p.isHost,
    score: p.score,
    lives: p.lives ?? room.startingLives,
    disconnected: Boolean(p.disconnected),
    isSpectator: room.state === 'jogando'
      ? p.role === 'Espectador'
      : (room.scoringMode === 'vidas' && (p.lives ?? room.startingLives) <= 0)
  }));
}

// Normaliza texto para comparação (remove acentos, caixa e pontuação extra)
function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function minPlayersForMode(mode) {
  if (mode === 'ache_dupla') return 5;
  if (['palavra_proibida', 'melhor_letra', 'leilao_time', 'jogo_maleta', 'troque_timer'].includes(mode)) return 2;
  return 3;
}

function isPartyOrDraftMode(mode) {
  return ['palavra_proibida', 'melhor_letra', 'leilao_time', 'jogo_maleta', 'troque_timer'].includes(mode);
}

// Gera código único de 4 caracteres
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(code));
  return code;
}

// Embaralha cópia de um array (Fisher-Yates)
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Localiza sala e jogador a partir do socket.id
function findRoomBySocketId(socketId) {
  for (const [, room] of rooms.entries()) {
    const player = room.players.find(p => p.id === socketId);
    if (player) return { room, player };
  }
  return { room: null, player: null };
}

function getPlayingParticipants(room) {
  return room.players.filter(p => p.role !== 'Espectador');
}

// Monta estado público seguro da sala para enviar aos clientes
function serializeRoom(room) {
  const playing = room.state === 'jogando' ? getPlayingParticipants(room) : getActivePlayers(room);
  const pendingOthers = Math.max(1, playing.length - 1);

  return {
    code: room.code,
    state: room.state,
    phase: room.phase,
    mode: room.mode,
    theme: room.theme,
    secretVoting: room.secretVoting,
    debateSeconds: room.debateSeconds,
    scoringMode: room.scoringMode,
    startingLives: room.startingLives,
    impostorCount: room.impostorCount,
    auctionFormat: room.auctionFormat || 'reduzido',
    roundNumber: room.roundNumber,
    aiEnabled: isAIConfigured(),
    aiPinConfigured: isAIPinConfigured(),
    customDeckCount: (room.customDecks[room.mode] || []).length,
    customDeckCounts: Object.fromEntries(VALID_MODES.map(m => [m, (room.customDecks[m] || []).length])),
    historyCount: room.usedKeysByMode[room.mode] ? room.usedKeysByMode[room.mode].size : 0,
    isCustomRound: Boolean(room.roundData && room.roundData.custom),
    isAiRound: Boolean(room.roundData && room.roundData.ai),
    activeCount: playing.length,
    speakingOrder: room.speakingOrder,
    timer: room.timer,
    answersRevealed: room.answersRevealed,
    answeredPlayers: Object.keys(room.answers),
    answers: room.answersRevealed ? room.answers : {},
    mainQuestion: room.answersRevealed && room.mode === 'pergunta_secreta' && room.roundData
      ? room.roundData.civil
      : null,
    roundTopic: room.roundData && room.roundData.topic ? room.roundData.topic : null,
    roundVariant: room.roundData && room.roundData.variant ? room.roundData.variant : null,
    candidateLocations: room.mode === 'locais_funcoes' && room.roundData && Array.isArray(room.roundData.candidateLocations)
      ? room.roundData.candidateLocations
      : null,
    votedPlayers: Object.keys(room.votes),
    votes: (room.votingRevealed || !room.secretVoting) ? room.votes : {},
    votingRevealed: room.votingRevealed,
    drawing: room.mode === 'impostor_desenho' ? {
      turnOrder: room.drawing.turnOrder,
      turnIndex: room.drawing.turnIndex,
      currentDrawer: room.drawing.turnOrder[room.drawing.turnIndex] || null,
      totalTurns: room.drawing.totalTurns,
      maxTurns: room.drawing.maxTurns,
      strokeCount: room.drawing.strokes.length
    } : null,
    forbidden: room.mode === 'palavra_proibida' && room.forbidden ? {
      category: room.forbidden.category,
      turnOrder: room.forbidden.turnOrder,
      turnIndex: room.forbidden.turnIndex,
      currentPlayer: room.forbidden.turnOrder[room.forbidden.turnIndex] || null,
      spoken: room.forbidden.spoken,
      pending: room.forbidden.pending ? {
        player: room.forbidden.pending.player,
        word: room.forbidden.pending.word,
        votes: room.forbidden.pending.votes,
        needed: Math.floor(pendingOthers / 2) + 1
      } : null,
      finished: room.forbidden.finished,
      outcome: room.forbidden.outcome,
      winnerName: room.forbidden.winnerName,
      loserName: room.forbidden.loserName,
      correctDisplay: room.forbidden.finished ? room.roundData.correctDisplay : null,
      forbiddenDisplay: room.forbidden.finished ? room.roundData.forbiddenDisplay : null
    } : null,
    letter: room.mode === 'melhor_letra' && room.letter ? {
      prompt: room.letter.prompt,
      letter: room.letter.letter,
      entries: room.letter.entries,
      finished: room.letter.finished
    } : null,
    secretWord: room.mode === 'palavra_secreta' && room.secretWord ? {
      turnOrder: room.secretWord.turnOrder,
      turnIndex: room.secretWord.turnIndex,
      currentPlayer: room.secretWord.turnOrder[room.secretWord.turnIndex] || null,
      roundNum: room.secretWord.roundNum,
      maxRounds: room.secretWord.maxRounds,
      clues: room.secretWord.clues,
      finished: room.secretWord.finished
    } : null,
    wordQuestion: room.mode === 'palavra_pergunta' && room.wordQuestion ? (() => {
      const wq = room.wordQuestion;
      const ri = wq.roundIdx;
      const curAns = wq.answersByRound[ri] || {};
      return {
        roundIdx: ri,
        totalRounds: wq.questions.length,
        currentQuestion: wq.questions[ri] || '',
        questions: wq.questions,
        answeredPlayers: Object.keys(curAns),
        revealedRounds: wq.revealedRounds,
        answersByRound: wq.answersByRound.map((obj, idx) => wq.revealedRounds[idx] ? obj : {})
      };
    })() : null,
    ...serializeExtraState(room),
    players: serializePlayers(room)
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit('sala_atualizada', serializeRoom(room));
  roomStore.scheduleSave(rooms);
}

function buildReconnectPrivateState(room, player) {
  const privateState = {};
  if (room.state === 'jogando') {
    privateState.gameStart = buildPrivateStartPayload(room, player);
    if (room.mode === 'pergunta_secreta' && room.answersRevealed) {
      privateState.answersReveal = {
        mainQuestion: room.roundData.civil,
        answers: room.answers,
        youAreImpostor: player.role === 'Impostor',
        yourQuestion: player.word
      };
    }
    if (room.mode === 'impostor_desenho') {
      privateState.strokes = room.drawing.strokes;
    }
    if (room.phase === 'resultado' && room.lastResult) {
      privateState.lastResult = room.lastResult;
    }
    if (room.votes[player.name]) {
      privateState.myVote = room.votes[player.name];
    }
    if (room.dupla && room.dupla.handshakes[player.name]) {
      privateState.myHandshake = room.dupla.handshakes[player.name];
    }
  }
  return privateState;
}

function sendCustomDecksToHost(room) {
  const host = room.players.find(p => p.isHost);
  if (!host || host.disconnected) return;
  io.to(host.id).emit('custom_decks_atualizados', {
    customDecks: room.customDecks
  });
}

function broadcastVotes(room) {
  io.to(room.code).emit('votos_atualizados', {
    secretVoting: room.secretVoting,
    votingRevealed: room.votingRevealed,
    votedPlayers: Object.keys(room.votes),
    votes: (room.votingRevealed || !room.secretVoting) ? room.votes : {}
  });
}

function clearRoomTimer(room) {
  if (room.timerTimeout) {
    clearTimeout(room.timerTimeout);
    room.timerTimeout = null;
  }
  room.timer = {
    running: false,
    endsAt: null,
    duration: room.debateSeconds
  };
}

function clearCountdownTimer(room) {
  if (room.countdownTimeout) {
    clearTimeout(room.countdownTimeout);
    room.countdownTimeout = null;
  }
}

function buildPrivateStartPayload(room, p) {
  const isSpectator = p.role === 'Espectador';
  const isBlind = !isSpectator && (room.mode === 'pergunta_secreta' || room.mode === 'palavra_secreta' || room.mode === 'palavra_pergunta');
  const isParty = isPartyOrDraftMode(room.mode);
  return {
    mode: room.mode,
    phase: room.phase,
    blindMode: isBlind,
    isPartyMode: isParty,
    isSpectator,
    role: isBlind ? 'Participante' : p.role,
    word: p.word,
    clue: p.clue,
    extraTag: p.extraTag
  };
}

// Sorteia carta: prioriza fila do Baralho da Galera/IA; senão pega carta inédita do banco padrão
function drawCard(room, mode, list) {
  if (!room.usedKeysByMode[mode]) {
    room.usedKeysByMode[mode] = new Set();
  }
  const usedSet = room.usedKeysByMode[mode];

  // 1. Prioriza cartas cadastradas no Baralho da Galera ou geradas pela IA
  const customQueue = room.customDecks[mode];
  if (Array.isArray(customQueue) && customQueue.length > 0) {
    const customItem = customQueue.shift();
    sendCustomDecksToHost(room);
    return customItem;
  }

  // 2. Sorteia do banco padrão evitando repetir até esgotar todas as cartas do tema/modo
  const { item, exhausted } = pickByTheme(list, room.theme, usedSet);
  if (exhausted) {
    usedSet.clear();
  }
  const key = keyOfItem(item);
  if (key) {
    usedSet.add(key);
    const host = room.players.find(p => p.isHost);
    if (host && !host.disconnected) {
      io.to(host.id).emit('carta_usada', { mode, key, reset: exhausted });
    }
  }
  return item;
}

function getCorrectSecretAnswer(room) {
  const d = room.roundData;
  if (!d) return '';
  switch (room.mode) {
    case 'pergunta_secreta': return d.civil;
    case 'palavra_pergunta': return d.civil;
    case 'impostor_desenho': return d.word;
    case 'palavra_secreta': return d.civil;
    case 'locais_funcoes': return d.location;
    case 'categoria_item': return d.item;
    case 'filmes_series': return d.title;
    default: return '';
  }
}

function getImpostorInfoToShow(room) {
  const d = room.roundData;
  if (!d) return '';
  switch (room.mode) {
    case 'pergunta_secreta': return d.impostor;
    case 'palavra_pergunta': return d.impostor;
    case 'impostor_desenho': return `Dica: ${d.hint}`;
    case 'palavra_secreta': return d.impostor;
    case 'locais_funcoes': return `Não sabia o local (tinha 6 opções de locais)`;
    case 'categoria_item': return `Dica: ${d.hint || d.category}`;
    case 'filmes_series': return `Dica: ${d.genre} (${d.year})${d.hint ? ` — ${d.hint}` : ''}`;
    default: return '';
  }
}

function emitAnswersRevealed(room) {
  room.players.forEach(p => {
    if (p.disconnected) return;
    const isImp = p.role === 'Impostor';
    io.to(p.id).emit('respostas_reveladas', {
      mainQuestion: room.roundData.civil,
      answers: room.answers,
      youAreImpostor: isImp,
      yourQuestion: p.word
    });
  });
}

// Finaliza o cálculo e emite resultado direto
function finishVotingReveal(room) {
  if (!rooms.has(room.code) || room.state !== 'jogando') return;

  // Delega para os modos extras (Ache Sua Dupla + Leilão / Maleta / Troque pelo Timer)
  if (finishExtraVoting(room, { io, broadcastRoom, serializePlayers, getPlayingParticipants, getLivesChampion, clearRoomTimer })) {
    return;
  }

  room.votingRevealed = true;
  clearRoomTimer(room);

  const playing = getPlayingParticipants(room);
  const voteCounts = {};
  playing.forEach(p => {
    voteCounts[p.name] = 0;
  });

  Object.values(room.votes).forEach(targetName => {
    if (voteCounts[targetName] !== undefined) {
      voteCounts[targetName]++;
    }
  });

  let maxVotes = 0;
  let mostVotedPlayers = [];
  Object.entries(voteCounts).forEach(([name, count]) => {
    if (count > maxVotes) {
      maxVotes = count;
      mostVotedPlayers = [name];
    } else if (count === maxVotes && count > 0) {
      mostVotedPlayers.push(name);
    }
  });

  // Caso especial: votação de vencedor no modo "Melhor por Letra!"
  if (room.mode === 'melhor_letra') {
    const scoreDelta = {};
    const livesDelta = {};
    room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });
    const pts = mostVotedPlayers.length === 1 ? 3 : 2;
    if (maxVotes > 0) {
      if (room.scoringMode === 'vidas') {
        if (mostVotedPlayers.length < playing.length) {
          playing.forEach(p => {
            if (!mostVotedPlayers.includes(p.name) && p.lives > 0) {
              p.lives = Math.max(0, p.lives - 1);
              livesDelta[p.name] = -1;
            }
          });
        }
      } else {
        mostVotedPlayers.forEach(name => {
          const winner = room.players.find(p => p.name === name);
          if (winner) {
            winner.score += pts;
            scoreDelta[winner.name] = pts;
          }
        });
      }
    }

    const letterResult = {
      mode: 'melhor_letra',
      scoringMode: room.scoringMode,
      startingLives: room.startingLives,
      championName: getLivesChampion(room),
      votes: { ...room.votes },
      voteCounts,
      mostVoted: mostVotedPlayers,
      isTie: mostVotedPlayers.length > 1,
      maxVotes,
      letter: room.letter ? room.letter.letter : '',
      prompt: room.letter ? room.letter.prompt : '',
      entries: room.letter ? room.letter.entries : [],
      scoreDelta,
      livesDelta,
      pointsAwarded: maxVotes > 0 ? pts : 0,
      players: serializePlayers(room)
    };

    room.lastResult = letterResult;
    room.phase = 'resultado';
    if (room.letter) room.letter.finished = true;

    io.to(room.code).emit('resultado_votacao', letterResult);
    broadcastRoom(room);
    return;
  }

  // Suporta 1 ou 2 Impostores!
  const impostors = playing.filter(p => p.role === 'Impostor');
  const impostorNames = impostors.map(p => p.name);
  const impostorLabel = impostorNames.join(' & ');

  // Considerado pego se o ÚNICO mais votado for um Impostor (empate salva os Impostores!)
  const isTie = mostVotedPlayers.length > 1;
  const caughtName = (mostVotedPlayers.length === 1 && impostorNames.includes(mostVotedPlayers[0]))
    ? mostVotedPlayers[0]
    : null;
  const wasImpostorCaught = Boolean(caughtName);

  const scoreDelta = {};
  const livesDelta = {};
  room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

  if (room.scoringMode === 'vidas') {
    if (wasImpostorCaught) {
      const caughtPlayer = room.players.find(p => p.name === caughtName);
      if (caughtPlayer && caughtPlayer.lives > 0) {
        caughtPlayer.lives = Math.max(0, caughtPlayer.lives - 1);
        livesDelta[caughtPlayer.name] = -1;
      }
    } else {
      playing.forEach(p => {
        if (!impostorNames.includes(p.name) && !impostorNames.includes(room.votes[p.name]) && p.lives > 0) {
          p.lives = Math.max(0, p.lives - 1);
          livesDelta[p.name] = -1;
        }
      });
    }
  } else if (wasImpostorCaught) {
    playing.forEach(p => {
      if (!impostorNames.includes(p.name) && impostorNames.includes(room.votes[p.name])) {
        p.score += 2;
        scoreDelta[p.name] = 2;
      }
    });
  } else {
    impostors.forEach(imp => {
      imp.score += 3;
      scoreDelta[imp.name] = 3;
    });
    playing.forEach(p => {
      if (!impostorNames.includes(p.name) && impostorNames.includes(room.votes[p.name])) {
        p.score += 1;
        scoreDelta[p.name] = 1;
      }
    });
  }

  const baseResult = {
    scoringMode: room.scoringMode,
    startingLives: room.startingLives,
    championName: getLivesChampion(room),
    votes: { ...room.votes },
    voteCounts,
    mostVoted: mostVotedPlayers,
    isTie,
    maxVotes,
    impostorName: impostorLabel,
    impostorNames,
    caughtName,
    civilWord: getCorrectSecretAnswer(room),
    impostorWord: getImpostorInfoToShow(room),
    mode: room.mode,
    roundVariant: room.roundData && room.roundData.variant ? room.roundData.variant : null,
    wasImpostorCaught,
    scoreDelta,
    livesDelta,
    players: serializePlayers(room),
    answers: room.mode === 'pergunta_secreta' ? { ...room.answers } : {}
  };

  room.lastResult = baseResult;
  room.phase = 'resultado';

  console.log(
    `[VOTACAO_REVELADA] Sala ${room.code}: Impostores=${impostorLabel}, Mais votados=${mostVotedPlayers.join(', ') || 'nenhum'}, Pego=${wasImpostorCaught}`
  );

  io.to(room.code).emit('resultado_votacao', baseResult);
  broadcastRoom(room);
}

// Remoção definitiva de um jogador (por saída explícita, kick ou fim da carência de 30s)
function removePlayerFromRoom(room, player, reason = 'saiu') {
  if (!rooms.has(room.code)) return;
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  const wasHost = player.isHost;
  const wasImpostor = player.role === 'Impostor';
  const wasSpectator = player.role === 'Espectador';

  room.players = room.players.filter(p => p.sessionId !== player.sessionId);

  // Salva placar/vidas por sessionId para permitir voltar depois de >30s ou reinício
  if (reason !== 'foi removido' && player.sessionId) {
    if (!room.savedScores) room.savedScores = {};
    room.savedScores[player.sessionId] = {
      name: player.name,
      score: Number(player.score) || 0,
      lives: Number(player.lives ?? room.startingLives ?? DEFAULT_LIVES),
      savedAt: Date.now()
    };
  }

  // Limpa votos/respostas/turnos relacionados
  delete room.votes[player.name];
  delete room.answers[player.name];
  Object.entries(room.votes).forEach(([voter, target]) => {
    if (target === player.name) delete room.votes[voter];
  });
  room.speakingOrder = room.speakingOrder.filter(n => n !== player.name);

function removeFromTurnOrder(state, playerName) {
  if (!state || !Array.isArray(state.turnOrder) || state.turnOrder.length === 0) return -1;
  const removedIdx = state.turnOrder.indexOf(playerName);
  if (removedIdx === -1) return -1;
  state.turnOrder.splice(removedIdx, 1);
  if (removedIdx < state.turnIndex) {
    state.turnIndex = Math.max(0, state.turnIndex - 1);
  }
  if (state.turnOrder.length > 0 && state.turnIndex >= state.turnOrder.length) {
    state.turnIndex = state.turnIndex % state.turnOrder.length;
  }
  return removedIdx;
}

  if (room.drawing.turnOrder.length > 0) {
    removeFromTurnOrder(room.drawing, player.name);
  }

  if (room.secretWord && room.secretWord.turnOrder.length > 0) {
    removeFromTurnOrder(room.secretWord, player.name);
  }

  if (room.forbidden && room.forbidden.turnOrder.length > 0) {
    if (room.forbidden.pending) {
      delete room.forbidden.pending.votes[player.name];
      if (room.forbidden.pending.player === player.name) {
        room.forbidden.pending = null;
      }
    }
    removeFromTurnOrder(room.forbidden, player.name);
  }

  // Limpa estados dos modos extras (Maleta, Troque pelo Timer, Ache Sua Dupla e Leilão)
  handleExtraPlayerRemoved(room, player.name, {
    io,
    getPlayingParticipants,
    shuffle
  });

  if (room.players.length === 0) {
    clearRoomTimer(room);
    clearCountdownTimer(room);
    rooms.delete(room.code);
    roomStore.scheduleSave(rooms);
    console.log(`[SALA] Sala ${room.code} removida por ficar vazia.`);
    return;
  }

  // Promove um jogador conectado para Host (ou o primeiro restante)
  if (wasHost) {
    const nextHost = room.players.find(p => !p.disconnected) || room.players[0];
    nextHost.isHost = true;
    sendCustomDecksToHost(room);
    console.log(`[HOST] Novo host na sala ${room.code}: ${nextHost.name}`);
  }

  const minNeeded = minPlayersForMode(room.mode);
  const isPartyMode = isPartyOrDraftMode(room.mode);
  const remainingPlaying = getPlayingParticipants(room);
  const remainingImpostors = remainingPlaying.filter(p => p.role === 'Impostor');
  const lostAllImpostors = !isPartyMode && wasImpostor && remainingImpostors.length === 0;

  if (room.state === 'jogando' && !wasSpectator && (remainingPlaying.length < minNeeded || lostAllImpostors)) {
    clearRoomTimer(room);
    clearCountdownTimer(room);
    room.state = 'lobby';
    room.phase = 'lobby';
    room.roundData = null;
    room.forbidden = null;
    room.letter = null;
    room.dupla = null;
    room.auction = null;
    room.maleta = null;
    room.timerDraft = null;
    room.secretWord = null;
    room.wordQuestion = null;
    room.votes = {};
    room.answers = {};
    room.answersRevealed = false;
    room.votingRevealed = false;
    room.players.forEach(p => {
      p.role = null;
      p.word = null;
      p.clue = null;
      p.extraTag = null;
    });
    io.to(room.code).emit('aviso_sala', {
      message: lostAllImpostors
        ? `O Impostor (${player.name}) ${reason}! Voltando ao lobby.`
        : `Menos de ${minNeeded} jogadores ativos na sala. Voltando ao lobby.`
    });
  } else {
    broadcastVotes(room);
  }

  broadcastRoom(room);
}

io.on('connection', (socket) => {
  console.log(`[CONEXÃO] Novo socket conectado: ${socket.id}`);

  // Blindagem global contra pacotes malformados ou falta de callback (impede queda do processo)
  const rawOn = socket.on.bind(socket);
  socket.on = (event, handler) => rawOn(event, async (...args) => {
    try {
      await handler(...args);
    } catch (err) {
      console.error(`[ERRO ${event}]`, err.message);
      const lastArg = args[args.length - 1];
      if (typeof lastArg === 'function') {
        try { lastArg({ success: false, error: 'Requisição inválida.' }); } catch {}
      }
    }
  });

  // 1. Criar sala (aceita string ou objeto { playerName, usedHistory, customDecks, sessionId })
  socket.on('criar_sala', (payload, callback) => {
    try {
      const rawName = typeof payload === 'string' ? payload : (payload && payload.playerName);
      const name = (rawName || '').trim().slice(0, 18);
      if (!name) {
        return callback({ success: false, error: 'Nome do jogador é obrigatório.' });
      }

      const usedKeysByMode = {};
      if (payload && payload.usedHistory && typeof payload.usedHistory === 'object') {
        VALID_MODES.forEach(m => {
          const arr = payload.usedHistory[m];
          if (Array.isArray(arr)) {
            usedKeysByMode[m] = new Set(arr.filter(x => typeof x === 'string').slice(-600));
          }
        });
      }

      const customDecks = {};
      VALID_MODES.forEach(m => { customDecks[m] = []; });
      if (payload && payload.customDecks && typeof payload.customDecks === 'object') {
        VALID_MODES.forEach(m => {
          const arr = payload.customDecks[m];
          if (Array.isArray(arr)) {
            customDecks[m] = arr
              .slice(0, 50)
              .map(item => {
                const clean = sanitizeCard(m, item);
                if (clean) clean.ai = Boolean(item && item.ai);
                return clean;
              })
              .filter(Boolean);
          }
        });
      }

      const sessionId = (payload && typeof payload.sessionId === 'string' && payload.sessionId.length >= 8)
        ? payload.sessionId.slice(0, 40)
        : generateSessionId();

      const roomCode = generateRoomCode();
      const newRoom = {
        code: roomCode,
        state: 'lobby',
        phase: 'lobby',
        mode: 'pergunta_secreta',
        theme: 'misto',
        secretVoting: true,
        debateSeconds: 90,
        scoringMode: 'pontos',
        startingLives: DEFAULT_LIVES,
        impostorCount: 1,
        auctionFormat: 'reduzido',
        roundNumber: 0,
        createdAt: Date.now(),
        usedKeysByMode,
        customDecks,
        savedScores: {},
        roundData: null,
        speakingOrder: [],
        answers: {},
        answersRevealed: false,
        drawing: {
          strokes: [],
          turnOrder: [],
          turnIndex: 0,
          totalTurns: 0,
          maxTurns: 0
        },
        forbidden: null,
        letter: null,
        dupla: null,
        auction: null,
        maleta: null,
        timerDraft: null,
        secretWord: null,
        wordQuestion: null,
        votes: {},
        votingRevealed: false,
        lastResult: null,
        timer: { running: false, endsAt: null, duration: 90 },
        timerTimeout: null,
        countdownTimeout: null,
        players: [
          {
            id: socket.id,
            sessionId,
            name,
            isHost: true,
            score: 0,
            lives: DEFAULT_LIVES,
            disconnected: false,
            disconnectTimer: null,
            role: null,
            word: null,
            clue: null,
            extraTag: null
          }
        ]
      };

      rooms.set(roomCode, newRoom);
      socket.join(roomCode);
      roomStore.scheduleSave(rooms);

      console.log(`[CRIAR] Sala ${roomCode} criada por ${name} (${socket.id})`);
      callback({
        success: true,
        sessionId,
        room: serializeRoom(newRoom),
        customDecks: newRoom.customDecks
      });
    } catch (err) {
      console.error('[ERRO criar_sala]', err);
      callback({ success: false, error: 'Erro interno ao criar sala.' });
    }
  });

  // 2. Entrar na sala
  socket.on('entrar_sala', ({ roomCode, playerName, sessionId: reqSid }, callback) => {
    try {
      const name = (playerName || '').trim().slice(0, 18);
      const formattedCode = (roomCode || '').trim().toUpperCase();

      if (!formattedCode || !name) {
        return callback({ success: false, error: 'Código da sala e nome são obrigatórios.' });
      }

      const room = rooms.get(formattedCode);
      if (!room) {
        return callback({ success: false, error: 'Sala não encontrada.' });
      }
      if (room.players.length >= 12) {
        return callback({ success: false, error: 'Esta sala está cheia (máx. 12 jogadores).' });
      }
      if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        return callback({ success: false, error: 'Já existe um jogador com este nome na sala.' });
      }

      const sessionId = (typeof reqSid === 'string' && reqSid.length >= 8)
        ? reqSid.slice(0, 40)
        : generateSessionId();

      // Restaura placar/vidas se o jogador caiu por mais de 30s e voltou com o mesmo sessionId
      const saved = room.savedScores && room.savedScores[sessionId];
      const joinedMidGame = room.state !== 'lobby';
      const newPlayer = {
        id: socket.id,
        sessionId,
        name,
        isHost: false,
        score: saved ? (Number(saved.score) || 0) : 0,
        lives: saved ? (Number(saved.lives ?? room.startingLives)) : room.startingLives,
        disconnected: false,
        disconnectTimer: null,
        role: joinedMidGame ? 'Espectador' : null,
        word: null,
        clue: joinedMidGame ? 'Você entrou no meio da rodada! Acompanhe e jogue na próxima.' : null,
        extraTag: joinedMidGame ? 'ESPECTADOR' : null
      };
      if (saved) delete room.savedScores[sessionId];

      room.players.push(newPlayer);
      socket.join(formattedCode);

      console.log(`[ENTRAR] ${name} (${socket.id}) entrou na sala ${formattedCode}${joinedMidGame ? ' [ESPECTADOR]' : ''}${saved ? ` [placar restaurado: ${newPlayer.score}pts]` : ''}`);
      const privateState = joinedMidGame ? buildReconnectPrivateState(room, newPlayer) : undefined;
      callback({
        success: true,
        sessionId,
        joinedAsSpectator: joinedMidGame,
        scoreRestored: Boolean(saved),
        room: serializeRoom(room),
        privateState
      });
      broadcastRoom(room);
    } catch (err) {
      console.error('[ERRO entrar_sala]', err);
      callback({ success: false, error: 'Erro interno ao entrar na sala.' });
    }
  });

  // 2b. Reconectar automaticamente (celular bloqueou tela / trocou de app / F5 dentro de 30s)
  socket.on('reconectar_sala', ({ roomCode, sessionId }, callback) => {
    try {
      const formattedCode = (roomCode || '').trim().toUpperCase();
      const room = rooms.get(formattedCode);
      if (!room || !sessionId) {
        return callback({ success: false, error: 'Sessão expirada.' });
      }
      let player = room.players.find(p => p.sessionId === sessionId);
      let restoredFromSaved = false;

      // Se passou de 30s e o jogador foi removido, permite retornar com placar/vidas salvos!
      if (!player && room.savedScores && room.savedScores[sessionId]) {
        const saved = room.savedScores[sessionId];
        if (room.players.length >= 12) {
          return callback({ success: false, error: 'A sala está cheia no momento.' });
        }
        const nameTaken = room.players.some(p => p.name.toLowerCase() === String(saved.name || '').toLowerCase());
        const restoredName = nameTaken ? `${String(saved.name).slice(0, 14)}_${Math.floor(Math.random() * 90 + 10)}` : saved.name;
        const midGame = room.state !== 'lobby';
        player = {
          id: socket.id,
          sessionId,
          name: restoredName,
          isHost: room.players.length === 0,
          score: Number(saved.score) || 0,
          lives: Number(saved.lives ?? room.startingLives ?? DEFAULT_LIVES),
          disconnected: false,
          disconnectTimer: null,
          role: midGame ? 'Espectador' : null,
          word: null,
          clue: midGame ? 'Você voltou com seu placar! Acompanhe esta rodada e jogue na próxima.' : null,
          extraTag: midGame ? 'ESPECTADOR' : null
        };
        delete room.savedScores[sessionId];
        room.players.push(player);
        restoredFromSaved = true;
      }

      if (!player) {
        return callback({ success: false, error: 'Jogador não está mais na sala.' });
      }

      if (player.disconnectTimer) {
        clearTimeout(player.disconnectTimer);
        player.disconnectTimer = null;
      }
      player.id = socket.id;
      player.disconnected = false;
      socket.join(room.code);

      console.log(`[RECONECTAR] ${player.name} retornou à sala ${room.code} (${socket.id})${restoredFromSaved ? ' [restaurado após >30s]' : ''}`);

      const privateState = buildReconnectPrivateState(room, player);

      callback({
        success: true,
        playerName: player.name,
        scoreRestored: restoredFromSaved,
        joinedAsSpectator: player.role === 'Espectador',
        room: serializeRoom(room),
        privateState,
        customDecks: player.isHost ? room.customDecks : undefined
      });
      broadcastRoom(room);
    } catch (err) {
      console.error('[ERRO reconectar_sala]', err);
      callback({ success: false, error: 'Erro ao reconectar.' });
    }
  });

  // 2c. Sair explícito (sem esperar 30s)
  socket.on('sair_sala', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (room && player) {
      socket.leave(room.code);
      removePlayerFromRoom(room, player, 'saiu da sala');
    }
    if (callback) callback({ success: true });
  });

  // 2d. Expulsar jogador (Kick — apenas Host)
  socket.on('expulsar_jogador', ({ targetName }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode expulsar jogadores.' });
    }
    const target = room.players.find(p => p.name === targetName && !p.isHost);
    if (!target) {
      return callback && callback({ success: false, error: 'Jogador não encontrado.' });
    }
    if (!target.disconnected) {
      io.to(target.id).emit('expulso_da_sala', { message: 'Você foi removido da sala pelo Host.' });
      const s = io.sockets.sockets.get(target.id);
      if (s) s.leave(room.code);
    }
    removePlayerFromRoom(room, target, 'foi removido');
    if (callback) callback({ success: true });
  });

  // 3. Alterar configurações no lobby
  socket.on('mudar_config', (cfg, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback && callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (!player.isHost) return callback && callback({ success: false, error: 'Apenas o host pode alterar as configurações.' });
      if (room.state !== 'lobby') return callback && callback({ success: false, error: 'Não é possível alterar com a rodada em andamento.' });

      if (cfg.mode !== undefined) {
        if (!VALID_MODES.includes(cfg.mode)) {
          return callback && callback({ success: false, error: 'Modo inválido.' });
        }
        room.mode = cfg.mode;
      }
      if (cfg.theme !== undefined) {
        if (!VALID_THEMES.includes(cfg.theme)) {
          return callback && callback({ success: false, error: 'Tema inválido.' });
        }
        room.theme = cfg.theme;
      }
      if (typeof cfg.secretVoting === 'boolean') {
        room.secretVoting = cfg.secretVoting;
      }
      if (cfg.debateSeconds !== undefined) {
        const secs = Number(cfg.debateSeconds);
        if (VALID_TIMER_OPTIONS.includes(secs)) {
          room.debateSeconds = secs;
          room.timer.duration = secs;
        }
      }
      if (cfg.scoringMode !== undefined) {
        if (!VALID_SCORING_MODES.includes(cfg.scoringMode)) {
          return callback && callback({ success: false, error: 'Sistema de pontuação inválido.' });
        }
        room.scoringMode = cfg.scoringMode;
        if (cfg.scoringMode === 'vidas') {
          room.players.forEach(p => { p.lives = room.startingLives; });
        }
      }
      if (cfg.startingLives !== undefined) {
        const lv = Number(cfg.startingLives);
        if (lv === 3 || lv === 5) {
          room.startingLives = lv;
          room.players.forEach(p => { p.lives = lv; });
        }
      }
      if (cfg.impostorCount !== undefined) {
        const ic = Number(cfg.impostorCount);
        if (ic === 1 || ic === 2) {
          room.impostorCount = ic;
        }
      }
      if (cfg.auctionFormat !== undefined) {
        if (cfg.auctionFormat === 'reduzido' || cfg.auctionFormat === 'completo') {
          room.auctionFormat = cfg.auctionFormat;
        }
      }

      broadcastRoom(room);
      if (callback) callback({ success: true });
    } catch (err) {
      console.error('[ERRO mudar_config]', err);
      if (callback) callback({ success: false, error: 'Erro ao atualizar configuração.' });
    }
  });

  // Zerar placar / Resetar vidas
  socket.on('zerar_placar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode zerar o placar.' });
    }
    room.players.forEach(p => {
      p.score = 0;
      p.lives = room.startingLives;
    });
    room.savedScores = {};
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Limpar histórico de cartas já usadas
  socket.on('limpar_historico', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode limpar o histórico.' });
    }
    room.usedKeysByMode = {};
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Baralho da Galera
  socket.on('adicionar_carta_custom', ({ mode, card }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || !player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode editar o Baralho da Galera.' });
      }
      const targetMode = VALID_MODES.includes(mode) ? mode : room.mode;
      const clean = sanitizeCard(targetMode, card);
      if (!clean) {
        return callback({ success: false, error: 'Preencha todos os campos corretamente (valores diferentes).' });
      }
      clean.ai = false;
      if (!room.customDecks[targetMode]) room.customDecks[targetMode] = [];
      if (room.customDecks[targetMode].length >= 50) {
        return callback({ success: false, error: 'Limite de 50 cartas personalizadas neste modo.' });
      }
      room.customDecks[targetMode].push(clean);
      sendCustomDecksToHost(room);
      broadcastRoom(room);
      callback({ success: true, customDecks: room.customDecks });
    } catch (err) {
      console.error('[ERRO adicionar_carta_custom]', err);
      callback({ success: false, error: 'Erro ao adicionar carta.' });
    }
  });

  socket.on('remover_carta_custom', ({ mode, index }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode remover cartas.' });
    }
    const list = room.customDecks[mode];
    if (Array.isArray(list) && index >= 0 && index < list.length) {
      list.splice(index, 1);
      sendCustomDecksToHost(room);
      broadcastRoom(room);
    }
    if (callback) callback({ success: true, customDecks: room.customDecks });
  });

  socket.on('limpar_custom', ({ mode } = {}, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode limpar o baralho.' });
    }
    if (mode && VALID_MODES.includes(mode)) {
      room.customDecks[mode] = [];
    } else {
      VALID_MODES.forEach(m => { room.customDecks[m] = []; });
    }
    sendCustomDecksToHost(room);
    broadcastRoom(room);
    if (callback) callback({ success: true, customDecks: room.customDecks });
  });

  // Gerador com IA (Gemini API) — protegido por AI_PIN secreto do dono!
  socket.on('gerar_carta_ia', async ({ mode, topic, count, pin }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || !player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode gerar cartas com IA.' });
      }
      if (!isAIConfigured()) {
        return callback({
          success: false,
          notConfigured: true,
          error: 'Configure GEMINI_API_KEY e AI_PIN no Render (Environment) para ativar a IA.'
        });
      }
      const pinCheck = verifyAIPin(socket.id, pin);
      if (!pinCheck.ok) {
        return callback({ success: false, invalidPin: true, error: pinCheck.error });
      }
      const targetMode = VALID_MODES.includes(mode) ? mode : room.mode;
      const generated = await generateCardsWithGemini({
        mode: targetMode,
        topic: topic || 'Futebol Brasileiro e Mundial',
        count: Math.min(5, Math.max(1, Number(count) || 3))
      });

      if (!room.customDecks[targetMode]) room.customDecks[targetMode] = [];
      const space = Math.max(0, 50 - room.customDecks[targetMode].length);
      const toAdd = generated.slice(0, space);
      room.customDecks[targetMode].push(...toAdd);

      console.log(`[IA] Sala ${room.code} gerou ${toAdd.length} carta(s) para ${targetMode}`);
      sendCustomDecksToHost(room);
      broadcastRoom(room);
      callback({ success: true, added: toAdd.length, customDecks: room.customDecks });
    } catch (err) {
      console.error('[ERRO gerar_carta_ia]', err);
      callback({ success: false, error: err.message || 'Erro ao gerar cartas com IA.' });
    }
  });

  // 4. Iniciar jogo (respeita Espectadores no modo Vidas e 1 ou 2 Impostores!)
  socket.on('iniciar_jogo', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (!player.isHost) return callback({ success: false, error: 'Apenas o host pode iniciar o jogo.' });
      if (room.state !== 'lobby') return callback({ success: false, error: 'O jogo já está em andamento.' });

      const active = getActivePlayers(room);
      const minP = minPlayersForMode(room.mode);
      if (active.length < minP) {
        const msg = room.scoringMode === 'vidas'
          ? `Apenas ${active.length} jogador(es) com vida! Clique em "Resetar Vidas" para jogar novamente.`
          : `São necessários pelo menos ${minP} jogadores para este modo.`;
        return callback({ success: false, error: msg });
      }

      clearRoomTimer(room);
      clearCountdownTimer(room);

      // Jogadores sem vida viram Espectadores automaticamente!
      const activeIds = new Set(active.map(p => p.sessionId));
      room.players.forEach(p => {
        if (!activeIds.has(p.sessionId)) {
          p.role = 'Espectador';
          p.word = 'MODO ESPECTADOR';
          p.clue = 'Você está sem vidas nesta disputa. Acompanhe a resenha até o Host resetar as vidas!';
          p.extraTag = '👻 ELIMINADO';
        }
      });

      // Sorteia 1 ou 2 Impostores (2 impostores só com 6+ jogadores ativos)
      const effectiveImpostors = (room.impostorCount === 2 && active.length >= 6) ? 2 : 1;
      const shuffledIdx = shuffle(active.map((_, i) => i));
      const impostorIdxSet = new Set(shuffledIdx.slice(0, effectiveImpostors));
      const impostorPlayers = active.filter((_, i) => impostorIdxSet.has(i));

      const partnerHintFor = (p) => {
        if (impostorPlayers.length < 2) return '';
        const others = impostorPlayers.filter(o => o.sessionId !== p.sessionId).map(o => o.name);
        return ` 🤝 Parceiro Impostor: ${others.join(', ')}.`;
      };

      room.speakingOrder = shuffle(active.map(p => p.name));
      room.roundNumber += 1;
      room.answers = {};
      room.answersRevealed = false;
      room.votes = {};
      room.votingRevealed = false;
      room.lastResult = null;
      room.drawing = { strokes: [], turnOrder: [], turnIndex: 0, totalTurns: 0, maxTurns: 0 };
      room.forbidden = null;
      room.letter = null;
      room.dupla = null;
      room.auction = null;
      room.maleta = null;
      room.timerDraft = null;
      room.secretWord = null;
      room.wordQuestion = null;

      if (initExtraMode(room, active, { drawCard, shuffle })) {
        // Inicializado pelo módulo extraModes (ache_dupla, leilao_time, jogo_maleta, troque_timer)
      } else if (room.mode === 'pergunta_secreta') {
        const q = drawCard(room, 'pergunta_secreta', SECRET_QUESTIONS);
        room.roundData = q;
        room.phase = 'resposta';

        active.forEach((p, idx) => {
          const isImp = impostorIdxSet.has(idx);
          p.role = isImp ? 'Impostor' : 'Civil';
          p.word = isImp ? q.impostor : q.civil;
          p.clue = 'Responda com sinceridade em segredo! Só na revelação todos vão descobrir quem recebeu a pergunta diferente.';
          p.extraTag = `TEMA: ${q.topic.toUpperCase()}`;
        });
      } else if (room.mode === 'impostor_desenho') {
        const d = drawCard(room, 'impostor_desenho', DRAWING_WORDS);
        room.roundData = d;
        room.phase = 'desenho';

        const order = shuffle(active.map(p => p.name));
        room.drawing = {
          strokes: [],
          turnOrder: order,
          turnIndex: 0,
          totalTurns: 0,
          maxTurns: order.length * 2
        };

        active.forEach((p, idx) => {
          if (impostorIdxSet.has(idx)) {
            p.role = 'Impostor';
            p.word = `Dica: ${d.hint}`;
            p.clue = `Você NÃO vê a palavra exata, mas tem essa dica! Faça 1 traço convincente.${partnerHintFor(p)}`;
            p.extraTag = d.duploSentido ? 'POSSÍVEL DUPLO SENTIDO' : 'DESENHO COLETIVO';
          } else {
            p.role = 'Civil';
            p.word = d.word;
            p.clue = 'Desenhe apenas 1 traço por vez! Não deixe o desenho óbvio demais logo no primeiro traço.';
            p.extraTag = d.duploSentido ? 'PALAVRA DE DUPLO SENTIDO' : 'DESENHO COLETIVO';
          }
        });
      } else if (room.mode === 'palavra_secreta') {
        const pair = drawCard(room, 'palavra_secreta', WORD_PAIRS);
        room.roundData = pair;
        room.phase = 'palavra_dicas';
        room.secretWord = {
          turnOrder: shuffle(active.map(p => p.name)),
          turnIndex: 0,
          roundNum: 1,
          maxRounds: 3,
          clues: [],
          finished: false
        };

        active.forEach((p, idx) => {
          const isImp = impostorIdxSet.has(idx);
          p.role = isImp ? 'Impostor' : 'Civil';
          p.word = isImp ? pair.impostor : pair.civil;
          p.clue = 'Na sua vez, digite 1 palavra ligada à sua palavra secreta (até 3 giros). Ninguém sabe se tem a palavra diferente até a revelação!';
          p.extraTag = 'DIFERENÇA SUTIL';
        });
      } else if (room.mode === 'palavra_pergunta') {
        const wq = drawCard(room, 'palavra_pergunta', WORD_QUESTIONS_DB);
        room.roundData = wq;
        room.phase = 'pp_resposta';
        room.wordQuestion = {
          questions: wq.questions.slice(0, 3),
          roundIdx: 0,
          answersByRound: [{}, {}, {}],
          revealedRounds: [false, false, false]
        };

        active.forEach((p, idx) => {
          const isImp = impostorIdxSet.has(idx);
          p.role = isImp ? 'Impostor' : 'Civil';
          p.word = isImp ? wq.impostor : wq.civil;
          p.clue = 'Responda às perguntas do jogo pensando na SUA palavra! Só na votação vão descobrir quem tinha a palavra diferente.';
          p.extraTag = 'PALAVRA + PERGUNTA';
        });
      } else if (room.mode === 'locais_funcoes') {
        const loc = drawCard(room, 'locais_funcoes', LOCATIONS_DB);
        // Monta lista de 6 possíveis locais (o real + 5 do mesmo tema) — estilo Spyfall!
        const sameThemeOthers = shuffle(
          LOCATIONS_DB.filter(l => l.location !== loc.location && (loc.theme ? l.theme === loc.theme : true))
        );
        const fallbackOthers = shuffle(
          LOCATIONS_DB.filter(l => l.location !== loc.location && !sameThemeOthers.some(o => o.location === l.location))
        );
        const distractors = [...sameThemeOthers, ...fallbackOthers].slice(0, 5).map(l => l.location);
        const candidateLocations = shuffle([loc.location, ...distractors]);
        const locThemeLabel = loc.theme === 'geral' ? 'GERAL' : loc.theme === 'futebol' ? 'FUTEBOL' : 'RESENHA';

        room.roundData = { ...loc, candidateLocations };
        room.phase = 'debate';
        const shuffledRoles = shuffle(loc.roles);

        active.forEach((p, idx) => {
          if (impostorIdxSet.has(idx)) {
            p.role = 'Impostor';
            p.word = 'DESCUBRA O LOCAL!';
            p.clue = `Você NÃO sabe o local exato! Dica: é UM dos 6 possíveis locais abaixo (${locThemeLabel}). Responda vago e finja estar lá!${partnerHintFor(p)}`;
            p.extraTag = `TEMA: ${locThemeLabel}`;
          } else {
            const fn = shuffledRoles[idx % shuffledRoles.length];
            p.role = fn;
            p.word = loc.location;
            p.clue = `Sua Função: ${fn}. Faça perguntas sutis sem entregar qual dos 6 locais abaixo é o real!`;
            p.extraTag = `FUNÇÃO: ${fn.toUpperCase()}`;
          }
        });
      } else if (room.mode === 'categoria_item') {
        const cat = drawCard(room, 'categoria_item', CATEGORIES_DB);
        const richHint = cat.hint || cat.category;
        room.roundData = { ...cat, hint: richHint };
        room.phase = 'debate';

        active.forEach((p, idx) => {
          if (impostorIdxSet.has(idx)) {
            p.role = 'Impostor';
            p.word = richHint;
            p.clue = `Categoria: ${cat.category} | Dica extra: "${richHint}". Tente imaginar e dar all-in em uma!${partnerHintFor(p)}`;
            p.extraTag = `DICA: ${cat.category.toUpperCase()}`;
          } else {
            p.role = 'Civil';
            p.word = cat.item;
            p.clue = `Categoria: ${cat.category} | Seu item: ${cat.item}.`;
            p.extraTag = cat.category.toUpperCase();
          }
        });
      } else if (room.mode === 'filmes_series') {
        const mov = drawCard(room, 'filmes_series', MOVIES_DB);
        const richHint = mov.hint || `${mov.genre} (${mov.year})`;
        room.roundData = { ...mov, hint: richHint };
        room.phase = 'debate';

        active.forEach((p, idx) => {
          if (impostorIdxSet.has(idx)) {
            p.role = 'Impostor';
            p.word = richHint;
            p.clue = `Gênero: ${mov.genre} (${mov.year}) | Dica: "${richHint}". Dê all-in em um título!${partnerHintFor(p)}`;
            p.extraTag = `${mov.year} • ${mov.genre.split('/')[0].trim().toUpperCase()}`;
          } else {
            p.role = 'Civil';
            p.word = mov.title;
            p.clue = `Gênero: ${mov.genre} | Ano: ${mov.year}.`;
            p.extraTag = 'FILME / SÉRIE';
          }
        });
      } else if (room.mode === 'palavra_proibida') {
        const f = drawCard(room, 'palavra_proibida', FORBIDDEN_ROUNDS);
        room.roundData = f;
        room.phase = 'proibida';
        room.forbidden = {
          category: f.category,
          turnOrder: shuffle(active.map(p => p.name)),
          turnIndex: 0,
          spoken: [],
          pending: null,
          finished: false,
          outcome: null,
          winnerName: null,
          loserName: null
        };
        active.forEach(p => {
          p.role = 'Participante';
          p.word = f.category;
          p.clue = 'Fale uma resposta da categoria na sua vez. Uma palavra oculta dá VITÓRIA e outra ELIMINA na hora!';
          p.extraTag = 'CAMPO MINADO';
        });
      } else if (room.mode === 'melhor_letra') {
        const lp = drawCard(room, 'melhor_letra', LETTER_PROMPTS);
        const letter = lp.letters[Math.floor(Math.random() * lp.letters.length)];
        room.roundData = { ...lp, letter };
        room.phase = 'letra_envio';
        room.letter = {
          prompt: lp.prompt,
          letter,
          entries: [],
          finished: false
        };
        active.forEach(p => {
          p.role = 'Participante';
          p.word = `${lp.prompt} (${letter})`;
          p.clue = `Seja rápido! Envie um nome começando com "${letter}" antes que alguém trave.`;
          p.extraTag = `LETRA ${letter}`;
        });
      }

      room.state = 'jogando';

      console.log(
        `[JOGO_INICIADO] Sala ${room.code} R${room.roundNumber} (${room.mode}/${room.theme}) ativos=${active.length} impostores=${impostorPlayers.map(i => i.name).join(',')}`
      );

      room.players.forEach(p => {
        if (!p.disconnected) {
          io.to(p.id).emit('jogo_iniciado', buildPrivateStartPayload(room, p));
        }
      });

      broadcastRoom(room);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO iniciar_jogo]', err);
      callback({ success: false, error: 'Erro interno ao iniciar o jogo.' });
    }
  });

  // 5. Enviar resposta secreta (modo pergunta_secreta)
  socket.on('enviar_resposta', ({ answer }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.state !== 'jogando' || room.mode !== 'pergunta_secreta') {
        return callback({ success: false, error: 'Ação inválida agora.' });
      }
      if (isPlayerSpectator(room, player)) {
        return callback({ success: false, error: 'Espectadores não respondem nesta rodada.' });
      }
      if (room.answersRevealed) {
        return callback({ success: false, error: 'As respostas já foram reveladas!' });
      }
      const clean = (answer || '').trim().slice(0, 60);
      if (!clean) {
        return callback({ success: false, error: 'Escreva sua resposta antes de enviar.' });
      }

      room.answers[player.name] = clean;

      const playing = getPlayingParticipants(room);
      const allAnswered = playing.every(p => Boolean(room.answers[p.name]));
      if (allAnswered) {
        room.answersRevealed = true;
        room.phase = 'debate';
        emitAnswersRevealed(room);
      }

      broadcastRoom(room);
      callback({ success: true, allAnswered });
    } catch (err) {
      console.error('[ERRO enviar_resposta]', err);
      callback({ success: false, error: 'Erro ao salvar resposta.' });
    }
  });

  socket.on('revelar_respostas', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'pergunta_secreta') {
      return callback && callback({ success: false, error: 'Apenas o host pode revelar agora.' });
    }
    room.answersRevealed = true;
    room.phase = 'debate';
    emitAnswersRevealed(room);
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Reamostra traços muito longos preservando sempre o início e o final (nunca corta o fim!)
  function downsamplePoints(rawPoints, maxPoints = 1200) {
    const clean = rawPoints.map(pt => ({
      x: Math.min(1, Math.max(0, Number(pt && pt.x) || 0)),
      y: Math.min(1, Math.max(0, Number(pt && pt.y) || 0))
    }));
    if (clean.length <= maxPoints) return clean;
    const out = [clean[0]];
    const step = (clean.length - 1) / (maxPoints - 1);
    for (let i = 1; i < maxPoints - 1; i++) {
      out.push(clean[Math.round(i * step)]);
    }
    out.push(clean[clean.length - 1]);
    return out;
  }

  // 6. Desenho compartilhado (modo impostor_desenho — 1 traço por turno)
  socket.on('desenho_traco', (stroke) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.state !== 'jogando' || room.mode !== 'impostor_desenho' || room.phase !== 'desenho') return;
    if (isPlayerSpectator(room, player)) return;

    const currentDrawer = room.drawing.turnOrder[room.drawing.turnIndex];
    if (currentDrawer !== player.name) return;

    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 1) return;
    const cleanStroke = {
      color: typeof stroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(stroke.color) ? stroke.color : '#a855f7',
      size: Math.min(18, Math.max(2, Number(stroke.size) || 5)),
      author: player.name,
      points: downsamplePoints(stroke.points, 1200)
    };

    room.drawing.strokes.push(cleanStroke);
    room.drawing.totalTurns += 1;

    io.to(room.code).emit('desenho_traco_novo', cleanStroke);

    if (room.drawing.totalTurns >= room.drawing.maxTurns) {
      room.phase = 'debate';
    } else {
      room.drawing.turnIndex = (room.drawing.turnIndex + 1) % room.drawing.turnOrder.length;
    }

    broadcastRoom(room);
  });

  // Pular turno no Desenho: exclusivo do Host e avança totalTurns para nunca travar!
  socket.on('desenho_passar_turno', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'impostor_desenho' || room.phase !== 'desenho') {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    if (!player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode pular a vez no desenho.' });
    }
    room.drawing.totalTurns += 1;
    if (room.drawing.totalTurns >= room.drawing.maxTurns) {
      room.phase = 'debate';
    } else if (room.drawing.turnOrder.length > 0) {
      room.drawing.turnIndex = (room.drawing.turnIndex + 1) % room.drawing.turnOrder.length;
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('desenho_limpar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'impostor_desenho') {
      return callback && callback({ success: false, error: 'Apenas o host pode limpar o quadro.' });
    }
    room.drawing.strokes = [];
    io.to(room.code).emit('desenho_limpo');
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('ir_para_debate', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.state !== 'jogando') {
      return callback && callback({ success: false, error: 'Apenas o host pode avançar.' });
    }
    room.phase = 'debate';
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 7. Timer sincronizado de debate
  socket.on('iniciar_timer', (payload, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.state !== 'jogando') {
      return callback && callback({ success: false, error: 'Apenas o host pode controlar o timer.' });
    }
    const duration = payload && VALID_TIMER_OPTIONS.includes(Number(payload.seconds))
      ? Number(payload.seconds)
      : room.debateSeconds;

    clearRoomTimer(room);
    const endsAt = Date.now() + duration * 1000;
    room.timer = { running: true, endsAt, duration };
    room.timerTimeout = setTimeout(() => {
      if (!rooms.has(room.code)) return;
      room.timer.running = false;
      room.timer.endsAt = null;
      io.to(room.code).emit('timer_encerrado');
      broadcastRoom(room);
    }, duration * 1000);

    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('parar_timer', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode parar o timer.' });
    }
    clearRoomTimer(room);
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 8. Votar em jogador
  const VOTE_ALLOWED_PHASES = new Set(['debate', 'pp_debate', 'letra_votacao', 'draft_votacao']);
  const REVEAL_ALLOWED_PHASES = new Set(['debate', 'pp_debate', 'letra_votacao', 'draft_votacao', 'dupla_debate']);

  socket.on('votar_jogador', ({ targetName }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (room.state !== 'jogando') return callback({ success: false, error: 'O jogo não está em andamento.' });
      if (isPlayerSpectator(room, player)) return callback({ success: false, error: 'Espectadores não votam nesta rodada.' });
      if (room.votingRevealed || room.phase === 'contagem') {
        return callback({ success: false, error: 'A votação já foi encerrada.' });
      }
      if (!VOTE_ALLOWED_PHASES.has(room.phase)) {
        return callback({ success: false, error: 'A votação ainda não começou.' });
      }

      if (!targetName) {
        delete room.votes[player.name];
      } else {
        if (targetName === player.name) {
          return callback({ success: false, error: 'Você não pode votar em si mesmo.' });
        }
        const target = room.players.find(p => p.name === targetName && p.role !== 'Espectador');
        if (!target) {
          return callback({ success: false, error: 'Jogador inválido para votação.' });
        }
        if (room.mode === 'melhor_letra' && room.letter && !room.letter.entries.some(e => e.player === targetName)) {
          return callback({ success: false, error: 'Este jogador não enviou resposta nesta rodada.' });
        }
        room.votes[player.name] = targetName;
      }

      broadcastVotes(room);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO votar_jogador]', err);
      callback({ success: false, error: 'Erro ao registrar voto.' });
    }
  });

  // 9. Revelar votação com contagem dramática "3, 2, 1"
  socket.on('revelar_votacao', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (!player.isHost) return callback({ success: false, error: 'Apenas o host pode encerrar a votação.' });
      if (room.state !== 'jogando' || room.votingRevealed || room.phase === 'contagem') {
        return callback({ success: false, error: 'Votação já encerrada ou em contagem.' });
      }
      if (!REVEAL_ALLOWED_PHASES.has(room.phase)) {
        return callback({ success: false, error: 'Ainda não é hora de revelar a votação!' });
      }

      room.phase = 'contagem';
      broadcastRoom(room);
      io.to(room.code).emit('contagem_votacao', { from: 3 });

      clearCountdownTimer(room);
      room.countdownTimeout = setTimeout(() => {
        room.countdownTimeout = null;
        finishVotingReveal(room);
      }, 2800);

      callback({ success: true });
    } catch (err) {
      console.error('[ERRO revelar_votacao]', err);
      callback({ success: false, error: 'Erro ao revelar votação.' });
    }
  });

  // 10b. Eventos do modo "Palavra Proibida!"
  socket.on('proibida_falar', ({ word }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.state !== 'jogando' || room.mode !== 'palavra_proibida' || !room.forbidden || room.forbidden.finished) {
        return callback({ success: false, error: 'A rodada não está disponível.' });
      }
      if (isPlayerSpectator(room, player)) {
        return callback({ success: false, error: 'Espectadores não jogam nesta rodada.' });
      }
      if (room.forbidden.pending) {
        return callback({ success: false, error: 'Aguarde os jogadores aprovarem ou recusarem a palavra atual!' });
      }
      const current = room.forbidden.turnOrder[room.forbidden.turnIndex];
      if (current !== player.name) {
        return callback({ success: false, error: `Não é sua vez! Aguarde ${current}.` });
      }

      const raw = String(word || '').trim().slice(0, 40);
      const norm = normalizeText(raw);
      if (!norm) {
        return callback({ success: false, error: 'Digite uma palavra válida.' });
      }

      const alreadySaid = room.forbidden.spoken.some(s => normalizeText(s.word) === norm);
      if (alreadySaid) {
        return callback({ success: false, error: `"${raw}" já foi dita! Tente outra.` });
      }

      const correctList = room.roundData.correct.map(normalizeText);
      const forbiddenList = room.roundData.forbidden.map(normalizeText);

      const isCorrect = correctList.includes(norm);
      const isForbidden = forbiddenList.includes(norm);

      const playing = getPlayingParticipants(room);
      const scoreDelta = {};
      const livesDelta = {};
      room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

      if (isCorrect) {
        room.forbidden.spoken.push({ player: player.name, word: raw, status: 'correta' });
        room.forbidden.finished = true;
        room.forbidden.outcome = 'vitoria';
        room.forbidden.winnerName = player.name;
        if (room.scoringMode === 'vidas') {
          playing.forEach(p => {
            if (p.name !== player.name && p.lives > 0) {
              p.lives = Math.max(0, p.lives - 1);
              livesDelta[p.name] = -1;
            }
          });
        } else {
          player.score += 3;
          scoreDelta[player.name] = 3;
        }
        room.phase = 'resultado';
        clearRoomTimer(room);

        const resObj = {
          mode: 'palavra_proibida',
          scoringMode: room.scoringMode,
          startingLives: room.startingLives,
          championName: getLivesChampion(room),
          outcome: 'vitoria',
          actorName: player.name,
          word: raw,
          category: room.roundData.category,
          correctDisplay: room.roundData.correctDisplay,
          forbiddenDisplay: room.roundData.forbiddenDisplay,
          scoreDelta,
          livesDelta,
          players: serializePlayers(room)
        };
        room.lastResult = resObj;
        io.to(room.code).emit('proibida_resultado', resObj);
      } else if (isForbidden) {
        room.forbidden.spoken.push({ player: player.name, word: raw, status: 'proibida' });
        room.forbidden.finished = true;
        room.forbidden.outcome = 'proibida';
        room.forbidden.loserName = player.name;
        if (room.scoringMode === 'vidas') {
          if (player.lives > 0) {
            player.lives = Math.max(0, player.lives - 1);
            livesDelta[player.name] = -1;
          }
        } else {
          playing.forEach(p => {
            if (p.name !== player.name) {
              p.score += 2;
              scoreDelta[p.name] = 2;
            }
          });
        }
        room.phase = 'resultado';
        clearRoomTimer(room);

        const resObj = {
          mode: 'palavra_proibida',
          scoringMode: room.scoringMode,
          startingLives: room.startingLives,
          championName: getLivesChampion(room),
          outcome: 'proibida',
          actorName: player.name,
          word: raw,
          category: room.roundData.category,
          correctDisplay: room.roundData.correctDisplay,
          forbiddenDisplay: room.roundData.forbiddenDisplay,
          scoreDelta,
          livesDelta,
          players: serializePlayers(room)
        };
        room.lastResult = resObj;
        io.to(room.code).emit('proibida_resultado', resObj);
      } else {
        room.forbidden.pending = {
          player: player.name,
          word: raw,
          votes: {}
        };
        io.to(room.code).emit('proibida_pendente', { player: player.name, word: raw });
      }

      broadcastRoom(room);
      callback({ success: true, status: isCorrect ? 'correta' : isForbidden ? 'proibida' : 'pendente' });
    } catch (err) {
      console.error('[ERRO proibida_falar]', err);
      callback({ success: false, error: 'Erro ao registrar palavra.' });
    }
  });

  function resolveForbiddenPending(room, approved) {
    if (!room.forbidden || !room.forbidden.pending) return;
    const { player: speaker, word } = room.forbidden.pending;
    room.forbidden.pending = null;

    if (approved) {
      room.forbidden.spoken.push({ player: speaker, word, status: 'segura' });
      room.forbidden.turnIndex = (room.forbidden.turnIndex + 1) % room.forbidden.turnOrder.length;
      io.to(room.code).emit('proibida_jogada', { player: speaker, word, status: 'segura' });
    } else {
      io.to(room.code).emit('proibida_recusada', { player: speaker, word });
    }
    broadcastRoom(room);
  }

  socket.on('proibida_avaliar', ({ approve }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.mode !== 'palavra_proibida' || !room.forbidden || !room.forbidden.pending || room.forbidden.finished) {
        return callback({ success: false, error: 'Não há palavra aguardando avaliação.' });
      }
      if (isPlayerSpectator(room, player)) {
        return callback({ success: false, error: 'Espectadores não votam no VAR.' });
      }
      if (room.forbidden.pending.player === player.name) {
        return callback({ success: false, error: 'Você não pode aprovar a própria palavra!' });
      }

      room.forbidden.pending.votes[player.name] = Boolean(approve);

      const values = Object.values(room.forbidden.pending.votes);
      const yesCount = values.filter(Boolean).length;
      const noCount = values.filter(v => !v).length;
      const othersCount = Math.max(1, getPlayingParticipants(room).length - 1);
      const needed = Math.floor(othersCount / 2) + 1;

      if (yesCount >= needed) {
        resolveForbiddenPending(room, true);
      } else if (noCount >= needed) {
        resolveForbiddenPending(room, false);
      } else if (values.length >= othersCount) {
        resolveForbiddenPending(room, yesCount > noCount);
      } else {
        broadcastRoom(room);
      }

      callback({ success: true });
    } catch (err) {
      console.error('[ERRO proibida_avaliar]', err);
      callback({ success: false, error: 'Erro ao registrar avaliação.' });
    }
  });

  socket.on('proibida_forcar_decisao', ({ approve }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_proibida' || !room.forbidden || !room.forbidden.pending) {
      return callback && callback({ success: false, error: 'Apenas o host pode decidir agora.' });
    }
    resolveForbiddenPending(room, Boolean(approve));
    if (callback) callback({ success: true });
  });

  socket.on('proibida_pular', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'palavra_proibida' || !room.forbidden || room.forbidden.finished) {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    if (!player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode pular a vez.' });
    }
    const skippedName = room.forbidden.turnOrder[room.forbidden.turnIndex];
    const skippedPlayer = room.players.find(p => p.name === skippedName);
    if (skippedPlayer) {
      if (room.scoringMode === 'vidas') {
        skippedPlayer.lives = Math.max(0, (skippedPlayer.lives ?? room.startingLives) - 1);
      } else {
        skippedPlayer.score = Math.max(0, skippedPlayer.score - 1);
      }
    }
    room.forbidden.pending = null;
    room.forbidden.turnIndex = (room.forbidden.turnIndex + 1) % room.forbidden.turnOrder.length;
    io.to(room.code).emit('proibida_pulada', {
      player: skippedName,
      scoringMode: room.scoringMode
    });

    // Se no modo vidas sobrou apenas 1 sobrevivente após o pulo, encerra com campeão!
    const champ = getLivesChampion(room);
    if (champ) {
      room.forbidden.finished = true;
      room.forbidden.outcome = 'encerrada';
      room.phase = 'resultado';
      clearRoomTimer(room);
      const scoreDelta = {};
      const livesDelta = {};
      room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });
      if (skippedPlayer) livesDelta[skippedPlayer.name] = -1;
      const resObj = {
        mode: 'palavra_proibida',
        scoringMode: room.scoringMode,
        startingLives: room.startingLives,
        championName: champ,
        outcome: 'encerrada',
        actorName: skippedName,
        word: null,
        category: room.roundData.category,
        correctDisplay: room.roundData.correctDisplay,
        forbiddenDisplay: room.roundData.forbiddenDisplay,
        scoreDelta,
        livesDelta,
        players: serializePlayers(room)
      };
      room.lastResult = resObj;
      io.to(room.code).emit('proibida_resultado', resObj);
    }

    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('proibida_encerrar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_proibida' || !room.forbidden || room.forbidden.finished) {
      return callback && callback({ success: false, error: 'Apenas o host pode encerrar.' });
    }
    room.forbidden.finished = true;
    room.forbidden.outcome = 'encerrada';
    room.phase = 'resultado';
    clearRoomTimer(room);
    const scoreDelta = {};
    const livesDelta = {};
    room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

    const resObj = {
      mode: 'palavra_proibida',
      scoringMode: room.scoringMode,
      startingLives: room.startingLives,
      championName: getLivesChampion(room),
      outcome: 'encerrada',
      actorName: null,
      word: null,
      category: room.roundData.category,
      correctDisplay: room.roundData.correctDisplay,
      forbiddenDisplay: room.roundData.forbiddenDisplay,
      scoreDelta,
      livesDelta,
      players: serializePlayers(room)
    };
    room.lastResult = resObj;
    io.to(room.code).emit('proibida_resultado', resObj);
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 10c. Eventos do modo "Melhor por Letra!"
  socket.on('letra_enviar', ({ word }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.state !== 'jogando' || room.mode !== 'melhor_letra' || room.phase !== 'letra_envio' || !room.letter) {
        return callback({ success: false, error: 'Envio indisponível agora.' });
      }
      if (isPlayerSpectator(room, player)) {
        return callback({ success: false, error: 'Espectadores não enviam resposta.' });
      }
      if (room.letter.entries.some(e => e.player === player.name)) {
        return callback({ success: false, error: 'Você já travou sua resposta!' });
      }

      const raw = String(word || '').trim().slice(0, 45);
      const norm = normalizeText(raw);
      const expectedLetter = room.letter.letter.toLowerCase();

      if (!norm) return callback({ success: false, error: 'Digite uma resposta.' });
      if (!norm.startsWith(expectedLetter)) {
        return callback({ success: false, error: `A resposta precisa começar com a letra "${room.letter.letter}"!` });
      }
      if (room.letter.entries.some(e => normalizeText(e.word) === norm)) {
        return callback({ success: false, error: `"${raw}" já foi travado por outro jogador! Seja mais rápido!` });
      }

      room.letter.entries.push({ player: player.name, word: raw });
      io.to(room.code).emit('letra_travada', { player: player.name, word: raw });

      const playing = getPlayingParticipants(room);
      const allSent = playing.every(p => room.letter.entries.some(e => e.player === p.name));
      if (allSent) {
        room.phase = 'letra_votacao';
      }

      broadcastRoom(room);
      callback({ success: true, allSent });
    } catch (err) {
      console.error('[ERRO letra_enviar]', err);
      callback({ success: false, error: 'Erro ao travar resposta.' });
    }
  });

  socket.on('letra_ir_votacao', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'melhor_letra' || room.phase !== 'letra_envio') {
      return callback && callback({ success: false, error: 'Apenas o host pode avançar.' });
    }
    room.phase = 'letra_votacao';
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 10d. Palavra Secreta com 3 giros escritos em ordem + botão ir para votação
  socket.on('palavra_dica', ({ text }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.state !== 'jogando' || room.mode !== 'palavra_secreta' || !room.secretWord || room.phase !== 'palavra_dicas') {
      return callback && callback({ success: false, error: 'Não é hora de enviar pista.' });
    }
    if (isPlayerSpectator(room, player)) {
      return callback && callback({ success: false, error: 'Espectadores não enviam pistas.' });
    }
    const sw = room.secretWord;
    if (sw.turnOrder[sw.turnIndex] !== player.name) {
      return callback && callback({ success: false, error: `Aguarde a vez de ${sw.turnOrder[sw.turnIndex]}.` });
    }
    const clean = String(text || '').trim().slice(0, 40);
    if (!clean) return callback && callback({ success: false, error: 'Digite uma palavra ou dica curta!' });

    sw.clues.push({ round: sw.roundNum, player: player.name, text: clean });
    io.to(room.code).emit('palavra_dica_nova', { round: sw.roundNum, player: player.name, text: clean });

    sw.turnIndex += 1;
    if (sw.turnIndex >= sw.turnOrder.length) {
      sw.turnIndex = 0;
      if (sw.roundNum >= sw.maxRounds) {
        sw.finished = true;
        room.phase = 'debate';
      } else {
        sw.roundNum += 1;
      }
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('palavra_ir_votacao', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_secreta' || !room.secretWord) {
      return callback && callback({ success: false, error: 'Apenas o host pode ir para votação.' });
    }
    room.secretWord.finished = true;
    room.phase = 'debate';
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 10e. Novo modo híbrido Palavra + Pergunta (3 rodadas ou ir direto p/ votação!)
  socket.on('pp_responder', ({ answer }, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.state !== 'jogando' || room.mode !== 'palavra_pergunta' || !room.wordQuestion || room.phase !== 'pp_resposta') {
      return callback && callback({ success: false, error: 'Envio indisponível agora.' });
    }
    if (isPlayerSpectator(room, player)) {
      return callback && callback({ success: false, error: 'Espectadores não respondem.' });
    }
    const clean = String(answer || '').trim().slice(0, 60);
    if (!clean) return callback && callback({ success: false, error: 'Digite sua resposta!' });

    const wq = room.wordQuestion;
    const ri = wq.roundIdx;
    wq.answersByRound[ri][player.name] = clean;

    const playing = getPlayingParticipants(room);
    const allDone = playing.every(p => Boolean(wq.answersByRound[ri][p.name]));
    if (allDone) {
      wq.revealedRounds[ri] = true;
      room.phase = 'pp_debate';
      io.to(room.code).emit('pp_rodada_revelada', { roundIdx: ri, question: wq.questions[ri], answers: wq.answersByRound[ri] });
    }
    broadcastRoom(room);
    if (callback) callback({ success: true, allDone });
  });

  socket.on('pp_revelar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_pergunta' || !room.wordQuestion) {
      return callback && callback({ success: false, error: 'Apenas o host pode revelar.' });
    }
    const wq = room.wordQuestion;
    const ri = wq.roundIdx;
    wq.revealedRounds[ri] = true;
    room.phase = 'pp_debate';
    io.to(room.code).emit('pp_rodada_revelada', { roundIdx: ri, question: wq.questions[ri], answers: wq.answersByRound[ri] });
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('pp_proxima', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_pergunta' || !room.wordQuestion) {
      return callback && callback({ success: false, error: 'Apenas o host pode avançar.' });
    }
    const wq = room.wordQuestion;
    if (wq.roundIdx + 1 < wq.questions.length) {
      wq.roundIdx += 1;
      room.phase = 'pp_resposta';
    } else {
      room.phase = 'debate';
    }
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  socket.on('pp_ir_votacao', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.mode !== 'palavra_pergunta' || !room.wordQuestion) {
      return callback && callback({ success: false, error: 'Apenas o host pode ir para votação.' });
    }
    room.phase = 'debate';
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // 11. Voltar ao lobby (mantendo placar/vidas!)
  socket.on('voltar_ao_lobby', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (!player.isHost) return callback({ success: false, error: 'Apenas o host pode voltar ao lobby.' });

      clearRoomTimer(room);
      clearCountdownTimer(room);

      room.state = 'lobby';
      room.phase = 'lobby';
      room.roundData = null;
      room.speakingOrder = [];
      room.answers = {};
      room.answersRevealed = false;
      room.votes = {};
      room.votingRevealed = false;
      room.lastResult = null;
      room.drawing = { strokes: [], turnOrder: [], turnIndex: 0, totalTurns: 0, maxTurns: 0 };
      room.forbidden = null;
      room.letter = null;
      room.dupla = null;
      room.auction = null;
      room.maleta = null;
      room.timerDraft = null;
      room.secretWord = null;
      room.wordQuestion = null;
      room.players.forEach(p => {
        p.role = null;
        p.word = null;
        p.clue = null;
        p.extraTag = null;
      });

      broadcastRoom(room);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO voltar_ao_lobby]', err);
      callback({ success: false, error: 'Erro interno ao voltar ao lobby.' });
    }
  });

  // Registra handlers dos 4 modos extras (Ache Sua Dupla, Leilão, Maleta, Troque pelo Timer)
  registerExtraModeHandlers(socket, {
    io,
    findRoomBySocketId,
    isPlayerSpectator,
    getPlayingParticipants,
    broadcastRoom,
    shuffle
  });

  // 12. Desconexão com CARÊNCIA DE 30s (para não derrubar partida quando celular bloqueia tela!)
  socket.on('disconnect', () => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || !player) return;

      player.disconnected = true;
      console.log(`[DESCONEXÃO] ${player.name} desconectou da sala ${room.code} — carência de ${RECONNECT_GRACE_MS / 1000}s.`);
      broadcastRoom(room);

      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      player.disconnectTimer = setTimeout(() => {
        player.disconnectTimer = null;
        if (!rooms.has(room.code) || !player.disconnected) return;
        console.log(`[TIMEOUT] Removendo ${player.name} da sala ${room.code} após carência.`);
        removePlayerFromRoom(room, player, 'desconectou');
      }, RECONNECT_GRACE_MS);
    } catch (err) {
      console.error('[ERRO disconnect]', err);
    }
  });
});

const PORT = process.env.PORT || 3000;

function gracefulShutdown(signal) {
  console.log(`[SHUTDOWN] Recebido ${signal} — salvando ${rooms.size} sala(s) em disco...`);
  roomStore.saveRoomsSync(rooms);
  process.exit(0);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` IMPOSTOR RESENHA rodando na porta ${PORT}`);
  console.log(` Acesse localmente em http://localhost:${PORT}`);
  console.log(`===================================================`);
});
