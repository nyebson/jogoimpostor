const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const {
  SECRET_QUESTIONS,
  DRAWING_WORDS,
  WORD_PAIRS,
  LOCATIONS_DB,
  CATEGORIES_DB,
  MOVIES_DB,
  FORBIDDEN_ROUNDS,
  LETTER_PROMPTS,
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

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Servir arquivos estáticos da pasta public
app.use(express.static(path.join(__dirname, 'public')));

// Rota padrão para servir a SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Salas em memória
const rooms = new Map();

const VALID_MODES = [
  'pergunta_secreta',
  'impostor_desenho',
  'palavra_secreta',
  'locais_funcoes',
  'categoria_item',
  'filmes_series',
  'palavra_proibida',
  'melhor_letra'
];
const VALID_THEMES = ['misto', 'futebol', 'geral'];
const VALID_TIMER_OPTIONS = [45, 60, 90, 120];
const VALID_SCORING_MODES = ['pontos', 'vidas'];
const DEFAULT_LIVES = 3;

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
    lives: p.lives ?? room.startingLives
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
  return (mode === 'palavra_proibida' || mode === 'melhor_letra') ? 2 : 3;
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

// Monta estado público seguro da sala para enviar aos clientes
function serializeRoom(room) {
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
    roundNumber: room.roundNumber,
    aiEnabled: isAIConfigured(),
    aiPinConfigured: isAIPinConfigured(),
    customDeckCount: (room.customDecks[room.mode] || []).length,
    customDeckCounts: Object.fromEntries(VALID_MODES.map(m => [m, (room.customDecks[m] || []).length])),
    historyCount: room.usedKeysByMode[room.mode] ? room.usedKeysByMode[room.mode].size : 0,
    isCustomRound: Boolean(room.roundData && room.roundData.custom),
    isAiRound: Boolean(room.roundData && room.roundData.ai),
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
        needed: Math.floor(Math.max(1, room.players.length - 1) / 2) + 1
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
    players: serializePlayers(room)
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit('sala_atualizada', serializeRoom(room));
}

function sendCustomDecksToHost(room) {
  const host = room.players.find(p => p.isHost);
  if (!host) return;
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
    if (host) {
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
    case 'impostor_desenho': return `Dica: ${d.hint}`;
    case 'palavra_secreta': return d.impostor;
    case 'locais_funcoes': return `Sabia o local (${d.location}), mas não a função`;
    case 'categoria_item': return `Sabia só a categoria: ${d.category}`;
    case 'filmes_series': return `Sabia gênero/ano: ${d.genre} (${d.year})`;
    default: return '';
  }
}

// Finaliza o cálculo e emite resultado (ou abre fase de chute do impostor)
function finishVotingReveal(room) {
  if (!rooms.has(room.code) || room.state !== 'jogando') return;

  room.votingRevealed = true;
  clearRoomTimer(room);

  const voteCounts = {};
  room.players.forEach(p => {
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
        // Todos fora do topo perdem 1 vida (se nem todos empataram)
        if (mostVotedPlayers.length < room.players.length) {
          room.players.forEach(p => {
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

  const impostor = room.players.find(p => p.role === 'Impostor');
  const impostorName = impostor ? impostor.name : '';

  // Só é considerado pego se for o ÚNICO mais votado (empate salva o Impostor!)
  const isTie = mostVotedPlayers.length > 1;
  const wasImpostorCaught = mostVotedPlayers.length === 1 && mostVotedPlayers[0] === impostorName;

  const scoreDelta = {};
  const livesDelta = {};
  room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

  if (room.scoringMode === 'vidas') {
    if (wasImpostorCaught) {
      // Impostor perde 1 vida (se acertar o chute final, salva a vida!)
      if (impostor && impostor.lives > 0) {
        impostor.lives = Math.max(0, impostor.lives - 1);
        livesDelta[impostor.name] = -1;
      }
    } else {
      // Impostor escapou! Civis que erraram o voto perdem 1 vida
      room.players.forEach(p => {
        if (p.name !== impostorName && room.votes[p.name] !== impostorName && p.lives > 0) {
          p.lives = Math.max(0, p.lives - 1);
          livesDelta[p.name] = -1;
        }
      });
    }
  } else if (wasImpostorCaught) {
    // Civis que votaram no Impostor ganham +2
    room.players.forEach(p => {
      if (p.name !== impostorName && room.votes[p.name] === impostorName) {
        p.score += 2;
        scoreDelta[p.name] = 2;
      }
    });
  } else {
    // Impostor escapou! +3 pts
    if (impostor) {
      impostor.score += 3;
      scoreDelta[impostor.name] = 3;
    }
    // Civis que acertaram mesmo sendo minoria ganham +1 pt de faro
    room.players.forEach(p => {
      if (p.name !== impostorName && room.votes[p.name] === impostorName) {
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
    impostorName,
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
    `[VOTACAO_REVELADA] Sala ${room.code}: Impostor=${impostorName}, Mais votados=${mostVotedPlayers.join(', ') || 'nenhum'}, Pego=${wasImpostorCaught}`
  );

  io.to(room.code).emit('resultado_votacao', baseResult);
  broadcastRoom(room);
}

io.on('connection', (socket) => {
  console.log(`[CONEXÃO] Novo socket conectado: ${socket.id}`);

  // 1. Criar sala (aceita string ou objeto { playerName, usedHistory, customDecks })
  socket.on('criar_sala', (payload, callback) => {
    try {
      const rawName = typeof payload === 'string' ? payload : (payload && payload.playerName);
      const name = (rawName || '').trim().slice(0, 18);
      if (!name) {
        return callback({ success: false, error: 'Nome do jogador é obrigatório.' });
      }

      // Carrega histórico entre dias salvo no navegador do Host
      const usedKeysByMode = {};
      if (payload && payload.usedHistory && typeof payload.usedHistory === 'object') {
        VALID_MODES.forEach(m => {
          const arr = payload.usedHistory[m];
          if (Array.isArray(arr)) {
            usedKeysByMode[m] = new Set(arr.filter(x => typeof x === 'string').slice(-600));
          }
        });
      }

      // Carrega Baralho da Galera salvo no navegador do Host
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

      const roomCode = generateRoomCode();
      const newRoom = {
        code: roomCode,
        state: 'lobby',
        phase: 'lobby',
        mode: 'pergunta_secreta', // Modo destaque inspirado no Sport Resenha!
        theme: 'misto',           // Foco em futebol (~65%), mas não 100%!
        secretVoting: true,       // Votação secreta com contagem "3, 2, 1"
        debateSeconds: 90,
        scoringMode: 'pontos',    // 'pontos' | 'vidas'
        startingLives: DEFAULT_LIVES,
        roundNumber: 0,
        usedKeysByMode,
        customDecks,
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
        votes: {},
        votingRevealed: false,
        lastResult: null,
        timer: { running: false, endsAt: null, duration: 90 },
        timerTimeout: null,
        countdownTimeout: null,
        players: [
          {
            id: socket.id,
            name,
            isHost: true,
            score: 0,
            lives: DEFAULT_LIVES,
            role: null,
            word: null,
            clue: null,
            extraTag: null
          }
        ]
      };

      rooms.set(roomCode, newRoom);
      socket.join(roomCode);

      console.log(`[CRIAR] Sala ${roomCode} criada por ${name} (${socket.id})`);
      callback({ success: true, room: serializeRoom(newRoom), customDecks: newRoom.customDecks });
    } catch (err) {
      console.error('[ERRO criar_sala]', err);
      callback({ success: false, error: 'Erro interno ao criar sala.' });
    }
  });

  // 2. Entrar na sala
  socket.on('entrar_sala', ({ roomCode, playerName }, callback) => {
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
      if (room.state !== 'lobby') {
        return callback({ success: false, error: 'O jogo já iniciou nesta sala. Aguarde a próxima rodada!' });
      }
      if (room.players.length >= 12) {
        return callback({ success: false, error: 'Esta sala está cheia (máx. 12 jogadores).' });
      }
      if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        return callback({ success: false, error: 'Já existe um jogador com este nome na sala.' });
      }

      room.players.push({
        id: socket.id,
        name,
        isHost: false,
        score: 0,
        lives: room.startingLives,
        role: null,
        word: null,
        clue: null,
        extraTag: null
      });
      socket.join(formattedCode);

      console.log(`[ENTRAR] ${name} (${socket.id}) entrou na sala ${formattedCode}`);
      callback({ success: true, room: serializeRoom(room) });
      broadcastRoom(room);
    } catch (err) {
      console.error('[ERRO entrar_sala]', err);
      callback({ success: false, error: 'Erro interno ao entrar na sala.' });
    }
  });

  // 3. Alterar configurações no lobby (modo, tema, votação secreta, tempo)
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

      console.log(`[CONFIG] Sala ${room.code}: modo=${room.mode} tema=${room.theme} secreta=${room.secretVoting} tempo=${room.debateSeconds}s`);
      broadcastRoom(room);
      if (callback) callback({ success: true });
    } catch (err) {
      console.error('[ERRO mudar_config]', err);
      if (callback) callback({ success: false, error: 'Erro ao atualizar configuração.' });
    }
  });

  // Compatibilidade com evento antigo mudar_modo
  socket.on('mudar_modo', (newMode, callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost || room.state !== 'lobby' || !VALID_MODES.includes(newMode)) {
      return callback && callback({ success: false, error: 'Não foi possível alterar o modo.' });
    }
    room.mode = newMode;
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Zerar placar da sala
  socket.on('zerar_placar', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode zerar o placar.' });
    }
    room.players.forEach(p => {
      p.score = 0;
      p.lives = room.startingLives;
    });
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Limpar histórico de cartas já usadas na sala (Host)
  socket.on('limpar_historico', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || !player.isHost) {
      return callback && callback({ success: false, error: 'Apenas o host pode limpar o histórico.' });
    }
    room.usedKeysByMode = {};
    broadcastRoom(room);
    if (callback) callback({ success: true });
  });

  // Baralho da Galera: adicionar carta personalizada na fila do modo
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

      console.log(`[IA] Sala ${room.code} gerou ${toAdd.length} carta(s) para ${targetMode} (tema: ${topic || 'Futebol'})`);
      sendCustomDecksToHost(room);
      broadcastRoom(room);
      callback({ success: true, added: toAdd.length, customDecks: room.customDecks });
    } catch (err) {
      console.error('[ERRO gerar_carta_ia]', err);
      callback({ success: false, error: err.message || 'Erro ao gerar cartas com IA.' });
    }
  });

  // 4. Iniciar jogo
  socket.on('iniciar_jogo', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (!player.isHost) return callback({ success: false, error: 'Apenas o host pode iniciar o jogo.' });
      const minP = minPlayersForMode(room.mode);
      if (room.players.length < minP) return callback({ success: false, error: `São necessários pelo menos ${minP} jogadores para este modo.` });
      if (room.state !== 'lobby') return callback({ success: false, error: 'O jogo já está em andamento.' });

      clearRoomTimer(room);
      clearCountdownTimer(room);

      const impostorIndex = Math.floor(Math.random() * room.players.length);
      room.speakingOrder = shuffle(room.players.map(p => p.name));
      room.roundNumber += 1;
      room.answers = {};
      room.answersRevealed = false;
      room.votes = {};
      room.votingRevealed = false;
      room.lastResult = null;
      room.drawing = { strokes: [], turnOrder: [], turnIndex: 0, totalTurns: 0, maxTurns: 0 };
      room.forbidden = null;
      room.letter = null;

      // Distribuição de conteúdo por modo — sem repetir até esgotar todas as cartas do modo!
      if (room.mode === 'pergunta_secreta') {
        const q = drawCard(room, 'pergunta_secreta', SECRET_QUESTIONS);
        room.roundData = q;
        room.phase = 'resposta';

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = q.impostor;
            p.clue = 'Responda com sinceridade em segredo! Só na revelação todos vão descobrir quem recebeu a pergunta diferente.';
            p.extraTag = `TEMA: ${q.topic.toUpperCase()}`;
          } else {
            p.role = 'Civil';
            p.word = q.civil;
            p.clue = 'Responda com sinceridade em segredo! Só na revelação todos vão descobrir quem recebeu a pergunta diferente.';
            p.extraTag = `TEMA: ${q.topic.toUpperCase()}`;
          }
        });
      } else if (room.mode === 'impostor_desenho') {
        const d = drawCard(room, 'impostor_desenho', DRAWING_WORDS);
        room.roundData = d;
        room.phase = 'desenho';

        const order = shuffle(room.players.map(p => p.name));
        room.drawing = {
          strokes: [],
          turnOrder: order,
          turnIndex: 0,
          totalTurns: 0,
          maxTurns: order.length * 2 // 2 voltas de 1 traço cada!
        };

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = `Dica: ${d.hint}`;
            p.clue = 'Você NÃO vê a palavra exata, mas tem essa dica! Faça 1 traço convincente na sua vez para se misturar.';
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
        room.phase = 'debate';

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = pair.impostor;
            p.clue = 'Descreva sua palavra com cuidado sem entregá-la. Ninguém sabe se tem a palavra diferente até a revelação!';
            p.extraTag = 'DIFERENÇA SUTIL';
          } else {
            p.role = 'Civil';
            p.word = pair.civil;
            p.clue = 'Descreva sua palavra com cuidado sem entregá-la. Ninguém sabe se tem a palavra diferente até a revelação!';
            p.extraTag = 'DIFERENÇA SUTIL';
          }
        });
      } else if (room.mode === 'locais_funcoes') {
        const loc = drawCard(room, 'locais_funcoes', LOCATIONS_DB);
        room.roundData = loc;
        room.phase = 'debate';
        const shuffledRoles = shuffle(loc.roles);

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = loc.location;
            p.clue = `Você sabe o local (${loc.location}), mas NÃO a função de ninguém. Finja ter uma função natural nesse lugar!`;
            p.extraTag = 'SEM FUNÇÃO';
          } else {
            const fn = shuffledRoles[idx % shuffledRoles.length];
            p.role = fn;
            p.word = loc.location;
            p.clue = `Você está em "${loc.location}" exercendo a função: ${fn}. Fale como alguém dessa função!`;
            p.extraTag = `FUNÇÃO: ${fn.toUpperCase()}`;
          }
        });
      } else if (room.mode === 'categoria_item') {
        const cat = drawCard(room, 'categoria_item', CATEGORIES_DB);
        room.roundData = cat;
        room.phase = 'debate';

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = cat.category;
            p.clue = `Dica: você sabe a categoria (${cat.category}), mas não o item exato! Escute bem antes de falar.`;
            p.extraTag = 'SÓ A CATEGORIA';
          } else {
            p.role = 'Civil';
            p.word = cat.item;
            p.clue = `Categoria: ${cat.category} | Seu item: ${cat.item}.`;
            p.extraTag = cat.category.toUpperCase();
          }
        });
      } else if (room.mode === 'filmes_series') {
        const mov = drawCard(room, 'filmes_series', MOVIES_DB);
        room.roundData = mov;
        room.phase = 'debate';

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = `${mov.genre} (${mov.year})`;
            p.clue = `Dica: você sabe o gênero (${mov.genre}) e o ano (${mov.year}), mas não o título!`;
            p.extraTag = 'GÊNERO + ANO';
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
          turnOrder: shuffle(room.players.map(p => p.name)),
          turnIndex: 0,
          spoken: [],
          pending: null,
          finished: false,
          outcome: null,
          winnerName: null,
          loserName: null
        };
        room.players.forEach(p => {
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
        room.players.forEach(p => {
          p.role = 'Participante';
          p.word = `${lp.prompt} (${letter})`;
          p.clue = `Seja rápido! Envie um nome começando com "${letter}" antes que alguém trave.`;
          p.extraTag = `LETRA ${letter}`;
        });
      }

      room.state = 'jogando';

      console.log(
        `[JOGO_INICIADO] Sala ${room.code} R${room.roundNumber} (${room.mode}/${room.theme}). Impostor: ${room.players[impostorIndex].name}`
      );

      room.players.forEach(p => {
        const isBlind = room.mode === 'pergunta_secreta' || room.mode === 'palavra_secreta';
        const isParty = room.mode === 'palavra_proibida' || room.mode === 'melhor_letra';
        io.to(p.id).emit('jogo_iniciado', {
          mode: room.mode,
          phase: room.phase,
          blindMode: isBlind,
          isPartyMode: isParty,
          role: isBlind ? 'Participante' : p.role,
          word: p.word,
          clue: p.clue,
          extraTag: p.extraTag
        });
      });

      broadcastRoom(room);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO iniciar_jogo]', err);
      callback({ success: false, error: 'Erro interno ao iniciar o jogo.' });
    }
  });

function emitAnswersRevealed(room) {
  room.players.forEach(p => {
    const isImp = p.role === 'Impostor';
    io.to(p.id).emit('respostas_reveladas', {
      mainQuestion: room.roundData.civil,
      answers: room.answers,
      youAreImpostor: isImp,
      yourQuestion: p.word,
      impostorTip: isImp ? room.roundData.hint : null
    });
  });
}

// 5. Enviar resposta secreta (modo pergunta_secreta)
  socket.on('enviar_resposta', ({ answer }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.state !== 'jogando' || room.mode !== 'pergunta_secreta') {
        return callback({ success: false, error: 'Ação inválida agora.' });
      }
      if (room.answersRevealed) {
        return callback({ success: false, error: 'As respostas já foram reveladas!' });
      }
      const clean = (answer || '').trim().slice(0, 60);
      if (!clean) {
        return callback({ success: false, error: 'Escreva sua resposta antes de enviar.' });
      }

      room.answers[player.name] = clean;

      // Quando TODOS responderem, revela automaticamente e inicia fase de debate!
      const allAnswered = room.players.every(p => Boolean(room.answers[p.name]));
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

  // Host pode revelar respostas mesmo se alguém demorar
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

  // 6. Desenho compartilhado (modo impostor_desenho — 1 traço por turno)
  socket.on('desenho_traco', (stroke) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.state !== 'jogando' || room.mode !== 'impostor_desenho' || room.phase !== 'desenho') return;

    const currentDrawer = room.drawing.turnOrder[room.drawing.turnIndex];
    if (currentDrawer !== player.name) return;

    // Sanitiza pontos normalizados [0..1]
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 1) return;
    const cleanStroke = {
      color: typeof stroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(stroke.color) ? stroke.color : '#a855f7',
      size: Math.min(18, Math.max(2, Number(stroke.size) || 5)),
      author: player.name,
      points: stroke.points.slice(0, 400).map(pt => ({
        x: Math.min(1, Math.max(0, Number(pt.x) || 0)),
        y: Math.min(1, Math.max(0, Number(pt.y) || 0))
      }))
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

  socket.on('desenho_passar_turno', (callback) => {
    const { room, player } = findRoomBySocketId(socket.id);
    if (!room || room.mode !== 'impostor_desenho' || room.phase !== 'desenho') {
      return callback && callback({ success: false, error: 'Ação indisponível.' });
    }
    const currentDrawer = room.drawing.turnOrder[room.drawing.turnIndex];
    if (!player.isHost && currentDrawer !== player.name) {
      return callback && callback({ success: false, error: 'Não é sua vez.' });
    }
    room.drawing.turnIndex = (room.drawing.turnIndex + 1) % room.drawing.turnOrder.length;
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

  // 7. Timer sincronizado de debate ("Sustente a sua tese!")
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
  socket.on('votar_jogador', ({ targetName }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      if (room.state !== 'jogando') return callback({ success: false, error: 'O jogo não está em andamento.' });
      if (room.votingRevealed || room.phase === 'contagem') {
        return callback({ success: false, error: 'A votação já foi encerrada.' });
      }
      if (room.phase === 'resposta' || room.phase === 'proibida' || room.phase === 'letra_envio') {
        return callback({ success: false, error: 'A votação ainda não começou.' });
      }

      if (!targetName) {
        delete room.votes[player.name];
      } else {
        if (targetName === player.name) {
          return callback({ success: false, error: 'Você não pode votar em si mesmo.' });
        }
        const targetExists = room.players.some(p => p.name === targetName);
        if (!targetExists) {
          return callback({ success: false, error: 'Jogador não encontrado.' });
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

      const scoreDelta = {};
      const livesDelta = {};
      room.players.forEach(p => { scoreDelta[p.name] = 0; livesDelta[p.name] = 0; });

      if (isCorrect) {
        room.forbidden.spoken.push({ player: player.name, word: raw, status: 'correta' });
        room.forbidden.finished = true;
        room.forbidden.outcome = 'vitoria';
        room.forbidden.winnerName = player.name;
        if (room.scoringMode === 'vidas') {
          room.players.forEach(p => {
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

        io.to(room.code).emit('proibida_resultado', {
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
        });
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
          room.players.forEach(p => {
            if (p.name !== player.name) {
              p.score += 2;
              scoreDelta[p.name] = 2;
            }
          });
        }
        room.phase = 'resultado';
        clearRoomTimer(room);

        io.to(room.code).emit('proibida_resultado', {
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
        });
      } else {
        // Entra em revisão do grupo (VAR da Resenha!) antes de passar o turno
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

  // Helper para concluir decisão do VAR na Palavra Proibida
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

  // Outros jogadores aprovam ou recusam a palavra dita
  socket.on('proibida_avaliar', ({ approve }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || room.mode !== 'palavra_proibida' || !room.forbidden || !room.forbidden.pending || room.forbidden.finished) {
        return callback({ success: false, error: 'Não há palavra aguardando avaliação.' });
      }
      if (room.forbidden.pending.player === player.name) {
        return callback({ success: false, error: 'Você não pode aprovar a própria palavra!' });
      }

      const isApprove = Boolean(approve);
      room.forbidden.pending.votes[player.name] = isApprove;

      const values = Object.values(room.forbidden.pending.votes);
      const yesCount = values.filter(Boolean).length;
      const noCount = values.filter(v => !v).length;
      const othersCount = Math.max(1, room.players.length - 1);
      const needed = Math.floor(othersCount / 2) + 1;

      if (yesCount >= needed) {
        resolveForbiddenPending(room, true);
      } else if (noCount >= needed) {
        resolveForbiddenPending(room, false);
      } else if (values.length >= othersCount) {
        // Empate raro (ex: 1x1 com 3 jogadores): recusa por segurança para exigir palavra indiscutível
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

  // Host pode desempatar / forçar decisão do VAR se alguém travar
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

    io.to(room.code).emit('proibida_resultado', {
      scoringMode: room.scoringMode,
      startingLives: room.startingLives,
      championName: null,
      outcome: 'encerrada',
      actorName: null,
      word: null,
      category: room.roundData.category,
      correctDisplay: room.roundData.correctDisplay,
      forbiddenDisplay: room.roundData.forbiddenDisplay,
      scoreDelta,
      livesDelta,
      players: serializePlayers(room)
    });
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
      if (room.letter.entries.some(e => e.player === player.name)) {
        return callback({ success: false, error: 'Você já travou sua resposta!' });
      }

      const raw = String(word || '').trim().slice(0, 45);
      const norm = normalizeText(raw);
      const expectedLetter = room.letter.letter.toLowerCase();

      if (!norm) {
        return callback({ success: false, error: 'Digite uma resposta.' });
      }
      if (!norm.startsWith(expectedLetter)) {
        return callback({ success: false, error: `A resposta precisa começar com a letra "${room.letter.letter}"!` });
      }
      if (room.letter.entries.some(e => normalizeText(e.word) === norm)) {
        return callback({ success: false, error: `"${raw}" já foi travado por outro jogador! Seja mais rápido!` });
      }

      room.letter.entries.push({ player: player.name, word: raw });
      io.to(room.code).emit('letra_travada', { player: player.name, word: raw });

      const allSent = room.players.every(p => room.letter.entries.some(e => e.player === p.name));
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

  // 11. Voltar ao lobby (mantendo placar acumulado!)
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
      room.players.forEach(p => {
        p.role = null;
        p.word = null;
        p.clue = null;
        p.extraTag = null;
      });

      console.log(`[REINICIAR] Sala ${room.code} voltou ao lobby.`);
      broadcastRoom(room);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO voltar_ao_lobby]', err);
      callback({ success: false, error: 'Erro interno ao voltar ao lobby.' });
    }
  });

  // 12. Desconexão
  socket.on('disconnect', () => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room || !player) return;

      console.log(`[DESCONEXÃO] ${player.name} (${socket.id}) saiu da sala ${room.code}`);
      room.players = room.players.filter(p => p.id !== socket.id);

      // Limpa votos/respostas relacionados
      delete room.votes[player.name];
      delete room.answers[player.name];
      Object.entries(room.votes).forEach(([voter, target]) => {
        if (target === player.name) delete room.votes[voter];
      });
      room.speakingOrder = room.speakingOrder.filter(n => n !== player.name);

      if (room.drawing.turnOrder.length > 0) {
        room.drawing.turnOrder = room.drawing.turnOrder.filter(n => n !== player.name);
        if (room.drawing.turnOrder.length > 0) {
          room.drawing.turnIndex = room.drawing.turnIndex % room.drawing.turnOrder.length;
        }
      }

      if (room.forbidden && room.forbidden.turnOrder.length > 0) {
        if (room.forbidden.pending) {
          delete room.forbidden.pending.votes[player.name];
          if (room.forbidden.pending.player === player.name) {
            room.forbidden.pending = null;
          }
        }
        room.forbidden.turnOrder = room.forbidden.turnOrder.filter(n => n !== player.name);
        if (room.forbidden.turnOrder.length > 0) {
          room.forbidden.turnIndex = room.forbidden.turnIndex % room.forbidden.turnOrder.length;
        }
      }

      if (room.players.length === 0) {
        clearRoomTimer(room);
        clearCountdownTimer(room);
        rooms.delete(room.code);
        console.log(`[SALA] Sala ${room.code} removida por ficar vazia.`);
        return;
      }

      if (player.isHost) {
        room.players[0].isHost = true;
        sendCustomDecksToHost(room);
        console.log(`[HOST] Novo host na sala ${room.code}: ${room.players[0].name}`);
      }

      const minNeeded = minPlayersForMode(room.mode);
      const isPartyMode = room.mode === 'palavra_proibida' || room.mode === 'melhor_letra';
      if (room.state === 'jogando' && (room.players.length < minNeeded || (!isPartyMode && player.role === 'Impostor'))) {
        clearRoomTimer(room);
        clearCountdownTimer(room);
        room.state = 'lobby';
        room.phase = 'lobby';
        room.roundData = null;
        room.forbidden = null;
        room.letter = null;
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
          message: !isPartyMode && player.role === 'Impostor'
            ? `O Impostor (${player.name}) saiu! Voltando ao lobby.`
            : `Menos de ${minNeeded} jogadores na sala. Voltando ao lobby.`
        });
      } else {
        broadcastVotes(room);
      }

      broadcastRoom(room);
    } catch (err) {
      console.error('[ERRO disconnect]', err);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` IMPOSTOR RESENHA rodando na porta ${PORT}`);
  console.log(` Acesse localmente em http://localhost:${PORT}`);
  console.log(`===================================================`);
});
