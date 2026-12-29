/**
 * Persistência leve das salas em disco (JSON atômico) para sobreviver a reinícios do servidor.
 * Remove timers e referências de socket antes de gravar, e descarta salas inativas há mais de 6h.
 */
const fs = require('fs');
const path = require('path');

const DEFAULT_FILE = path.join(__dirname, '..', 'data', 'rooms_snapshot.json');
const MAX_ROOM_AGE_MS = 6 * 60 * 60 * 1000; // 6 horas

function sanitizeRoomForDisk(room) {
  const players = (room.players || []).map(p => ({
    id: null,
    sessionId: p.sessionId,
    name: p.name,
    isHost: Boolean(p.isHost),
    score: Number(p.score) || 0,
    lives: Number(p.lives ?? room.startingLives ?? 3),
    // Após reiniciar o servidor, todo mundo volta como desconectado até reconectar
    disconnected: true,
    disconnectTimer: null,
    role: p.role || null,
    word: p.word || null,
    clue: p.clue || null,
    extraTag: p.extraTag || null
  }));

  return {
    code: room.code,
    createdAt: room.createdAt || Date.now(),
    updatedAt: Date.now(),
    state: room.state,
    phase: room.phase,
    mode: room.mode,
    theme: room.theme,
    scoringMode: room.scoringMode,
    startingLives: room.startingLives,
    auctionFormat: room.auctionFormat || 'reduzido',
    roundNumber: room.roundNumber || 0,
    impostorCount: room.impostorCount || 1,
    secretVoting: Boolean(room.secretVoting),
    timerDuration: room.timerDuration || 90,
    timer: room.timer ? { running: false, endsAt: null, duration: room.timer.duration || 90 } : { running: false, endsAt: null, duration: 90 },
    timerTimeout: null,
    timerInterval: null,
    countdownTimeout: null,
    speakingOrder: room.speakingOrder || [],
    roundData: room.roundData || null,
    answers: room.answers || {},
    answersRevealed: Boolean(room.answersRevealed),
    votes: room.votes || {},
    votingRevealed: Boolean(room.votingRevealed),
    lastResult: room.lastResult || null,
    usedKeysByMode: Object.fromEntries(
      Object.entries(room.usedKeysByMode || {}).map(([k, v]) => [k, v instanceof Set ? Array.from(v) : (Array.isArray(v) ? v : [])])
    ),
    customDecks: room.customDecks || {},
    savedScores: room.savedScores || {},
    drawing: room.drawing || { strokes: [], turnOrder: [], turnIndex: 0, totalTurns: 0, maxTurns: 0 },
    forbidden: room.forbidden || null,
    letter: room.letter || null,
    secretWord: room.secretWord || null,
    wordQuestion: room.wordQuestion || null,
    dupla: room.dupla || null,
    auction: room.auction || null,
    maleta: room.maleta || null,
    timerDraft: room.timerDraft || null,
    players
  };
}

function createRoomStore(filePath = process.env.ROOMS_SNAPSHOT_FILE || DEFAULT_FILE) {
  let saveTimer = null;

  function saveRoomsSync(roomsMap) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const data = {
        version: 1,
        savedAt: Date.now(),
        rooms: Array.from(roomsMap.values()).map(sanitizeRoomForDisk)
      };
      const tmp = `${filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, filePath);
      return true;
    } catch (err) {
      console.error('[PERSISTÊNCIA] Erro ao salvar salas:', err.message);
      return false;
    }
  }

  function scheduleSave(roomsMap, delayMs = 300) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveRoomsSync(roomsMap);
    }, delayMs);
    if (typeof saveTimer.unref === 'function') saveTimer.unref();
  }

  function loadRooms(roomsMap) {
    try {
      if (!fs.existsSync(filePath)) return 0;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) return 0;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed.rooms) ? parsed.rooms : [];
      const now = Date.now();
      let loaded = 0;

      for (const r of list) {
        if (!r || !r.code) continue;
        if (now - (r.updatedAt || r.createdAt || 0) > MAX_ROOM_AGE_MS) continue;
        r.timer = r.timer || { running: false, endsAt: null, duration: 90 };
        r.timer.running = false;
        r.timer.endsAt = null;
        r.timerTimeout = null;
        r.timerInterval = null;
        r.countdownTimeout = null;
        r.savedScores = (r.savedScores && typeof r.savedScores === 'object') ? r.savedScores : {};
        const restoredUsed = {};
        if (r.usedKeysByMode && typeof r.usedKeysByMode === 'object') {
          Object.entries(r.usedKeysByMode).forEach(([k, v]) => {
            restoredUsed[k] = new Set(Array.isArray(v) ? v : []);
          });
        }
        r.usedKeysByMode = restoredUsed;
        r.players = (r.players || []).map(p => ({
          ...p,
          id: null,
          disconnected: true,
          disconnectTimer: null
        }));
        roomsMap.set(r.code, r);
        loaded++;
      }
      if (loaded > 0) {
        console.log(`[PERSISTÊNCIA] ${loaded} sala(s) restaurada(s) do disco.`);
      }
      return loaded;
    } catch (err) {
      console.error('[PERSISTÊNCIA] Erro ao carregar salas:', err.message);
      return 0;
    }
  }

  return { saveRoomsSync, scheduleSave, loadRooms, filePath };
}

module.exports = { createRoomStore, sanitizeRoomForDisk };
