// ==================== MODOS CLÁSSICOS (PERGUNTA, DESENHO, PALAVRA, PALAVRA+PERGUNTA, LOCAIS, CATEGORIA) ====================

    // ==================== TIMER SINCRONIZADO ====================
    function syncTimerUI() {
      clearInterval(timerInterval);
      if (!currentRoom) return;

      const t = currentRoom.timer || { running: false, endsAt: null, duration: currentRoom.debateSeconds || 90 };
      const update = () => {
        if (t.running && t.endsAt) {
          const left = (t.endsAt - Date.now()) / 1000;
          el.timerDisplay.textContent = formatMMSS(left);
          el.timerBox.className = left <= 10
            ? 'bg-rose-500/20 border border-rose-500/50 px-2.5 py-1 rounded-full text-xs font-mono font-black text-rose-300 flex items-center gap-1 animate-pulse'
            : 'bg-amber-400/15 border border-amber-400/40 px-2.5 py-1 rounded-full text-xs font-mono font-black text-amber-300 flex items-center gap-1';
        } else {
          el.timerDisplay.textContent = formatMMSS(t.duration || currentRoom.debateSeconds || 90);
          el.timerBox.className = 'bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-full text-xs font-mono font-black text-slate-200 flex items-center gap-1';
        }
      };
      update();
      if (t.running && t.endsAt) timerInterval = setInterval(update, 250);

      if (localPlayer.isHost && currentRoom.state === 'jogando' && currentRoom.phase !== 'resultado') {
        el.btnTimerToggle.classList.remove('hidden');
        el.btnTimerToggle.textContent = t.running ? 'Parar' : 'Iniciar';
      } else {
        el.btnTimerToggle.classList.add('hidden');
      }
    }

    // ==================== DESENHO (CANVAS 1 TRAÇO POR TURNO COM CONFIRMAÇÃO) ====================
    function clearCanvasLocal() {
      committedStrokes = [];
      pendingStroke = null;
      el.drawConfirmBar.classList.add('hidden');
      ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    }

    function redrawAllStrokes() {
      ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
      committedStrokes.forEach(drawStrokeOnCanvas);
      if (pendingStroke) drawStrokeOnCanvas(pendingStroke);
    }

    function drawStrokeOnCanvas(stroke) {
      if (!stroke || !stroke.points || stroke.points.length === 0) return;
      ctx.save();
      ctx.strokeStyle = stroke.color || '#f8fafc';
      ctx.fillStyle = stroke.color || '#f8fafc';
      ctx.lineWidth = stroke.size || 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const w = el.canvas.width;
      const h = el.canvas.height;
      if (stroke.points.length === 1) {
        ctx.beginPath();
        ctx.arc(stroke.points[0].x * w, stroke.points[0].y * h, (stroke.size || 5) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x * w, stroke.points[0].y * h);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x * w, stroke.points[i].y * h);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    function canIDrawNow() {
      return Boolean(
        !amISpectator() &&
        !pendingStroke &&
        currentRoom &&
        currentRoom.state === 'jogando' &&
        currentRoom.mode === 'impostor_desenho' &&
        currentRoom.phase === 'desenho' &&
        currentRoom.drawing &&
        currentRoom.drawing.currentDrawer === localPlayer.name &&
        !hasDrawnOnce
      );
    }

    function getCanvasPoint(evt) {
      const rect = el.canvas.getBoundingClientRect();
      return {
        x: Math.min(1, Math.max(0, (evt.clientX - rect.left) / rect.width)),
        y: Math.min(1, Math.max(0, (evt.clientY - rect.top) / rect.height))
      };
    }

    const MIN_POINT_DIST_SQ = 0.0022 * 0.0022; // ~1.7px no canvas 800x600 (evita centenas de pontos repetidos)

    el.canvas.addEventListener('pointerdown', (e) => {
      if (!canIDrawNow()) return;
      e.preventDefault();
      el.canvas.setPointerCapture(e.pointerId);
      isDrawing = true;
      currentStrokePoints = [getCanvasPoint(e)];
      ctx.save();
      ctx.strokeStyle = selectedColor;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(currentStrokePoints[0].x * el.canvas.width, currentStrokePoints[0].y * el.canvas.height);
    });

    el.canvas.addEventListener('pointermove', (e) => {
      if (!isDrawing) return;
      e.preventDefault();
      const pt = getCanvasPoint(e);
      const last = currentStrokePoints[currentStrokePoints.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < MIN_POINT_DIST_SQ) return;
      currentStrokePoints.push(pt);
      ctx.lineTo(pt.x * el.canvas.width, pt.y * el.canvas.height);
      ctx.stroke();
    });

    function finishStroke(evt) {
      if (!isDrawing) return;
      isDrawing = false;
      ctx.restore();
      if (evt && typeof evt.clientX === 'number') {
        const endPt = getCanvasPoint(evt);
        const last = currentStrokePoints[currentStrokePoints.length - 1];
        if (!last || endPt.x !== last.x || endPt.y !== last.y) {
          currentStrokePoints.push(endPt);
        }
      }
      if (currentStrokePoints.length > 0) {
        pendingStroke = {
          color: selectedColor,
          size: 6,
          points: currentStrokePoints
        };
        redrawAllStrokes();
        el.drawConfirmBar.classList.remove('hidden');
      }
      currentStrokePoints = [];
    }

    el.btnDrawConfirm.addEventListener('click', () => {
      if (!pendingStroke) return;
      const toSend = pendingStroke;
      pendingStroke = null;
      hasDrawnOnce = true;
      el.drawConfirmBar.classList.add('hidden');
      socket.emit('desenho_traco', toSend);
      playTone(480, 0.08, 'sine', 0.05);
    });

    el.btnDrawUndo.addEventListener('click', () => {
      pendingStroke = null;
      el.drawConfirmBar.classList.add('hidden');
      redrawAllStrokes();
    });

    el.canvas.addEventListener('pointerup', finishStroke);
    el.canvas.addEventListener('pointercancel', finishStroke);

    document.querySelectorAll('.color-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedColor = btn.dataset.color;
        document.querySelectorAll('.color-btn').forEach(b => {
          b.classList.toggle('border-amber-400', b === btn);
          b.classList.toggle('border-transparent', b !== btn);
        });
      });
    });


    function submitSecretAnswer() {
      const answer = el.inputAnswer.value.trim();
      if (!answer) {
        showToast('Escreva uma resposta primeiro!', 'error');
        el.inputAnswer.focus();
        return;
      }
      socket.emit('enviar_resposta', { answer }, (res) => {
        if (res.success) {
          myAnswerSent = true;
          el.answerInputArea.classList.add('hidden');
          el.answerSentMsg.classList.remove('hidden');
          playTone(660, 0.1, 'sine', 0.06);
        } else {
          showToast(res.error, 'error');
        }
      });
    }
    el.btnSubmitAnswer.addEventListener('click', submitSecretAnswer);
    el.inputAnswer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitSecretAnswer();
    });

    el.btnForceRevealAnswers.addEventListener('click', () => {
      socket.emit('revelar_respostas', (res) => {
        if (res && !res.success) showToast(res.error, 'error');
      });
    });

    // Controles do desenho
    el.btnDrawSkip.addEventListener('click', () => socket.emit('desenho_passar_turno'));
    el.btnDrawClear.addEventListener('click', () => socket.emit('desenho_limpar'));
    el.btnDrawToVote.addEventListener('click', () => socket.emit('ir_para_debate'));

    // Controles Palavra Proibida

    function sendSWClue() {
      const text = el.inputSWClue.value.trim();
      if (!text) return showToast('Digite uma palavra!', 'error');
      socket.emit('palavra_dica', { text }, (res) => {
        if (res.success) {
          el.inputSWClue.value = '';
          playTone(580, 0.08, 'sine', 0.05);
        } else showToast(res.error, 'error');
      });
    }
    el.btnSWSend.addEventListener('click', sendSWClue);
    el.inputSWClue.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendSWClue(); });
    el.btnSWToVote.addEventListener('click', () => socket.emit('palavra_ir_votacao'));

    // Palavra + Pergunta (3 rodadas)
    function sendPPAnswer() {
      const answer = el.inputPPAnswer.value.trim();
      if (!answer) return showToast('Digite sua resposta!', 'error');
      socket.emit('pp_responder', { answer }, (res) => {
        if (res.success) {
          el.inputPPAnswer.value = '';
          playTone(660, 0.09, 'sine', 0.06);
        } else showToast(res.error, 'error');
      });
    }
    el.btnPPSend.addEventListener('click', sendPPAnswer);
    el.inputPPAnswer.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendPPAnswer(); });
    el.btnPPReveal.addEventListener('click', () => socket.emit('pp_revelar'));
    el.btnPPNext.addEventListener('click', () => socket.emit('pp_proxima'));
    el.btnPPToVote.addEventListener('click', () => socket.emit('pp_ir_votacao'));

    // 4. Troque pelo Timer (cronômetro com display oculto após 0.85s!)
    let tdRunning = false;
    let tdStartAt = 0;
    let tdRaf = null;
    let tdLastRoundKey = '';


    function updateGameHeaderAndOrder() {
      if (!currentRoom) return;
      el.roundBadge.textContent = `R${currentRoom.roundNumber || 1}`;
      const mInfo = MODE_INFO[currentRoom.mode];
      el.modeBadge.textContent = mInfo ? mInfo.label : currentRoom.mode;
      if (currentRoom.isAiRound) {
        el.sourceBadge.textContent = '✨ IA';
        el.sourceBadge.className = 'text-[10px] font-black uppercase tracking-widest text-fuchsia-200 bg-fuchsia-900/50 border border-fuchsia-400/40 px-2 py-1 rounded-full';
        el.sourceBadge.classList.remove('hidden');
      } else if (currentRoom.isCustomRound) {
        el.sourceBadge.textContent = '🃏 Galera';
        el.sourceBadge.className = 'text-[10px] font-black uppercase tracking-widest text-amber-200 bg-amber-500/20 border border-amber-400/40 px-2 py-1 rounded-full';
        el.sourceBadge.classList.remove('hidden');
      } else {
        el.sourceBadge.classList.add('hidden');
      }

      const isParty = ['palavra_proibida', 'melhor_letra', 'leilao_time', 'jogo_maleta', 'troque_timer'].includes(currentRoom.mode);
      el.spectatorBanner.classList.toggle('hidden', !amISpectator());
      el.gameCard.classList.toggle('hidden', isParty || amISpectator());
      el.speakingOrderBar.classList.toggle('hidden', isParty);

      el.speakingOrderList.innerHTML = (currentRoom.speakingOrder || []).map((name, idx) => `
        <span class="px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${
          idx === 0
            ? 'bg-amber-400 text-slate-950'
            : 'bg-slate-900 text-slate-300 border border-slate-800'
        }">
          ${idx + 1}. ${escapeHtml(name)}
        </span>
      `).join('');

      syncTimerUI();
    }

    function updateLocationListUI() {
      if (!currentRoom || currentRoom.mode !== 'locais_funcoes' || !Array.isArray(currentRoom.candidateLocations)) {
        el.panelLocationList.classList.add('hidden');
        return;
      }
      el.panelLocationList.classList.remove('hidden');
      el.locationGrid.innerHTML = currentRoom.candidateLocations.map(locName => {
        const crossed = crossedLocations.has(locName);
        return `
          <button type="button" data-loc-name="${escapeHtml(locName)}"
            class="loc-chip text-left px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-all leading-tight ${
              crossed
                ? 'bg-slate-950/50 border-slate-800/70 text-slate-600 line-through'
                : 'bg-slate-950/90 border-slate-700/80 text-slate-200 hover:border-amber-400/60'
            }">
            ${escapeHtml(locName)}
          </button>
        `;
      }).join('');
      el.locationGrid.querySelectorAll('.loc-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const n = btn.getAttribute('data-loc-name');
          if (crossedLocations.has(n)) crossedLocations.delete(n);
          else crossedLocations.add(n);
          updateLocationListUI();
        });
      });
    }

    function updateSecretWordUI() {
      if (!currentRoom || currentRoom.mode !== 'palavra_secreta' || !currentRoom.secretWord) {
        el.panelSW.classList.add('hidden');
        return;
      }
      const sw = currentRoom.secretWord;
      el.panelSW.classList.remove('hidden');
      const inClues = currentRoom.phase === 'palavra_dicas';
      el.swRoundBadge.textContent = inClues ? `Giro ${sw.roundNum}/${sw.maxRounds}` : 'Votação!';

      const isMyTurn = inClues && !amISpectator() && sw.currentPlayer === localPlayer.name;
      if (!inClues) {
        el.swTurnLabel.textContent = 'Pistas encerradas! Vote em quem tem a palavra diferente!';
        el.swTurnLabel.className = 'text-center text-xs font-black py-1.5 px-3 rounded-xl bg-violet-900/50 border border-violet-400/40 text-violet-200';
      } else if (isMyTurn) {
        el.swTurnLabel.textContent = `🔥 SUA VEZ! (Giro ${sw.roundNum}/3) Digite 1 palavra!`;
        el.swTurnLabel.className = 'text-center text-xs font-black py-1.5 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 animate-pulse';
      } else {
        el.swTurnLabel.textContent = `Aguardando pista de ${sw.currentPlayer || '...'}`;
        el.swTurnLabel.className = 'text-center text-xs font-bold py-1.5 px-3 rounded-xl bg-slate-950/80 border border-slate-800 text-amber-300';
      }

      el.swInputRow.classList.toggle('hidden', !isMyTurn);
      el.btnSWToVote.classList.toggle('hidden', !(inClues && localPlayer.isHost));

      const grouped = [1, 2, 3].map(r => ({ r, items: (sw.clues || []).filter(c => c.round === r) })).filter(g => g.items.length > 0);
      el.swCluesList.innerHTML = grouped.length === 0
        ? '<span class="text-[11px] text-slate-500 italic block text-center">Nenhuma pista enviada ainda...</span>'
        : grouped.map(g => `
            <div class="bg-slate-950/80 border border-slate-800/80 rounded-xl p-2 space-y-1">
              <span class="text-[9px] font-black uppercase tracking-widest text-slate-500 block">Giro ${g.r}</span>
              <div class="flex flex-wrap gap-1.5">
                ${g.items.map(c => `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-100"><strong class="text-violet-300">${escapeHtml(c.player)}:</strong> ${escapeHtml(c.text)}</span>`).join('')}
              </div>
            </div>
          `).join('');
    }

    function updateWordQuestionUI() {
      if (!currentRoom || currentRoom.mode !== 'palavra_pergunta' || !currentRoom.wordQuestion) {
        el.panelPP.classList.add('hidden');
        return;
      }
      const wq = currentRoom.wordQuestion;
      el.panelPP.classList.remove('hidden');
      const ri = wq.roundIdx;
      const inAnswer = currentRoom.phase === 'pp_resposta';
      const inDebate = currentRoom.phase === 'pp_debate';
      const playing = currentRoom.players.filter(p => !p.isSpectator);
      const answered = wq.answeredPlayers || [];
      const alreadySent = answered.includes(localPlayer.name);

      el.ppRoundBadge.textContent = inAnswer || inDebate
        ? `Pergunta ${ri + 1}/${wq.totalRounds}`
        : 'Votação Liberada!';
      el.ppQuestionText.textContent = wq.currentQuestion || '---';

      el.ppInputArea.classList.toggle('hidden', !inAnswer || alreadySent || amISpectator());
      el.ppSentMsg.classList.toggle('hidden', !(inAnswer && alreadySent && !amISpectator()));
      el.btnPPReveal.classList.toggle('hidden', !(inAnswer && localPlayer.isHost));

      el.ppStatusChips.innerHTML = inAnswer
        ? playing.map(p => {
            const done = answered.includes(p.name);
            return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${done ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-slate-900 text-slate-500 border-slate-800'}">${done ? '🔒' : '⏳'} ${escapeHtml(p.name)}</span>`;
          }).join('')
        : '';

      el.ppHostNextBar.classList.toggle('hidden', !(inDebate && localPlayer.isHost));
      if (inDebate && localPlayer.isHost) {
        el.btnPPNext.classList.toggle('hidden', ri + 1 >= wq.totalRounds);
      }

      // Mural de todas as rodadas já reveladas
      const revHtml = [];
      for (let i = 0; i < wq.totalRounds; i++) {
        if (!wq.revealedRounds[i]) continue;
        const ans = wq.answersByRound[i] || {};
        revHtml.push(`
          <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
            <span class="text-[9px] font-black uppercase tracking-widest text-amber-300 block">P${i + 1}: ${escapeHtml(wq.questions[i])}</span>
            <div class="flex flex-wrap gap-1.5">
              ${playing.map(p => `<span class="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100"><strong class="text-violet-300">${escapeHtml(p.name)}:</strong> ${escapeHtml(ans[p.name] || '—')}</span>`).join('')}
            </div>
          </div>
        `);
      }
      el.ppHistoryArea.innerHTML = revHtml.join('');
    }

    function updateSecretAnswerUI() {
      if (!currentRoom || currentRoom.mode !== 'pergunta_secreta') {
        el.panelSecretAnswer.classList.add('hidden');
        el.panelRevealedAnswers.classList.add('hidden');
        return;
      }

      const playingPlayers = currentRoom.players.filter(p => !p.isSpectator);
      if (!currentRoom.answersRevealed) {
        el.panelSecretAnswer.classList.remove('hidden');
        el.panelRevealedAnswers.classList.add('hidden');

        const answered = currentRoom.answeredPlayers || [];
        el.answerProgress.textContent = `${answered.length}/${playingPlayers.length} enviaram`;

        el.answerChips.innerHTML = playingPlayers.map(p => {
          const done = answered.includes(p.name);
          return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            done
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-900 text-slate-500 border-slate-800'
          }">${done ? '🔒' : '⏳'} ${escapeHtml(p.name)}</span>`;
        }).join('');

        if (amISpectator()) {
          el.answerInputArea.classList.add('hidden');
          el.answerSentMsg.classList.add('hidden');
        } else if (myAnswerSent || answered.includes(localPlayer.name)) {
          el.answerInputArea.classList.add('hidden');
          el.answerSentMsg.classList.remove('hidden');
        } else {
          el.answerInputArea.classList.remove('hidden');
          el.answerSentMsg.classList.add('hidden');
        }

        el.btnForceRevealAnswers.classList.toggle('hidden', !localPlayer.isHost);
      } else {
        el.panelSecretAnswer.classList.add('hidden');
        el.panelRevealedAnswers.classList.remove('hidden');
        el.revealedMainQ.textContent = currentRoom.mainQuestion || '---';

        const ans = currentRoom.answers || {};
        el.revealedGrid.innerHTML = playingPlayers.map(p => `
          <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-2.5 text-center space-y-1">
            <span class="text-[10px] font-black uppercase tracking-wider text-violet-300 block truncate">${escapeHtml(p.name)}</span>
            <p class="text-sm font-black text-amber-300 break-words leading-tight">${escapeHtml(ans[p.name] || '(não respondeu)')}</p>
          </div>
        `).join('');
      }
    }

    function updateDrawingUI() {
      if (!currentRoom || currentRoom.mode !== 'impostor_desenho') {
        el.panelDrawing.classList.add('hidden');
        return;
      }

      el.panelDrawing.classList.remove('hidden');
      const d = currentRoom.drawing || {};
      const inDrawingPhase = currentRoom.phase === 'desenho';
      const isMyTurn = inDrawingPhase && d.currentDrawer === localPlayer.name;

      if (isMyTurn) {
        hasDrawnOnce = false;
        el.drawTurnLabel.textContent = '🎨 SUA VEZ! Faça 1 único traço!';
        el.drawTurnLabel.className = 'text-xs font-black text-emerald-300 animate-pulse';
        el.canvas.classList.add('border-emerald-400');
        el.canvas.classList.remove('border-slate-800');
      } else if (inDrawingPhase) {
        el.drawTurnLabel.textContent = `Aguardando traço de ${d.currentDrawer || '...'}`;
        el.drawTurnLabel.className = 'text-xs font-bold text-amber-300';
        el.canvas.classList.remove('border-emerald-400');
        el.canvas.classList.add('border-slate-800');
      } else {
        el.drawTurnLabel.textContent = 'Desenho encerrado! Hora de votar!';
        el.drawTurnLabel.className = 'text-xs font-black text-violet-300';
        el.canvas.classList.remove('border-emerald-400');
        el.canvas.classList.add('border-slate-800');
      }

      el.drawCounter.textContent = `${d.totalTurns || 0}/${d.maxTurns || 0} traços`;
      el.btnDrawSkip.classList.toggle('hidden', !(inDrawingPhase && localPlayer.isHost));
      el.btnDrawClear.classList.toggle('hidden', !localPlayer.isHost);
      el.btnDrawToVote.classList.toggle('hidden', !(inDrawingPhase && localPlayer.isHost));
    }

