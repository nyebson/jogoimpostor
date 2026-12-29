    // ==================== BARALHO DA GALERA, IA & HISTÓRICO ====================
    const CUSTOM_FORM_SPECS = {
      pergunta_secreta: [
        { id: 'topic', label: 'Tema curto', placeholder: 'Ex: Amigos, Futebol, Churrasco' },
        { id: 'civil', label: 'Pergunta dos Inocentes', placeholder: 'Ex: Quem do grupo joga melhor bola?' },
        { id: 'impostor', label: 'Pergunta do Impostor (diferente ou oposta)', placeholder: 'Ex: Quem do grupo é o maior perna de pau?' }
      ],
      impostor_desenho: [
        { id: 'word', label: 'Palavra para Desenhar', placeholder: 'Ex: CAVADINHA' },
        { id: 'hint', label: 'Dica pro Impostor (sem entregar)', placeholder: 'Ex: Toque sutil por cima' }
      ],
      palavra_secreta: [
        { id: 'civil', label: 'Palavra dos Civis', placeholder: 'Ex: Romário' },
        { id: 'impostor', label: 'Palavra Parecida (Impostor)', placeholder: 'Ex: Bebeto' }
      ],
      palavra_pergunta: [
        { id: 'civil', label: 'Palavra dos Civis', placeholder: 'Ex: Messi' },
        { id: 'impostor', label: 'Palavra Parecida (Impostor)', placeholder: 'Ex: Cristiano Ronaldo' },
        { id: 'questions', label: '3 Perguntas (separadas por ; )', placeholder: 'País?; Número?; Estilo?' }
      ],
      locais_funcoes: [
        { id: 'location', label: 'Nome do Local', placeholder: 'Ex: Pelada da Rua' },
        { id: 'roles', label: 'Funções (separadas por vírgula, mín. 3)', placeholder: 'Dono da bola, Goleiro, Juiz, Gandula' }
      ],
      categoria_item: [
        { id: 'category', label: 'Categoria (Dica do Impostor)', placeholder: 'Ex: Clubes Brasileiros' },
        { id: 'item', label: 'Item Secreto (Civis)', placeholder: 'Ex: Fortaleza' }
      ],
      filmes_series: [
        { id: 'title', label: 'Título do Filme / Série', placeholder: 'Ex: Tropa de Elite' },
        { id: 'genre', label: 'Gênero (Dica)', placeholder: 'Ex: Ação / Drama' },
        { id: 'year', label: 'Ano (Dica)', placeholder: 'Ex: 2007' }
      ],
      palavra_proibida: [
        { id: 'category', label: 'Categoria', placeholder: 'Ex: Jogadores da Seleção' },
        { id: 'correctDisplay', label: '✅ Palavra Correta (Vitória)', placeholder: 'Ex: Vinícius Jr' },
        { id: 'forbiddenDisplay', label: '💣 Palavra Proibida (Elimina)', placeholder: 'Ex: Neymar' }
      ],
      melhor_letra: [
        { id: 'prompt', label: 'Critério Divertido', placeholder: 'Ex: Maior bagre que já vestiu a camisa 10' }
      ],
      ache_dupla: [
        { id: 'universe', label: 'Universo / Nicho (Dica do Impostor)', placeholder: 'Ex: Cantoras Pop Brasileiras' },
        { id: 'cards', label: '4 Cartas do Universo (separadas por vírgula)', placeholder: 'Anitta, Ludmilla, Ivete Sangalo, Luísa Sonza' }
      ]
    };

    function formatCustomCardPreview(mode, c) {
      if (!c) return '---';
      switch (mode) {
        case 'pergunta_secreta': return `${c.civil} / Imp: ${c.impostor}`;
        case 'impostor_desenho': return `${c.word} (Dica: ${c.hint})`;
        case 'palavra_secreta': return `${c.civil} ↔ ${c.impostor}`;
        case 'palavra_pergunta': return `${c.civil} ↔ ${c.impostor} (${(c.questions || []).length} perg.)`;
        case 'locais_funcoes': return `${c.location} (${(c.roles || []).length} funções)`;
        case 'categoria_item': return `${c.category}: ${c.item}`;
        case 'filmes_series': return `${c.title} (${c.genre}, ${c.year})`;
        case 'palavra_proibida': return `${c.category} [✅ ${c.correctDisplay} | 💣 ${c.forbiddenDisplay}]`;
        case 'melhor_letra': return c.prompt;
        case 'ache_dupla': return `${c.universe}: ${(c.cards || []).join(', ')}`;
        default: return 'Carta personalizada';
      }
    }

    function setDeckTab(tab) {
      const isAI = tab === 'ai';
      el.viewCustom.classList.toggle('hidden', isAI);
      el.viewAI.classList.toggle('hidden', !isAI);
      el.tabCustom.classList.toggle('theme-pill-active', !isAI);
      el.tabAI.classList.toggle('theme-pill-active', isAI);
    }

    function renderDeckModal() {
      if (!currentRoom) return;
      const mode = currentRoom.mode;
      const mInfo = MODE_INFO[mode] || {};
      el.modalDeckModeLabel.textContent = mInfo.label || mode;

      // Renderiza campos do formulário para o modo atual
      const specs = CUSTOM_FORM_SPECS[mode] || [];
      el.customFields.innerHTML = specs.map(f => `
        <div class="space-y-1">
          <label class="block text-[10px] font-black uppercase tracking-wider text-slate-400">${escapeHtml(f.label)}</label>
          <input type="text" data-custom-field="${escapeHtml(f.id)}" placeholder="${escapeHtml(f.placeholder)}"
            class="custom-field-input w-full bg-slate-950 border border-slate-800 focus:border-amber-400 rounded-xl py-2.5 px-3 text-xs text-white placeholder-slate-500 focus:outline-none font-semibold">
        </div>
      `).join('');

      // Status da IA + PIN
      const savedPin = localStorage.getItem(AI_PIN_KEY) || '';
      if (savedPin && !el.inputAIPin.value) {
        el.inputAIPin.value = savedPin;
        el.chkRememberPin.checked = true;
      }
      if (currentRoom.aiEnabled && currentRoom.aiPinConfigured) {
        el.aiStatusBanner.className = 'rounded-xl p-2.5 text-[11px] leading-snug border bg-emerald-500/10 border-emerald-500/35 text-emerald-200';
        el.aiStatusBanner.innerHTML = '🔒 <strong>IA conectada e protegida por PIN!</strong> Só quem tem o PIN secreto consegue gerar cartas.';
      } else if (currentRoom.aiEnabled && !currentRoom.aiPinConfigured) {
        el.aiStatusBanner.className = 'rounded-xl p-2.5 text-[11px] leading-snug border bg-rose-500/10 border-rose-500/35 text-rose-200';
        el.aiStatusBanner.innerHTML = '🛡️ <strong>Chave travada por segurança:</strong> adicione também <code>AI_PIN</code> no <strong>Render → Environment</strong> para liberar apenas para você.';
      } else {
        el.aiStatusBanner.className = 'rounded-xl p-2.5 text-[11px] leading-snug border bg-amber-400/10 border-amber-400/35 text-amber-200';
        el.aiStatusBanner.innerHTML = '🔑 <strong>Ative no Render → Environment:</strong> adicione <code>GEMINI_API_KEY</code> (chave grátis do Google AI Studio) e <code>AI_PIN</code> (sua senha secreta).';
      }

      // Fila atual do modo
      const queue = (hostCustomDecks && hostCustomDecks[mode]) || [];
      el.customQueueTitle.textContent = `Na fila deste modo (${queue.length})`;
      el.customQueueList.innerHTML = queue.length === 0
        ? '<p class="text-[11px] text-slate-500 italic">Nenhuma carta na fila — vai usar o banco padrão (545+ cartas).</p>'
        : queue.map((card, idx) => `
            <div class="flex items-center justify-between gap-2 bg-slate-950/90 border border-slate-800 rounded-xl px-2.5 py-2 text-[11px]">
              <div class="min-w-0 text-slate-200 font-semibold leading-snug">
                <span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded mr-1 ${card.ai ? 'bg-fuchsia-500/20 text-fuchsia-300' : 'bg-amber-400/20 text-amber-300'}">${card.ai ? '✨ IA' : '🃏 Galera'}</span>
                ${escapeHtml(formatCustomCardPreview(mode, card))}
              </div>
              <button type="button" data-remove-idx="${idx}" class="remove-custom-btn shrink-0 text-rose-400 hover:text-rose-300 font-black px-1.5 py-0.5">✕</button>
            </div>
          `).join('');

      el.customQueueList.querySelectorAll('.remove-custom-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const index = Number(btn.dataset.removeIdx);
          socket.emit('remover_carta_custom', { mode, index }, (res) => {
            if (res && res.success) {
              hostCustomDecks = res.customDecks || hostCustomDecks;
              saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
              renderDeckModal();
            }
          });
        });
      });

      lucide.createIcons();
    }

    el.btnOpenCustom.addEventListener('click', () => {
      setDeckTab('custom');
      renderDeckModal();
      el.modalDeck.classList.remove('hidden');
    });
    el.btnOpenAI.addEventListener('click', () => {
      setDeckTab('ai');
      renderDeckModal();
      el.modalDeck.classList.remove('hidden');
    });
    el.btnCloseDeck.addEventListener('click', () => el.modalDeck.classList.add('hidden'));
    el.tabCustom.addEventListener('click', () => setDeckTab('custom'));
    el.tabAI.addEventListener('click', () => setDeckTab('ai'));

    document.querySelectorAll('.ai-count-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedAICount = Number(btn.dataset.aicount) || 3;
        document.querySelectorAll('.ai-count-btn').forEach(b => {
          b.classList.toggle('theme-pill-active', b === btn);
        });
      });
    });

    el.btnSaveCustom.addEventListener('click', () => {
      if (!currentRoom || !localPlayer.isHost) return;
      const mode = currentRoom.mode;
      const card = {};
      el.customFields.querySelectorAll('.custom-field-input').forEach(inp => {
        const key = inp.dataset.customField;
        const val = inp.value.trim();
        if (key === 'roles') {
          card.roles = val.split(',').map(x => x.trim()).filter(Boolean);
        } else if (key === 'cards') {
          card.cards = val.split(',').map(x => x.trim()).filter(Boolean);
        } else if (key === 'questions') {
          card.questions = val.split(';').map(x => x.trim()).filter(Boolean);
        } else {
          card[key] = val;
        }
      });

      socket.emit('adicionar_carta_custom', { mode, card }, (res) => {
        if (res.success) {
          hostCustomDecks = res.customDecks || hostCustomDecks;
          saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
          renderDeckModal();
          showToast('Carta adicionada na fila do Baralho da Galera!', 'success');
        } else {
          showToast(res.error, 'error');
        }
      });
    });

    el.btnClearCustomMode.addEventListener('click', () => {
      if (!currentRoom || !localPlayer.isHost) return;
      socket.emit('limpar_custom', { mode: currentRoom.mode }, (res) => {
        if (res && res.success) {
          hostCustomDecks = res.customDecks || hostCustomDecks;
          saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
          renderDeckModal();
          showToast('Fila limpa!', 'info');
        }
      });
    });

    el.btnGenerateAI.addEventListener('click', () => {
      if (!currentRoom || !localPlayer.isHost) return;
      const pin = el.inputAIPin.value.trim();
      if (!pin) {
        showToast('Digite seu PIN secreto primeiro!', 'error');
        el.inputAIPin.focus();
        return;
      }
      if (el.chkRememberPin.checked) {
        localStorage.setItem(AI_PIN_KEY, pin);
      } else {
        localStorage.removeItem(AI_PIN_KEY);
      }
      const topic = el.inputAITopic.value.trim() || 'Futebol Brasileiro e Mundial';
      el.btnGenerateAI.setAttribute('disabled', 'true');
      el.btnGenerateAI.innerHTML = '<span>⏳ Gerando com IA...</span>';

      socket.emit('gerar_carta_ia', { mode: currentRoom.mode, topic, count: selectedAICount, pin }, (res) => {
        el.btnGenerateAI.removeAttribute('disabled');
        el.btnGenerateAI.innerHTML = '<span>✨ Gerar Rodadas Inéditas</span>';
        if (res.success) {
          hostCustomDecks = res.customDecks || hostCustomDecks;
          saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
          renderDeckModal();
          showToast(`✨ ${res.added} rodada(s) inédita(s) criada(s) na fila!`, 'success');
        } else {
          if (res.invalidPin) localStorage.removeItem(AI_PIN_KEY);
          showToast(res.error, 'error');
        }
      });
    });

    el.btnClearHistory.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      saveJSON(HISTORY_KEY, {});
      socket.emit('limpar_historico', (res) => {
        if (res && res.success) showToast('Histórico anti-repetição resetado!', 'success');
      });
    });

    el.btnStart.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      socket.emit('iniciar_jogo', (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });

    el.btnRestart.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      socket.emit('voltar_ao_lobby', (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });

