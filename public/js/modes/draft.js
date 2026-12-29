// ==================== MODOS DE MONTAR TIME (LEILÃO, MALETA, TROQUE PELO TIMER) ====================

    function stopLocalTdChrono() {
      tdRunning = false;
      if (tdRaf) cancelAnimationFrame(tdRaf);
      tdRaf = null;
    }

    function getTdHideAfterMs() {
      const target = (currentRoom && currentRoom.timerDraft && currentRoom.timerDraft.targetMs) || 2500;
      return Math.max(500, Math.min(1100, Math.round(target * 0.35)));
    }

    function tickTdChrono() {
      if (!tdRunning) return;
      const elapsed = performance.now() - tdStartAt;
      if (elapsed < getTdHideAfterMs()) {
        el.tdClockDisplay.textContent = `${(elapsed / 1000).toFixed(2)}s`;
      } else {
        el.tdClockDisplay.textContent = '?.??s';
      }
      tdRaf = requestAnimationFrame(tickTdChrono);
    }

    el.btnTdChrono.addEventListener('click', () => {
      if (!currentRoom || !currentRoom.timerDraft || currentRoom.timerDraft.stage !== 'cronometro') return;
      if (!tdRunning) {
        tdRunning = true;
        tdStartAt = performance.now();
        el.btnTdChrono.textContent = '⏹️ PARAR AGORA!';
        el.btnTdChrono.className = 'w-full py-3.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 text-white font-black text-sm active:scale-95 shadow-lg animate-pulse';
        playTone(600, 0.08, 'triangle', 0.06);
        tickTdChrono();
        socket.emit('timer_iniciar', (res) => {
          if (res && !res.success) {
            stopLocalTdChrono();
            el.btnTdChrono.textContent = '▶️ INICIAR CRONÔMETRO';
            el.btnTdChrono.className = 'w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 font-black text-sm active:scale-95 shadow-lg';
            showToast(res.error || 'Não foi possível iniciar.', 'error');
          }
        });
      } else {
        const localElapsedMs = Math.round(performance.now() - tdStartAt);
        stopLocalTdChrono();
        el.tdClockDisplay.textContent = `${(localElapsedMs / 1000).toFixed(2)}s`;
        playTone(880, 0.12, 'triangle', 0.08);
        // O servidor mede o tempo oficial (anti-trapaça) e devolve em res.elapsedMs
        socket.emit('timer_parar', {}, (res) => {
          if (!res || !res.success) {
            showToast((res && res.error) || 'Erro ao parar.', 'error');
          } else if (typeof res.elapsedMs === 'number') {
            el.tdClockDisplay.textContent = `${(res.elapsedMs / 1000).toFixed(2)}s`;
          }
        });
      }
    });
    el.btnTdForceClose.addEventListener('click', () => socket.emit('timer_fechar_cronometro'));
    el.btnTdPickShown.addEventListener('click', () => socket.emit('timer_escolher', { choice: 'revelada' }));
    el.btnTdPickMystery.addEventListener('click', () => socket.emit('timer_escolher', { choice: 'misteriosa' }));
    el.btnTdNext.addEventListener('click', () => socket.emit('timer_proxima'));

    // Revelar votos no 3, 2, 1
    el.btnRevealVoting.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      socket.emit('revelar_votacao', (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });


    function renderTeamsCompact(teams, budgets = null, allSlots = null) {
      return Object.entries(teams || {}).map(([pName, list]) => {
        const total = allSlots ? allSlots.length : 5;
        let body = '';
        if (allSlots && allSlots.length > 0) {
          body = allSlots.map(slot => {
            const found = (list || []).find(c => (c.assignedSlot || c.slot) === slot);
            return found
              ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-slate-100">${escapeHtml(slot)}: <strong class="text-amber-300">${escapeHtml(found.name)}</strong>${found.price ? ` (R$${found.price})` : ''}</span>`
              : `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-900/70 border border-dashed border-slate-700 text-slate-500">${escapeHtml(slot)}: vazio</span>`;
          }).join('');
        } else {
          body = (list || []).length === 0
            ? '<span class="text-[10px] text-slate-500 italic">Nenhum escolhido ainda</span>'
            : list.map(c => `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-200">${escapeHtml(c.slot)}: <strong class="text-amber-300">${escapeHtml(c.name)}</strong>${c.price ? ` (R$${c.price})` : ''}</span>`).join('');
        }
        return `
          <div class="bg-slate-950/85 border border-slate-800/90 rounded-xl p-2.5 space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-black text-violet-300">${escapeHtml(pName)}</span>
              <span class="text-[10px] font-black text-amber-300">
                ${budgets ? `R$ ${budgets[pName] ?? 0} • ` : ''}${(list || []).length}/${total}
              </span>
            </div>
            <div class="flex flex-wrap gap-1">${body}</div>
          </div>
        `;
      }).join('');
    }


    function updateAuctionUI() {
      if (!currentRoom || currentRoom.mode !== 'leilao_time' || !currentRoom.auction) {
        el.panelAuction.classList.add('hidden');
        return;
      }
      const a = currentRoom.auction;
      el.panelAuction.classList.toggle('hidden', a.finished);
      if (a.finished) return;

      const totalSlots = (a.slots || []).length || 5;
      el.auctionLotBadge.textContent = `Lote ${Math.min(a.currentIndex + 1, a.totalItems)}/${a.totalItems}`;
      const myBudget = a.budgets[localPlayer.name] ?? 0;
      const myTeam = a.teams[localPlayer.name] || [];
      const slotsLeft = Math.max(0, totalSlots - myTeam.length);
      const myCompat = (a.compatByPlayer && a.compatByPlayer[localPlayer.name]) || [];
      const hasCompat = myCompat.length > 0;
      const maxBid = (slotsLeft > 0 && hasCompat) ? Math.max(0, myBudget - (slotsLeft - 1)) : 0;
      el.auctionMyBudget.textContent = `Saldo: R$ ${myBudget} (${myTeam.length}/${totalSlots})`;

      const item = a.currentItem;
      el.auctionItemSlot.textContent = item ? item.slot : 'FIM';
      el.auctionItemName.textContent = item ? item.name : 'Encerrado';
      el.auctionItemTag.textContent = item ? item.tag : '';
      el.auctionCurrentBid.textContent = `R$ ${a.currentBid || 0}`;
      el.auctionHighestBidder.textContent = a.highestBidder || 'Ninguém';

      // Encaixe manual para jogador polivalente!
      const pp = a.pendingPlacement;
      el.auctionPlacementBox.classList.toggle('hidden', !pp);
      if (pp) {
        const canPlace = pp.player === localPlayer.name || localPlayer.isHost;
        el.auctionPlacementText.textContent = `${pp.player} levou ${pp.item.name} por R$ ${pp.price}! Onde quer encaixar?`;
        el.auctionPlacementBtns.innerHTML = canPlace
          ? pp.options.map(opt => `<button type="button" data-place-slot="${escapeHtml(opt)}" class="place-slot-btn px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs active:scale-95">${escapeHtml(opt)}</button>`).join('')
          : `<span class="text-[11px] text-amber-300 font-semibold animate-pulse">Aguardando ${escapeHtml(pp.player)} escolher a vaga...</span>`;
        el.auctionPlacementBtns.querySelectorAll('.place-slot-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            socket.emit('leilao_encaixar', { slot: btn.dataset.placeSlot });
          });
        });
      }

      const passed = (a.passed || []).includes(localPlayer.name);
      const leading = a.highestBidder === localPlayer.name;
      const canAct = !pp && !amISpectator() && slotsLeft > 0 && hasCompat && !passed && !leading;

      el.auctionControls.classList.toggle('hidden', amISpectator() || Boolean(pp));
      document.querySelectorAll('.bid-inc-btn').forEach(btn => {
        const inc = Number(btn.dataset.bidInc) || 1;
        const nextBid = (a.currentBid || 0) + inc;
        btn.disabled = !canAct || nextBid > maxBid;
        btn.classList.toggle('opacity-40', btn.disabled);
      });
      el.btnAuctionPass.disabled = !canAct;
      el.btnAuctionPass.classList.toggle('opacity-40', !canAct);
      el.auctionMaxHint.textContent = slotsLeft === 0
        ? `✅ Você já fechou seu time de ${totalSlots} vagas!`
        : !hasCompat
          ? `🔒 Você não tem vaga aberta compatível com ${item ? item.slot : 'esta posição'}.`
          : leading
            ? '👑 Você está com o maior lance!'
            : passed
              ? '💨 Você passou este lote.'
              : `Lance máximo: R$ ${maxBid} • Cabe em: ${myCompat.join(' / ')}`;

      el.auctionHostBar.classList.toggle('hidden', !localPlayer.isHost);
      el.auctionLog.innerHTML = (a.log || []).slice(-3).map(l => `<div>${escapeHtml(l)}</div>`).join('');
      el.auctionTeamsList.innerHTML = renderTeamsCompact(a.teams, a.budgets, a.slots);
    }

    function updateMaletaUI() {
      if (!currentRoom || currentRoom.mode !== 'jogo_maleta' || !currentRoom.maleta) {
        el.panelMaleta.classList.add('hidden');
        return;
      }
      const m = currentRoom.maleta;
      el.panelMaleta.classList.toggle('hidden', m.finished);
      if (m.finished) return;

      el.maletaRoundLabel.textContent = `Posição ${m.roundIdx + 1}/${m.slots.length}`;
      el.maletaSlotTitle.textContent = m.currentSlot;

      const isMyTurn = !amISpectator() && m.currentPlayer === localPlayer.name;
      if (m.stage === 'revelar_rodada') {
        el.maletaTurnBanner.textContent = '👀 Todas as maletas reveladas! Veja o que ficou pra trás!';
        el.maletaTurnBanner.className = 'text-center text-xs font-black py-2 px-3 rounded-xl bg-violet-900/50 border border-violet-400/40 text-violet-200';
      } else if (isMyTurn && m.stage === 'escolher') {
        el.maletaTurnBanner.textContent = '💼 Fase 1 — SUA VEZ! Escolha 1 maleta fechada para abrir!';
        el.maletaTurnBanner.className = 'text-center text-xs font-black py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 animate-pulse';
      } else if (isMyTurn && m.stage === 'decidir') {
        el.maletaTurnBanner.textContent = '⚡ Fase 2 — SUA VEZ! Fique com sua maleta ou clique numa fechada!';
        el.maletaTurnBanner.className = 'text-center text-xs font-black py-2 px-3 rounded-xl bg-amber-400/15 border border-amber-400/50 text-amber-300 animate-pulse';
      } else if (m.stage === 'escolher') {
        el.maletaTurnBanner.textContent = `Fase 1 (Abrir): aguardando ${m.currentPlayer || '...'}`;
        el.maletaTurnBanner.className = 'text-center text-xs font-bold py-2 px-3 rounded-xl bg-slate-950/80 border border-slate-800 text-amber-300';
      } else {
        el.maletaTurnBanner.textContent = `Fase 2 (Ficar/Choque): aguardando ${m.currentPlayer || '...'}`;
        el.maletaTurnBanner.className = 'text-center text-xs font-bold py-2 px-3 rounded-xl bg-slate-950/80 border border-slate-800 text-amber-300';
      }

      const myPendingCase = m.cases.find(c => c.owner === localPlayer.name && c.status === 'aberta_pendente');
      const showDecision = isMyTurn && m.stage === 'decidir' && myPendingCase && myPendingCase.item;
      el.maletaDecisionBox.classList.toggle('hidden', !showDecision);
      if (showDecision) {
        el.maletaPendingName.textContent = myPendingCase.item.name;
        el.maletaPendingTag.textContent = myPendingCase.item.tag;
      }

      el.maletaCasesGrid.innerHTML = m.cases.map(c => {
        const closed = c.status === 'fechada';
        const clickable = isMyTurn && closed && (m.stage === 'escolher' || m.stage === 'decidir');
        const cls = closed
          ? (clickable ? 'bg-gradient-to-br from-violet-900/70 to-indigo-950 border-amber-400/60 hover:border-amber-300 cursor-pointer active:scale-95' : 'bg-slate-950/80 border-slate-800 opacity-75')
          : c.status === 'pegada'
            ? 'bg-emerald-500/15 border-emerald-500/40'
            : c.status === 'aberta_pendente'
              ? 'bg-amber-400/15 border-amber-400/60'
              : 'bg-rose-500/10 border-rose-500/30 opacity-80';
        return `
          <button type="button" data-case-id="${c.id}" ${clickable ? '' : 'disabled'}
            class="maleta-case-btn rounded-xl border-2 p-2.5 text-center space-y-1 transition-all ${cls}">
            <span class="text-[10px] font-black uppercase tracking-wider ${closed ? 'text-amber-300' : 'text-slate-400'} block">💼 Maleta ${c.id}</span>
            ${c.item
              ? `<div class="text-xs font-black text-white leading-tight">${escapeHtml(c.item.name)}</div>
                 <div class="text-[9px] text-slate-400 leading-tight">${escapeHtml(c.owner ? `De ${c.owner}` : (c.status === 'descartada' ? 'Descartada' : c.item.tag))}</div>`
              : `<div class="text-2xl font-black text-violet-300">?</div>
                 <div class="text-[9px] text-slate-400">${clickable ? (m.stage === 'decidir' ? 'Trocar aqui' : 'Abrir') : 'Fechada'}</div>`
            }
          </button>
        `;
      }).join('');

      el.maletaCasesGrid.querySelectorAll('.maleta-case-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const cid = Number(btn.dataset.caseId);
          if (m.stage === 'escolher') {
            socket.emit('maleta_abrir', { caseId: cid }, (res) => { if (!res.success) showToast(res.error, 'error'); });
          } else if (m.stage === 'decidir') {
            socket.emit('maleta_decidir', { action: 'trocar', targetCaseId: cid }, (res) => { if (!res.success) showToast(res.error, 'error'); });
          }
        });
      });

      el.btnMaletaNext.textContent = m.roundIdx >= m.slots.length - 1 ? 'Ir para Votação do Melhor Time 🏆' : 'Próxima Posição ➡️';
      el.btnMaletaNext.classList.toggle('hidden', !(localPlayer.isHost && m.stage === 'revelar_rodada'));
      el.maletaTeamsList.innerHTML = renderTeamsCompact(m.teams);
    }

    function updateTimerDraftUI() {
      if (!currentRoom || currentRoom.mode !== 'troque_timer' || !currentRoom.timerDraft) {
        stopLocalTdChrono();
        el.panelTimerDraft.classList.add('hidden');
        return;
      }
      const td = currentRoom.timerDraft;
      el.panelTimerDraft.classList.toggle('hidden', td.finished);
      if (td.finished) { stopLocalTdChrono(); return; }

      const roundKey = `${currentRoom.roundNumber}-${td.roundIdx}-${td.stage}`;
      if (td.stage === 'cronometro' && tdLastRoundKey !== roundKey && !tdRunning) {
        tdLastRoundKey = roundKey;
        el.tdClockDisplay.textContent = '0.00s';
        el.btnTdChrono.textContent = '▶️ INICIAR CRONÔMETRO';
        el.btnTdChrono.className = 'w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 font-black text-sm active:scale-95 shadow-lg';
      }
      if (td.stage !== 'cronometro') stopLocalTdChrono();

      el.tdRoundLabel.textContent = `Posição ${td.roundIdx + 1}/${td.slots.length}`;
      el.tdSlotTitle.textContent = td.currentSlot;
      el.tdTargetLabel.textContent = `${(td.targetMs / 1000).toFixed(2)}s`;
      el.tdShownName.textContent = td.shownCard ? td.shownCard.name : '---';
      el.tdShownTag.textContent = td.shownCard ? td.shownCard.tag : '';
      el.tdMysteryName.textContent = td.mysteryCard ? td.mysteryCard.name : '?';
      el.tdMysteryName.className = td.mysteryCard ? 'text-sm font-black text-amber-300 leading-snug' : 'text-2xl font-black text-amber-300';
      el.tdMysteryTag.textContent = td.mysteryCard ? td.mysteryCard.tag : 'Mistério';

      const alreadyStopped = (td.stoppedPlayers || []).includes(localPlayer.name);
      el.tdChronoBox.classList.toggle('hidden', td.stage !== 'cronometro' || amISpectator());
      el.btnTdChrono.disabled = alreadyStopped;
      el.btnTdChrono.classList.toggle('opacity-50', alreadyStopped);
      if (alreadyStopped) {
        el.btnTdChrono.textContent = '✅ Tempo registrado! Aguardando os outros...';
        el.btnTdChrono.className = 'w-full py-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-xs';
      }
      el.tdChronoStatus.textContent = alreadyStopped
        ? `${(td.stoppedPlayers || []).length}/${currentRoom.activeCount || currentRoom.players.length} já pararam o cronômetro.`
        : `O visor esconde após ${(getTdHideAfterMs() / 1000).toFixed(2)}s — acerte no feeling! (${(td.stoppedPlayers || []).length}/${currentRoom.activeCount || currentRoom.players.length} prontos)`;
      el.btnTdForceClose.classList.toggle('hidden', !(localPlayer.isHost && td.stage === 'cronometro'));

      // Fase escolha do vencedor
      el.tdChoiceBox.classList.toggle('hidden', td.stage !== 'escolher');
      if (td.stage === 'escolher') {
        const canChoose = td.roundWinner === localPlayer.name || localPlayer.isHost;
        el.tdWinnerTitle.textContent = `🏆 ${td.roundWinner} venceu o cronômetro! Escolha sua carta:`;
        el.tdChoiceBtns.classList.toggle('hidden', !canChoose);
        el.btnTdPickShown.textContent = `✅ ${td.shownCard ? td.shownCard.name : 'Aberta'}`;
      }

      // Ranking de tempos / resumo
      if (td.stage !== 'cronometro') {
        const rows = Object.entries(td.attempts || {})
          .sort((a, b) => a[1].diffMs - b[1].diffMs)
          .map(([name, att], idx) => `
            <div class="flex items-center justify-between text-xs bg-slate-950/85 border ${idx === 0 ? 'border-amber-400/50' : 'border-slate-800'} rounded-xl px-3 py-1.5">
              <span class="font-bold text-slate-100">${idx === 0 ? '🏆' : `${idx + 1}.`} ${escapeHtml(name)}</span>
              <span class="font-mono font-black text-amber-300">${(att.elapsedMs / 1000).toFixed(2)}s <span class="text-[10px] text-slate-400">(±${(att.diffMs / 1000).toFixed(2)}s)</span></span>
            </div>
          `).join('');
        const summary = (td.roundSummary || []).map(s => `
          <div class="text-[11px] bg-violet-950/40 border border-violet-500/25 rounded-lg px-2.5 py-1.5 text-slate-200">
            <strong>${escapeHtml(s.player)}</strong> ficou com <strong class="text-amber-300">${escapeHtml(s.card.name)}</strong>
          </div>
        `).join('');
        el.tdAttemptsList.innerHTML = rows + summary;
      } else {
        el.tdAttemptsList.innerHTML = '';
      }

      el.btnTdNext.textContent = td.roundIdx >= td.slots.length - 1 ? 'Ir para Votação do Melhor Time 🏆' : 'Próxima Posição ➡️';
      el.btnTdNext.classList.toggle('hidden', !(localPlayer.isHost && td.stage === 'revelado'));
      el.tdTeamsList.innerHTML = renderTeamsCompact(td.teams);
    }

