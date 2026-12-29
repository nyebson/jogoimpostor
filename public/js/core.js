    const socket = io();

    // ==================== HELPERS DE SEGURANÇA & ÁUDIO ====================
    function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    let soundEnabled = localStorage.getItem('resenha_sound') !== 'off';
    let audioCtx = null;

    function playTone(freq, duration = 0.12, type = 'sine', vol = 0.08) {
      if (!soundEnabled) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = vol;
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
        osc.stop(audioCtx.currentTime + duration);
      } catch (_) {}
    }

    function playBeepCountdown(n) {
      if (n > 0) playTone(520 + (3 - n) * 140, 0.16, 'triangle', 0.1);
      else {
        playTone(880, 0.25, 'triangle', 0.12);
        setTimeout(() => playTone(1174, 0.28, 'sine', 0.09), 110);
      }
    }

    function playWhistle() {
      playTone(1700, 0.18, 'sine', 0.07);
      setTimeout(() => playTone(1550, 0.35, 'sine', 0.06), 190);
    }

    const MODE_INFO = {
      pergunta_secreta: {
        label: '❓ Pergunta Secreta',
        desc: 'Ninguém sabe quem é o Impostor ao responder! Ele só descobre quando as lousas abrem e precisa sustentar a tese.'
      },
      palavra_pergunta: {
        label: '🧩 Palavra + Pergunta',
        desc: 'Híbrido às cegas! Civis e Impostor têm palavras parecidas e o jogo faz até 3 perguntas com respostas parecidas (ou vá direto p/ votação).'
      },
      impostor_desenho: {
        label: '🎨 Impostor pelo Desenho',
        desc: 'Lousa compartilhada com 1 traço por vez. O Impostor tem uma dica para se misturar!'
      },
      palavra_secreta: {
        label: '🔤 Palavra Secreta',
        desc: 'Às cegas! Na sua vez, digite 1 palavra ligada à sua carta (até 3 giros — ou vá direto p/ votação!).'
      },
      locais_funcoes: {
        label: '🏟️ Locais & Funções',
        desc: 'Estilo Spyfall: Civis veem o local + função. O Impostor recebe só 6 possíveis locais como dica para descobrir onde estão!'
      },
      categoria_item: {
        label: '📂 Categoria + Item',
        desc: 'Civis veem o item exato; o Impostor sabe apenas a categoria como dica.'
      },
      filmes_series: {
        label: '🎬 Filmes & Séries',
        desc: 'Civis veem o título; o Impostor sabe o gênero e o ano de lançamento!'
      },
      palavra_proibida: {
        label: '🚫 Palavra Proibida!',
        desc: 'Todos citam nomes da categoria na vez: 1 palavra dá VITÓRIA (+3) e 1 te ELIMINA na hora!'
      },
      melhor_letra: {
        label: '🔠 Melhor por Letra!',
        desc: 'Critério + letra sorteada! Trave seu nome antes dos outros e vote no melhor no 3, 2, 1!'
      },
      ache_dupla: {
        label: '🤝 Ache Sua Dupla!',
        desc: '5+ jogadores: duplas secretas + Impostor com dica do universo. Dê pistas e aperte a mão da sua dupla no 3, 2, 1!'
      },
      leilao_time: {
        label: '🔨 Leilão de Time!',
        desc: 'Trava de posição! Monte 5 vagas (R$ 50) ou Time Completo 11v (R$ 110) com jogadores polivalentes.'
      },
      jogo_maleta: {
        label: '💼 Jogo da Maleta!',
        desc: 'Maletas escalam (+3 sobrando). Todos abrem 1 maleta; depois volta pro 1º decidir Ficar ou escolher o Choque!'
      },
      troque_timer: {
        label: '⏱️ Troque pelo Timer!',
        desc: 'Pare o cronômetro o mais perto do tempo-alvo para escolher entre o craque revelado ou a carta misteriosa ?'
      }
    };

    const THEME_LABELS = {
      misto: { short: 'Foco Fut', full: '⚽+🎲 Misto (Foco em Futebol)' },
      futebol: { short: '100% Fut', full: '⚽ Só Futebol & Resenha' },
      geral: { short: 'Geral', full: '🎲 Geral & Pop' }
    };

    // ==================== REFERÊNCIAS DOM ====================
    const screens = {
      welcome: document.getElementById('screen-welcome'),
      lobby: document.getElementById('screen-lobby'),
      game: document.getElementById('screen-game')
    };

    const el = {
      toastContainer: document.getElementById('toast-container'),
      toast: document.getElementById('toast'),
      toastMsg: document.getElementById('toast-message'),
      btnOpenHelp: document.getElementById('btn-open-help'),
      modalHelp: document.getElementById('modal-help'),
      btnCloseHelp: document.getElementById('btn-close-help'),
      btnSound: document.getElementById('btn-toggle-sound'),
      connDot: document.getElementById('conn-dot'),
      connText: document.getElementById('conn-text'),
      countdownOverlay: document.getElementById('countdown-overlay'),
      countdownNumber: document.getElementById('countdown-number'),
      // Welcome
      nickname: document.getElementById('input-nickname'),
      roomCode: document.getElementById('input-room-code'),
      btnCreate: document.getElementById('btn-create-room'),
      btnJoin: document.getElementById('btn-join-room'),
      // Lobby
      lobbyCode: document.getElementById('lobby-room-code'),
      btnCopy: document.getElementById('btn-copy-code'),
      btnShare: document.getElementById('btn-share-link'),
      playerCount: document.getElementById('lobby-player-count'),
      themeBadge: document.getElementById('lobby-theme-badge'),
      themeHost: document.getElementById('lobby-theme-host'),
      themeGuest: document.getElementById('lobby-theme-guest'),
      modeSelect: document.getElementById('lobby-mode-select'),
      modeDisplay: document.getElementById('lobby-mode-display'),
      modeText: document.getElementById('lobby-mode-text'),
      modeDesc: document.getElementById('lobby-mode-desc'),
      auctionFormatWrap: document.getElementById('lobby-auction-format-wrap'),
      auctionFormatHost: document.getElementById('lobby-auction-format-host'),
      auctionFormatGuest: document.getElementById('lobby-auction-format-guest'),
      btnSecretVote: document.getElementById('btn-toggle-secret-vote'),
      secretVoteGuest: document.getElementById('lobby-secret-vote-guest'),
      timerSelect: document.getElementById('lobby-timer-select'),
      timerGuest: document.getElementById('lobby-timer-guest'),
      scoringHost: document.getElementById('lobby-scoring-host'),
      scoringGuest: document.getElementById('lobby-scoring-guest'),
      livesCountWrap: document.getElementById('lobby-lives-count-wrap'),
      impostorCountWrap: document.getElementById('lobby-impostor-count-wrap'),
      impostorHost: document.getElementById('lobby-impostor-host'),
      impostorGuest: document.getElementById('lobby-impostor-guest'),
      infiniteHost: document.getElementById('lobby-infinite-host'),
      btnOpenCustom: document.getElementById('btn-open-custom-deck'),
      btnOpenAI: document.getElementById('btn-open-ai-deck'),
      customBadge: document.getElementById('lobby-custom-badge'),
      historyInfo: document.getElementById('lobby-history-info'),
      btnClearHistory: document.getElementById('btn-clear-history'),
      customGuestInfo: document.getElementById('lobby-custom-guest-info'),
      // Modal Deck & IA
      modalDeck: document.getElementById('modal-deck'),
      modalDeckModeLabel: document.getElementById('modal-deck-mode-label'),
      btnCloseDeck: document.getElementById('btn-close-deck-modal'),
      tabCustom: document.getElementById('tab-custom-deck'),
      tabAI: document.getElementById('tab-ai-deck'),
      viewCustom: document.getElementById('view-custom-deck'),
      viewAI: document.getElementById('view-ai-deck'),
      customFields: document.getElementById('custom-form-fields'),
      btnSaveCustom: document.getElementById('btn-save-custom-card'),
      aiStatusBanner: document.getElementById('ai-status-banner'),
      inputAIPin: document.getElementById('input-ai-pin'),
      chkRememberPin: document.getElementById('chk-remember-pin'),
      inputAITopic: document.getElementById('input-ai-topic'),
      btnGenerateAI: document.getElementById('btn-generate-ai'),
      customQueueTitle: document.getElementById('custom-queue-title'),
      btnClearCustomMode: document.getElementById('btn-clear-custom-mode'),
      customQueueList: document.getElementById('custom-queue-list'),
      btnResetScores: document.getElementById('btn-reset-scores'),
      playersList: document.getElementById('lobby-players-list'),
      btnStart: document.getElementById('btn-start-game'),
      btnStartLabel: document.getElementById('btn-start-label'),
      waitMsg: document.getElementById('lobby-wait-msg'),
      btnLeaveLobby: document.getElementById('btn-leave-lobby'),
      // Game
      roundBadge: document.getElementById('game-round-badge'),
      modeBadge: document.getElementById('game-mode-badge'),
      sourceBadge: document.getElementById('game-source-badge'),
      timerBox: document.getElementById('debate-timer-box'),
      timerDisplay: document.getElementById('debate-timer-display'),
      btnTimerToggle: document.getElementById('btn-timer-toggle'),
      speakingOrderList: document.getElementById('speaking-order-list'),
      spectatorBanner: document.getElementById('spectator-banner'),
      gameCard: document.getElementById('game-card'),
      cardHidden: document.getElementById('card-hidden-state'),
      cardRevealed: document.getElementById('card-revealed-state'),
      roleBadge: document.getElementById('game-role-badge'),
      extraTag: document.getElementById('game-extra-tag'),
      wordLabel: document.getElementById('game-word-label'),
      secretWord: document.getElementById('game-secret-word'),
      clueText: document.getElementById('game-clue-text'),
      // Pergunta Secreta
      panelSecretAnswer: document.getElementById('panel-secret-answer'),
      answerProgress: document.getElementById('answer-progress-badge'),
      answerInputArea: document.getElementById('answer-input-area'),
      inputAnswer: document.getElementById('input-secret-answer'),
      btnSubmitAnswer: document.getElementById('btn-submit-answer'),
      answerSentMsg: document.getElementById('answer-sent-msg'),
      answerChips: document.getElementById('answer-status-chips'),
      btnForceRevealAnswers: document.getElementById('btn-force-reveal-answers'),
      panelRevealedAnswers: document.getElementById('panel-revealed-answers'),
      revealedMainQ: document.getElementById('revealed-main-question'),
      secretImpostorBanner: document.getElementById('secret-impostor-reveal-banner'),
      secretImpostorQuestion: document.getElementById('secret-impostor-question-text'),
      revealedGrid: document.getElementById('revealed-answers-grid'),
      panelLocationList: document.getElementById('panel-location-list'),
      locationGrid: document.getElementById('location-candidates-grid'),
      // Palavra Secreta (3 giros)
      panelSW: document.getElementById('panel-secret-word'),
      swRoundBadge: document.getElementById('sw-round-badge'),
      swTurnLabel: document.getElementById('sw-turn-label'),
      swInputRow: document.getElementById('sw-input-row'),
      inputSWClue: document.getElementById('input-sw-clue'),
      btnSWSend: document.getElementById('btn-sw-send'),
      swCluesList: document.getElementById('sw-clues-list'),
      btnSWToVote: document.getElementById('btn-sw-to-vote'),
      // Palavra + Pergunta (3 rodadas)
      panelPP: document.getElementById('panel-word-question'),
      ppRoundBadge: document.getElementById('pp-round-badge'),
      ppQuestionText: document.getElementById('pp-question-text'),
      ppInputArea: document.getElementById('pp-input-area'),
      inputPPAnswer: document.getElementById('input-pp-answer'),
      btnPPSend: document.getElementById('btn-pp-send'),
      ppSentMsg: document.getElementById('pp-sent-msg'),
      ppStatusChips: document.getElementById('pp-status-chips'),
      btnPPReveal: document.getElementById('btn-pp-reveal'),
      ppHistoryArea: document.getElementById('pp-history-area'),
      ppHostNextBar: document.getElementById('pp-host-next-bar'),
      btnPPNext: document.getElementById('btn-pp-next'),
      btnPPToVote: document.getElementById('btn-pp-to-vote'),
      // Desenho
      panelDrawing: document.getElementById('panel-drawing'),
      drawTurnLabel: document.getElementById('draw-turn-label'),
      drawCounter: document.getElementById('draw-counter-badge'),
      canvas: document.getElementById('drawing-canvas'),
      drawConfirmBar: document.getElementById('draw-confirm-bar'),
      btnDrawConfirm: document.getElementById('btn-draw-confirm'),
      btnDrawUndo: document.getElementById('btn-draw-undo'),
      btnDrawSkip: document.getElementById('btn-draw-skip'),
      btnDrawClear: document.getElementById('btn-draw-clear'),
      btnDrawToVote: document.getElementById('btn-draw-to-vote'),
      // Palavra Proibida
      panelForbidden: document.getElementById('panel-forbidden'),
      forbCategory: document.getElementById('forb-category'),
      forbCorrectText: document.getElementById('forb-correct-text'),
      forbForbiddenText: document.getElementById('forb-forbidden-text'),
      forbTurnLabel: document.getElementById('forb-turn-label'),
      forbInputRow: document.getElementById('forb-input-row'),
      inputForbWord: document.getElementById('input-forb-word'),
      btnForbSend: document.getElementById('btn-forb-send'),
      btnForbSkip: document.getElementById('btn-forb-skip'),
      btnForbEnd: document.getElementById('btn-forb-end'),
      forbSpokenList: document.getElementById('forb-spoken-list'),
      forbPendingBox: document.getElementById('forb-pending-box'),
      forbPendingPlayer: document.getElementById('forb-pending-player'),
      forbPendingWord: document.getElementById('forb-pending-word'),
      forbPendingStatus: document.getElementById('forb-pending-status'),
      forbPendingBtns: document.getElementById('forb-pending-btns'),
      btnForbApprove: document.getElementById('btn-forb-approve'),
      btnForbReject: document.getElementById('btn-forb-reject'),
      forbPendingHostBtns: document.getElementById('forb-pending-host-btns'),
      btnForbForceYes: document.getElementById('btn-forb-force-yes'),
      btnForbForceNo: document.getElementById('btn-forb-force-no'),
      // Melhor por Letra
      panelLetter: document.getElementById('panel-letter'),
      letterBig: document.getElementById('letter-big'),
      letterPrompt: document.getElementById('letter-prompt'),
      letterInputArea: document.getElementById('letter-input-area'),
      inputLetterWord: document.getElementById('input-letter-word'),
      btnLetterSend: document.getElementById('btn-letter-send'),
      letterSentMsg: document.getElementById('letter-sent-msg'),
      letterEntriesList: document.getElementById('letter-entries-list'),
      btnLetterToVote: document.getElementById('btn-letter-to-vote'),
      // Ache Sua Dupla
      panelDupla: document.getElementById('panel-dupla'),
      duplaUniverse: document.getElementById('dupla-universe'),
      duplaCounts: document.getElementById('dupla-counts'),
      duplaTipRow: document.getElementById('dupla-tip-row'),
      inputDuplaTip: document.getElementById('input-dupla-tip'),
      btnDuplaTip: document.getElementById('btn-dupla-tip'),
      duplaTipsList: document.getElementById('dupla-tips-list'),
      duplaChosenCount: document.getElementById('dupla-chosen-count'),
      duplaHandshakeList: document.getElementById('dupla-handshake-list'),
      btnDuplaReveal: document.getElementById('btn-dupla-reveal'),
      // Leilão de Time
      panelAuction: document.getElementById('panel-auction'),
      auctionLotBadge: document.getElementById('auction-lot-badge'),
      auctionMyBudget: document.getElementById('auction-my-budget'),
      auctionItemSlot: document.getElementById('auction-item-slot'),
      auctionItemName: document.getElementById('auction-item-name'),
      auctionItemTag: document.getElementById('auction-item-tag'),
      auctionCurrentBid: document.getElementById('auction-current-bid'),
      auctionHighestBidder: document.getElementById('auction-highest-bidder'),
      auctionPlacementBox: document.getElementById('auction-placement-box'),
      auctionPlacementText: document.getElementById('auction-placement-text'),
      auctionPlacementBtns: document.getElementById('auction-placement-btns'),
      auctionControls: document.getElementById('auction-controls'),
      btnAuctionPass: document.getElementById('btn-auction-pass'),
      auctionMaxHint: document.getElementById('auction-max-hint'),
      auctionHostBar: document.getElementById('auction-host-bar'),
      btnAuctionHammer: document.getElementById('btn-auction-hammer'),
      btnAuctionVote: document.getElementById('btn-auction-vote'),
      auctionLog: document.getElementById('auction-log'),
      auctionTeamsList: document.getElementById('auction-teams-list'),
      // Jogo da Maleta
      panelMaleta: document.getElementById('panel-maleta'),
      maletaRoundLabel: document.getElementById('maleta-round-label'),
      maletaSlotTitle: document.getElementById('maleta-slot-title'),
      maletaTurnBanner: document.getElementById('maleta-turn-banner'),
      maletaDecisionBox: document.getElementById('maleta-decision-box'),
      maletaPendingName: document.getElementById('maleta-pending-name'),
      maletaPendingTag: document.getElementById('maleta-pending-tag'),
      btnMaletaKeep: document.getElementById('btn-maleta-keep'),
      maletaCasesGrid: document.getElementById('maleta-cases-grid'),
      btnMaletaNext: document.getElementById('btn-maleta-next'),
      maletaTeamsList: document.getElementById('maleta-teams-list'),
      // Troque pelo Timer
      panelTimerDraft: document.getElementById('panel-timer-draft'),
      tdRoundLabel: document.getElementById('td-round-label'),
      tdSlotTitle: document.getElementById('td-slot-title'),
      tdTargetLabel: document.getElementById('td-target-label'),
      tdShownName: document.getElementById('td-shown-name'),
      tdShownTag: document.getElementById('td-shown-tag'),
      tdMysteryName: document.getElementById('td-mystery-name'),
      tdMysteryTag: document.getElementById('td-mystery-tag'),
      tdChronoBox: document.getElementById('td-chrono-box'),
      tdClockDisplay: document.getElementById('td-clock-display'),
      btnTdChrono: document.getElementById('btn-td-chrono'),
      tdChronoStatus: document.getElementById('td-chrono-status'),
      btnTdForceClose: document.getElementById('btn-td-force-close'),
      tdChoiceBox: document.getElementById('td-choice-box'),
      tdWinnerTitle: document.getElementById('td-winner-title'),
      tdChoiceBtns: document.getElementById('td-choice-btns'),
      btnTdPickShown: document.getElementById('btn-td-pick-shown'),
      btnTdPickMystery: document.getElementById('btn-td-pick-mystery'),
      tdAttemptsList: document.getElementById('td-attempts-list'),
      btnTdNext: document.getElementById('btn-td-next'),
      tdTeamsList: document.getElementById('td-teams-list'),
      // Votação
      votingPanel: document.getElementById('game-voting-panel'),
      votingTitle: document.getElementById('voting-title'),
      votingStatus: document.getElementById('voting-status-badge'),
      votingHint: document.getElementById('voting-hint-text'),
      votingList: document.getElementById('game-voting-list'),
      btnRevealVoting: document.getElementById('btn-reveal-voting'),
      // Speaking order bar
      speakingOrderBar: document.getElementById('speaking-order-bar'),
      // Resultado
      resultCard: document.getElementById('game-result-card'),
      resultIcon: document.getElementById('result-icon'),
      resultTitle: document.getElementById('result-title'),
      resultDesc: document.getElementById('result-desc'),
      resultChampionBanner: document.getElementById('result-champion-banner'),
      resultWordsGrid: document.getElementById('result-words-grid'),
      resultCivilLabel: document.getElementById('result-civil-label'),
      resultImpostorLabel: document.getElementById('result-impostor-label'),
      resultCivilWord: document.getElementById('result-civil-word'),
      resultImpostorWord: document.getElementById('result-impostor-word'),
      resultScoreboard: document.getElementById('result-scoreboard'),
      btnRestart: document.getElementById('btn-restart-game'),
      btnLeaveGame: document.getElementById('btn-leave-game')
    };

    // ==================== ESTADO LOCAL ====================
    let currentRoom = null;
    let localPlayer = { name: '', isHost: false, role: null, word: null, clue: null, extraTag: null };
    let cardIsRevealed = false;
    let myAnswerSent = false;
    let voteState = { secretVoting: true, votingRevealed: false, votedPlayers: [], votes: {} };
    let timerInterval = null;
    let countdownInterval = null;
    let selectedColor = '#f8fafc';
    let isDrawing = false;
    let currentStrokePoints = [];
    let pendingStroke = null;
    let committedStrokes = [];
    let hasDrawnOnce = false;
    let crossedLocations = new Set();
    let hostCustomDecks = {};
    let selectedAICount = 3;

    const HISTORY_KEY = 'resenha_history_v1';
    const CUSTOM_DECKS_KEY = 'resenha_custom_decks_v1';
    const AI_PIN_KEY = 'resenha_ai_pin_v1';
    const SESSION_KEY = 'resenha_active_session_v1';

    function saveActiveSession(roomCode, sessionId, playerName) {
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomCode, sessionId, playerName }));
      } catch (_) {}
    }
    function loadActiveSession() {
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }
    function clearActiveSession() {
      try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
    }
    function amISpectator() {
      return Boolean(localPlayer.role === 'Espectador');
    }

    function loadJSON(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    }
    function saveJSON(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (_) {}
    }
    hostCustomDecks = loadJSON(CUSTOM_DECKS_KEY, {});

    const ctx = el.canvas.getContext('2d');

    // Recupera apelido e código da URL (?sala=ABCD)
    if (localStorage.getItem('undercover_nickname')) {
      el.nickname.value = localStorage.getItem('undercover_nickname');
    }
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('sala')) {
      el.roomCode.value = urlParams.get('sala').toUpperCase().slice(0, 4);
    }

    function updateSoundIcon() {
      el.btnSound.innerHTML = soundEnabled
        ? '<i data-lucide="volume-2" class="w-4 h-4"></i>'
        : '<i data-lucide="volume-x" class="w-4 h-4 text-slate-500"></i>';
      lucide.createIcons();
    }
    updateSoundIcon();

    el.btnOpenHelp.addEventListener('click', () => {
      el.modalHelp.classList.remove('hidden');
      lucide.createIcons();
    });
    el.btnCloseHelp.addEventListener('click', () => el.modalHelp.classList.add('hidden'));

    el.btnSound.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      localStorage.setItem('resenha_sound', soundEnabled ? 'on' : 'off');
      updateSoundIcon();
    });

    function showToast(message, type = 'info') {
      el.toastMsg.textContent = message;
      const borderClass = type === 'error'
        ? 'border-rose-500'
        : type === 'success'
          ? 'border-emerald-500'
          : 'border-amber-400';
      el.toast.className = `glass-panel text-sm py-3 px-4 rounded-xl flex items-center gap-3 shadow-2xl border-l-4 ${borderClass}`;
      el.toastContainer.classList.remove('opacity-0', '-translate-y-10');
      el.toastContainer.classList.add('opacity-100', 'translate-y-0');
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => {
        el.toastContainer.classList.remove('opacity-100', 'translate-y-0');
        el.toastContainer.classList.add('opacity-0', '-translate-y-10');
      }, 3400);
    }

    function switchScreen(name) {
      Object.entries(screens).forEach(([k, sec]) => {
        sec.classList.toggle('hidden', k !== name);
      });
      if (typeof window.syncWakeLockForScreen === 'function') {
        window.syncWakeLockForScreen(name);
      }
      lucide.createIcons();
    }

    function getAvatarColor(name) {
      const colors = [
        'bg-violet-500/20 text-violet-300 border-violet-500/30',
        'bg-amber-500/20 text-amber-300 border-amber-500/30',
        'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        'bg-sky-500/20 text-sky-300 border-sky-500/30',
        'bg-rose-500/20 text-rose-300 border-rose-500/30',
        'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
        'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
        'bg-teal-500/20 text-teal-300 border-teal-500/30'
      ];
      let hash = 0;
      for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
      return colors[Math.abs(hash) % colors.length];
    }

    function formatMMSS(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

