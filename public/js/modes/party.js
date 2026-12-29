// ==================== MODOS DE RESENHA (PALAVRA PROIBIDA, MELHOR POR LETRA, ACHE SUA DUPLA) ====================

    function sendForbWord() {
      const word = el.inputForbWord.value.trim();
      if (!word) return showToast('Digite uma palavra!', 'error');
      socket.emit('proibida_falar', { word }, (res) => {
        if (res.success) {
          el.inputForbWord.value = '';
          if (res.status === 'segura') playTone(560, 0.08, 'sine', 0.05);
        } else {
          showToast(res.error, 'error');
        }
      });
    }
    el.btnForbSend.addEventListener('click', sendForbWord);
    el.inputForbWord.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendForbWord(); });
    el.btnForbSkip.addEventListener('click', () => socket.emit('proibida_pular'));
    el.btnForbEnd.addEventListener('click', () => socket.emit('proibida_encerrar'));
    el.btnForbApprove.addEventListener('click', () => {
      socket.emit('proibida_avaliar', { approve: true }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });
    el.btnForbReject.addEventListener('click', () => {
      socket.emit('proibida_avaliar', { approve: false }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });
    el.btnForbForceYes.addEventListener('click', () => socket.emit('proibida_forcar_decisao', { approve: true }));
    el.btnForbForceNo.addEventListener('click', () => socket.emit('proibida_forcar_decisao', { approve: false }));

    // Controles Melhor por Letra
    function sendLetterWord() {
      const word = el.inputLetterWord.value.trim();
      if (!word) return showToast('Digite sua resposta!', 'error');
      socket.emit('letra_enviar', { word }, (res) => {
        if (res.success) {
          el.inputLetterWord.value = '';
          playTone(680, 0.1, 'triangle', 0.07);
        } else {
          showToast(res.error, 'error');
        }
      });
    }
    el.btnLetterSend.addEventListener('click', sendLetterWord);
    el.inputLetterWord.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendLetterWord(); });
    el.btnLetterToVote.addEventListener('click', () => socket.emit('letra_ir_votacao'));

    // ==================== CONTROLES DOS 4 NOVOS MODOS ====================
    // 1. Ache Sua Dupla
    function sendDuplaTip() {
      const text = el.inputDuplaTip.value.trim();
      if (!text) return showToast('Digite uma palavra-dica!', 'error');
      socket.emit('dupla_dica', { text }, (res) => {
        if (res.success) {
          el.inputDuplaTip.value = '';
          playTone(580, 0.08, 'sine', 0.05);
        } else showToast(res.error, 'error');
      });
    }
    el.btnDuplaTip.addEventListener('click', sendDuplaTip);
    el.inputDuplaTip.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendDuplaTip(); });
    el.btnDuplaReveal.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      socket.emit('revelar_votacao', (res) => { if (!res.success) showToast(res.error, 'error'); });
    });

    // 2. Leilão de Time
    document.querySelectorAll('.bid-inc-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!currentRoom || !currentRoom.auction) return;
        const inc = Number(btn.dataset.bidInc) || 1;
        const nextBid = (currentRoom.auction.currentBid || 0) + inc;
        socket.emit('leilao_lance', { amount: nextBid }, (res) => {
          if (res.success) playTone(640, 0.07, 'triangle', 0.06);
          else showToast(res.error, 'error');
        });
      });
    });
    el.btnAuctionPass.addEventListener('click', () => {
      socket.emit('leilao_passar', (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });
    el.btnAuctionHammer.addEventListener('click', () => socket.emit('leilao_martelo'));
    el.btnAuctionVote.addEventListener('click', () => socket.emit('leilao_ir_votacao'));

    // 3. Jogo da Maleta
    el.btnMaletaKeep.addEventListener('click', () => {
      socket.emit('maleta_decidir', { action: 'ficar' }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });
    el.btnMaletaNext.addEventListener('click', () => socket.emit('maleta_proxima'));

    // Palavra Secreta (3 giros escritos)

    function updateForbiddenUI() {
      if (!currentRoom || currentRoom.mode !== 'palavra_proibida' || !currentRoom.forbidden) {
        el.panelForbidden.classList.add('hidden');
        return;
      }
      const f = currentRoom.forbidden;
      el.panelForbidden.classList.remove('hidden');
      el.forbCategory.textContent = f.category;
      el.forbCorrectText.textContent = f.finished ? (f.correctDisplay || '---') : '?';
      el.forbForbiddenText.textContent = f.finished ? (f.forbiddenDisplay || '---') : '?';

      const pending = f.pending || null;
      const isMyTurn = !f.finished && !pending && f.currentPlayer === localPlayer.name;
      if (f.finished) {
        el.forbTurnLabel.textContent = f.outcome === 'vitoria'
          ? `🏆 ${f.winnerName} acertou a palavra CORRETA!`
          : f.outcome === 'proibida'
            ? `💣 ${f.loserName} pisou na PROIBIDA!`
            : 'Rodada encerrada pelo Host.';
        el.forbTurnLabel.className = 'text-center text-xs font-black text-white py-2 px-3 rounded-xl bg-slate-900 border border-slate-700';
      } else if (pending) {
        el.forbTurnLabel.textContent = `📺 VAR analisando a resposta de ${pending.player}...`;
        el.forbTurnLabel.className = 'text-center text-xs font-black text-amber-300 py-2 px-3 rounded-xl bg-amber-400/10 border border-amber-400/40 animate-pulse';
      } else if (isMyTurn) {
        el.forbTurnLabel.textContent = '🔥 SUA VEZ! Fale uma palavra da categoria!';
        el.forbTurnLabel.className = 'text-center text-xs font-black text-emerald-300 py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 animate-pulse';
      } else {
        el.forbTurnLabel.textContent = `Aguardando a vez de ${f.currentPlayer || '...'}`;
        el.forbTurnLabel.className = 'text-center text-xs font-bold text-amber-300 py-2 px-3 rounded-xl bg-slate-950/80 border border-slate-800';
      }

      if (pending && !f.finished) {
        el.forbPendingBox.classList.remove('hidden');
        el.forbPendingPlayer.textContent = pending.player;
        el.forbPendingWord.textContent = `“${pending.word}”`;
        const isSpeaker = pending.player === localPlayer.name;
        const myEval = pending.votes ? pending.votes[localPlayer.name] : undefined;
        const yesCount = Object.values(pending.votes || {}).filter(Boolean).length;
        const noCount = Object.values(pending.votes || {}).filter(v => !v).length;

        el.forbPendingBtns.classList.toggle('hidden', isSpeaker || amISpectator());
        el.forbPendingHostBtns.classList.toggle('hidden', !localPlayer.isHost);
        if (isSpeaker) {
          el.forbPendingStatus.textContent = `Aguardando avaliação dos outros (✅ ${yesCount} • ❌ ${noCount} / ${pending.needed} p/ decidir)`;
        } else if (myEval !== undefined) {
          el.forbPendingStatus.textContent = `Você votou: ${myEval ? '✅ Vale' : '❌ Não vale'} (✅ ${yesCount} • ❌ ${noCount} / ${pending.needed})`;
        } else {
          el.forbPendingStatus.textContent = `Vale em "${f.category}"? (precisa de ${pending.needed} voto(s))`;
        }
      } else {
        el.forbPendingBox.classList.add('hidden');
      }

      el.forbInputRow.classList.toggle('hidden', !isMyTurn);
      const isLives = currentRoom.scoringMode === 'vidas';
      el.btnForbSkip.textContent = isLives ? 'Pular (-1 ❤️)' : 'Pular (-1 pt)';
      el.btnForbSkip.classList.toggle('hidden', !(!f.finished && localPlayer.isHost));
      el.btnForbEnd.classList.toggle('hidden', !(!f.finished && localPlayer.isHost));

      el.forbSpokenList.innerHTML = (f.spoken || []).length === 0
        ? '<span class="text-[11px] text-slate-500 italic">Nenhuma palavra ainda...</span>'
        : f.spoken.map(s => {
            const cls = s.status === 'correta'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
              : s.status === 'proibida'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                : 'bg-slate-900 text-slate-200 border-slate-700';
            const icon = s.status === 'correta' ? '✅' : s.status === 'proibida' ? '💣' : '•';
            return `<span class="text-[11px] font-bold px-2.5 py-1 rounded-full border ${cls}">${icon} ${escapeHtml(s.word)} <span class="opacity-60 text-[9px]">(${escapeHtml(s.player)})</span></span>`;
          }).join('');
    }

    function updateLetterUI() {
      if (!currentRoom || currentRoom.mode !== 'melhor_letra' || !currentRoom.letter) {
        el.panelLetter.classList.add('hidden');
        return;
      }
      const l = currentRoom.letter;
      el.panelLetter.classList.remove('hidden');
      el.letterBig.textContent = l.letter;
      el.letterPrompt.textContent = l.prompt;
      el.inputLetterWord.placeholder = `Ex: algo com a letra "${l.letter}"...`;

      const inEntry = currentRoom.phase === 'letra_envio';
      const alreadySent = l.entries.some(e => e.player === localPlayer.name);

      el.letterInputArea.classList.toggle('hidden', !inEntry || alreadySent || amISpectator());
      el.letterSentMsg.classList.toggle('hidden', !(inEntry && alreadySent && !amISpectator()));
      el.btnLetterToVote.classList.toggle('hidden', !(inEntry && localPlayer.isHost));

      el.letterEntriesList.innerHTML = l.entries.length === 0
        ? '<span class="text-[11px] text-slate-500 italic">Ninguém travou ainda — seja o primeiro!</span>'
        : l.entries.map(e => `
            <div class="flex items-center justify-between bg-slate-950/85 border border-slate-800 rounded-xl px-3 py-2">
              <span class="text-xs font-bold text-violet-300">${escapeHtml(e.player)}</span>
              <span class="text-sm font-black text-amber-300">${escapeHtml(e.word)}</span>
            </div>
          `).join('');
    }


    function updateDuplaUI() {
      if (!currentRoom || currentRoom.mode !== 'ache_dupla' || !currentRoom.dupla) {
        el.panelDupla.classList.add('hidden');
        return;
      }
      const d = currentRoom.dupla;
      el.panelDupla.classList.remove('hidden');
      el.duplaUniverse.textContent = d.universe;
      el.duplaCounts.textContent = `${d.pairCount} dupla(s) secreta(s) + ${d.impostorCount} Impostor(es)`;
      el.duplaTipRow.classList.toggle('hidden', d.revealed || amISpectator());

      el.duplaTipsList.innerHTML = (d.tips || []).length === 0
        ? '<span class="text-[11px] text-slate-500 italic">Envie 1 palavra-dica ou fale no áudio...</span>'
        : d.tips.map(t => `<span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-200"><strong class="text-violet-300">${escapeHtml(t.player)}:</strong> ${escapeHtml(t.text)}</span>`).join('');

      const playing = currentRoom.players.filter(p => !p.isSpectator);
      const chosen = d.chosenPlayers || [];
      el.duplaChosenCount.textContent = `${chosen.length}/${playing.length} escolheram`;

      const myPick = window.__myHandshake || null;
      el.duplaHandshakeList.innerHTML = playing.map(p => {
        const isSelf = p.name.toLowerCase() === localPlayer.name.toLowerCase();
        const done = chosen.includes(p.name);
        const picked = myPick === p.name;
        return `
          <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/85 border ${picked && !d.revealed ? 'border-amber-400/70' : 'border-slate-800'}">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-bold text-sm text-slate-100 truncate">${escapeHtml(p.name)}</span>
              ${isSelf ? '<span class="text-[10px] text-amber-300 font-semibold">(Você)</span>' : ''}
              ${done && !d.revealed ? '<span class="text-[10px] text-emerald-400 font-black">✓</span>' : ''}
            </div>
            ${!isSelf && !amISpectator() && !d.revealed && currentRoom.phase !== 'contagem' ? `
              <button type="button" data-dupla-target="${escapeHtml(p.name)}" class="dupla-pick-btn px-3 py-1.5 rounded-lg text-xs font-black active:scale-95 ${
                picked ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }">${picked ? 'Minha Dupla 🤝' : 'Apertar Mão'}</button>
            ` : ''}
          </div>
        `;
      }).join('');

      el.duplaHandshakeList.querySelectorAll('.dupla-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const tgt = btn.getAttribute('data-dupla-target');
          const next = window.__myHandshake === tgt ? null : tgt;
          socket.emit('dupla_escolher', { targetName: next }, (res) => {
            if (res.success) {
              window.__myHandshake = next;
              playTone(next ? 640 : 320, 0.07, 'sine', 0.05);
              updateDuplaUI();
            } else showToast(res.error, 'error');
          });
        });
      });

      el.btnDuplaReveal.classList.toggle('hidden', !(localPlayer.isHost && !d.revealed && currentRoom.phase !== 'contagem'));
    }

