// ==================== APP PRINCIPAL: EVENTOS GERAIS, LOBBY, VOTAÇÃO & SOCKET.IO ====================

    // ==================== EVENTOS DE UI ====================
    el.roomCode.addEventListener('input', (e) => {
      e.target.value = e.target.value.toUpperCase();
    });

    el.btnCreate.addEventListener('click', () => {
      const name = el.nickname.value.trim();
      if (!name) {
        showToast('Digite seu apelido primeiro!', 'error');
        el.nickname.focus();
        return;
      }
      localStorage.setItem('undercover_nickname', name);
      localPlayer.name = name;
      const usedHistory = loadJSON(HISTORY_KEY, {});
      const savedDecks = loadJSON(CUSTOM_DECKS_KEY, {});
      socket.emit('criar_sala', { playerName: name, usedHistory, customDecks: savedDecks }, (res) => {
        if (res.success) {
          currentRoom = res.room;
          saveActiveSession(res.room.code, res.sessionId, name);
          if (res.customDecks) {
            hostCustomDecks = res.customDecks;
            saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
          }
          updateLobbyUI();
          switchScreen('lobby');
          showToast('Sala criada! Mande o código para a galera.', 'success');
        } else {
          showToast(res.error, 'error');
        }
      });
    });

    el.btnJoin.addEventListener('click', () => {
      const name = el.nickname.value.trim();
      const code = el.roomCode.value.trim().toUpperCase();
      if (!name) {
        showToast('Digite seu apelido primeiro!', 'error');
        el.nickname.focus();
        return;
      }
      if (code.length !== 4) {
        showToast('Digite um código de 4 caracteres.', 'error');
        el.roomCode.focus();
        return;
      }
      localStorage.setItem('undercover_nickname', name);
      localPlayer.name = name;
      const savedSess = loadActiveSession();
      const reuseSid = (savedSess && savedSess.roomCode === code && savedSess.sessionId) ? savedSess.sessionId : undefined;
      socket.emit('entrar_sala', { roomCode: code, playerName: name, sessionId: reuseSid }, (res) => {
        if (res.success) {
          currentRoom = res.room;
          window.currentRoom = currentRoom;
          saveActiveSession(res.room.code, res.sessionId, name);
          if (res.joinedAsSpectator && res.privateState) {
            const ps = res.privateState;
            if (ps.gameStart) applyPrivateStart(ps.gameStart, true);
            if (Array.isArray(ps.strokes)) {
              committedStrokes = ps.strokes;
              redrawAllStrokes();
            }
            switchScreen('game');
            updateGameHeaderAndOrder();
            updateSecretAnswerUI();
            updateSecretWordUI();
            updateWordQuestionUI();
            updateDrawingUI();
            updateForbiddenUI();
            updateLetterUI();
            updateDuplaUI();
            updateAuctionUI();
            updateMaletaUI();
            updateTimerDraftUI();
            updateVotingUI();
            if (ps.lastResult) renderResultCard(ps.lastResult);
            showToast(res.scoreRestored
              ? 'Placar restaurado! Você entrou como espectador até a próxima rodada.'
              : 'Partida em andamento! Você entrou como espectador e joga na próxima.', 'info');
          } else {
            updateLobbyUI();
            switchScreen('lobby');
            showToast(res.scoreRestored ? 'Você voltou com seu placar restaurado!' : 'Você entrou na sala!', 'success');
          }
        } else {
          showToast(res.error, 'error');
        }
      });
    });

    el.btnCopy.addEventListener('click', () => {
      if (!currentRoom) return;
      navigator.clipboard.writeText(currentRoom.code)
        .then(() => showToast(`Código ${currentRoom.code} copiado!`, 'success'))
        .catch(() => showToast(`Código: ${currentRoom.code}`, 'info'));
    });

    el.btnShare.addEventListener('click', () => {
      if (!currentRoom) return;
      const url = `${window.location.origin}${window.location.pathname}?sala=${currentRoom.code}`;
      if (navigator.share) {
        navigator.share({
          title: 'Impostor Resenha',
          text: `Bora jogar Impostor Resenha! Código da sala: ${currentRoom.code}`,
          url
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(url)
          .then(() => showToast('Link de convite copiado!', 'success'))
          .catch(() => showToast(url, 'info'));
      }
    });

    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!localPlayer.isHost) return;
        socket.emit('mudar_config', { theme: btn.dataset.theme }, (res) => {
          if (!res.success) showToast(res.error, 'error');
        });
      });
    });

    el.modeSelect.addEventListener('change', (e) => {
      if (!localPlayer.isHost) return;
      socket.emit('mudar_config', { mode: e.target.value }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });

    el.btnSecretVote.addEventListener('click', () => {
      if (!localPlayer.isHost || !currentRoom) return;
      socket.emit('mudar_config', { secretVoting: !currentRoom.secretVoting }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });

    el.timerSelect.addEventListener('change', (e) => {
      if (!localPlayer.isHost) return;
      socket.emit('mudar_config', { debateSeconds: Number(e.target.value) }, (res) => {
        if (!res.success) showToast(res.error, 'error');
      });
    });

    document.querySelectorAll('.scoring-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!localPlayer.isHost) return;
        socket.emit('mudar_config', { scoringMode: btn.dataset.scoring }, (res) => {
          if (!res.success) showToast(res.error, 'error');
        });
      });
    });

    document.querySelectorAll('.lives-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!localPlayer.isHost) return;
        socket.emit('mudar_config', { startingLives: Number(btn.dataset.lives) }, (res) => {
          if (!res.success) showToast(res.error, 'error');
        });
      });
    });

    document.querySelectorAll('.impcount-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!localPlayer.isHost) return;
        socket.emit('mudar_config', { impostorCount: Number(btn.dataset.impcount) }, (res) => {
          if (!res.success) showToast(res.error, 'error');
        });
      });
    });

    document.querySelectorAll('.aformat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!localPlayer.isHost) return;
        socket.emit('mudar_config', { auctionFormat: btn.dataset.aformat }, (res) => {
          if (!res.success) showToast(res.error, 'error');
        });
      });
    });

    el.btnResetScores.addEventListener('click', () => {
      if (!localPlayer.isHost) return;
      socket.emit('zerar_placar', (res) => {
        if (res.success) {
          showToast(currentRoom && currentRoom.scoringMode === 'vidas' ? 'Vidas restauradas!' : 'Placar zerado!', 'success');
        }
      });
    });


    function leaveRoomExplicitly() {
      clearActiveSession();
      socket.emit('sair_sala', () => window.location.reload());
      setTimeout(() => window.location.reload(), 400);
    }
    el.btnLeaveLobby.addEventListener('click', leaveRoomExplicitly);
    el.btnLeaveGame.addEventListener('click', leaveRoomExplicitly);

    el.btnTimerToggle.addEventListener('click', () => {
      if (!localPlayer.isHost || !currentRoom) return;
      if (currentRoom.timer && currentRoom.timer.running) {
        socket.emit('parar_timer');
      } else {
        socket.emit('iniciar_timer', { seconds: currentRoom.debateSeconds });
      }
    });

    el.gameCard.addEventListener('click', () => {
      cardIsRevealed = !cardIsRevealed;
      if (navigator.vibrate) navigator.vibrate(25);
      playTone(cardIsRevealed ? 540 : 320, 0.07, 'triangle', 0.04);
      el.cardHidden.classList.toggle('hidden', cardIsRevealed);
      el.cardRevealed.classList.toggle('hidden', !cardIsRevealed);
    });

    // Enviar resposta secreta

    // ==================== RENDERIZAÇÕES ====================
    function syncLocalHostFlag() {
      if (!currentRoom) return;
      const me = currentRoom.players.find(p => p.name.toLowerCase() === localPlayer.name.toLowerCase());
      if (me) localPlayer.isHost = me.isHost;
    }

    function updateLobbyUI() {
      if (!currentRoom) return;
      syncLocalHostFlag();

      el.lobbyCode.textContent = currentRoom.code;
      window.currentRoom = currentRoom;
      if (typeof window.updateLobbyQRCode === 'function') {
        window.updateLobbyQRCode(currentRoom.code);
      }
      el.playerCount.textContent = `${currentRoom.players.length}/12`;

      const tInfo = THEME_LABELS[currentRoom.theme] || THEME_LABELS.misto;
      el.themeBadge.textContent = tInfo.short;
      el.themeGuest.textContent = tInfo.full;

      const mInfo = MODE_INFO[currentRoom.mode] || MODE_INFO.pergunta_secreta;
      el.modeText.textContent = mInfo.label;
      el.modeDesc.textContent = mInfo.desc;

      const isLives = currentRoom.scoringMode === 'vidas';
      const maxLives = currentRoom.startingLives || 3;
      const isPartyMode = ['palavra_proibida', 'melhor_letra', 'leilao_time', 'jogo_maleta', 'troque_timer'].includes(currentRoom.mode);
      const isDuplaMode = currentRoom.mode === 'ache_dupla';
      const activeCount = currentRoom.activeCount ?? currentRoom.players.length;

      el.impostorCountWrap.classList.toggle('hidden', isPartyMode || isDuplaMode);
      const showAuctionFmt = currentRoom.mode === 'leilao_time' && currentRoom.theme !== 'geral';
      el.auctionFormatWrap.classList.toggle('hidden', !showAuctionFmt);
      if (showAuctionFmt) {
        const fmt = currentRoom.auctionFormat || 'reduzido';
        if (localPlayer.isHost) {
          el.auctionFormatHost.classList.remove('hidden');
          el.auctionFormatGuest.classList.add('hidden');
          document.querySelectorAll('.aformat-btn').forEach(b => {
            b.classList.toggle('theme-pill-active', b.dataset.aformat === fmt);
          });
        } else {
          el.auctionFormatHost.classList.add('hidden');
          el.auctionFormatGuest.classList.remove('hidden');
          el.auctionFormatGuest.textContent = fmt === 'completo' ? 'Completo (11)' : 'Reduzido (5)';
        }
      }

      if (localPlayer.isHost) {
        el.themeHost.classList.remove('hidden');
        el.themeGuest.classList.add('hidden');
        document.querySelectorAll('.theme-btn').forEach(btn => {
          btn.classList.toggle('theme-pill-active', btn.dataset.theme === currentRoom.theme);
        });

        el.modeSelect.classList.remove('hidden');
        el.modeDisplay.classList.add('hidden');
        el.modeSelect.value = currentRoom.mode;

        el.btnSecretVote.classList.remove('hidden');
        el.secretVoteGuest.classList.add('hidden');
        el.btnSecretVote.innerHTML = currentRoom.secretVoting
          ? '<i data-lucide="lock" class="w-3.5 h-3.5"></i><span>Secreta (3,2,1)</span>'
          : '<i data-lucide="eye" class="w-3.5 h-3.5 text-slate-400"></i><span class="text-slate-300">Aberta ao vivo</span>';

        el.timerSelect.classList.remove('hidden');
        el.timerGuest.classList.add('hidden');
        el.timerSelect.value = String(currentRoom.debateSeconds || 90);

        el.scoringHost.classList.remove('hidden');
        el.scoringGuest.classList.add('hidden');
        el.livesCountWrap.classList.toggle('hidden', !isLives);
        document.querySelectorAll('.scoring-btn').forEach(btn => {
          btn.classList.toggle('theme-pill-active', btn.dataset.scoring === currentRoom.scoringMode);
        });
        document.querySelectorAll('.lives-btn').forEach(btn => {
          btn.classList.toggle('theme-pill-active', Number(btn.dataset.lives) === maxLives);
        });

        el.impostorHost.classList.remove('hidden');
        el.impostorGuest.classList.add('hidden');
        document.querySelectorAll('.impcount-btn').forEach(btn => {
          btn.classList.toggle('theme-pill-active', Number(btn.dataset.impcount) === (currentRoom.impostorCount || 1));
        });

        el.btnResetScores.textContent = isLives ? 'Resetar Vidas' : 'Zerar Placar';
        el.btnResetScores.classList.remove('hidden');
        el.infiniteHost.classList.remove('hidden');
        el.customGuestInfo.classList.add('hidden');
        el.customBadge.textContent = String(currentRoom.customDeckCount || 0);
        el.historyInfo.textContent = `🧠 Memória anti-repetição: ${currentRoom.historyCount || 0} já jogadas`;
        el.btnStart.classList.remove('hidden');
        el.waitMsg.classList.add('hidden');

        const minP = isDuplaMode ? 5 : isPartyMode ? 2 : 3;
        if (activeCount >= minP) {
          el.btnStart.removeAttribute('disabled');
          el.btnStart.classList.add('animate-pulse-glow');
          el.btnStartLabel.textContent = currentRoom.roundNumber > 0 ? 'Iniciar Próxima Rodada' : 'Iniciar Rodada';
        } else {
          el.btnStart.setAttribute('disabled', 'true');
          el.btnStart.classList.remove('animate-pulse-glow');
          el.btnStartLabel.textContent = isLives && currentRoom.players.length >= minP
            ? 'Poucos vivos — clique em Resetar Vidas'
            : `Faltam ${minP - activeCount} jogador(es)`;
        }
      } else {
        el.themeHost.classList.add('hidden');
        el.themeGuest.classList.remove('hidden');
        el.modeSelect.classList.add('hidden');
        el.modeDisplay.classList.remove('hidden');
        el.btnSecretVote.classList.add('hidden');
        el.secretVoteGuest.classList.remove('hidden');
        el.secretVoteGuest.textContent = currentRoom.secretVoting ? '🔒 Secreta (3,2,1)' : '👁️ Aberta ao vivo';
        el.timerSelect.classList.add('hidden');
        el.timerGuest.classList.remove('hidden');
        el.timerGuest.textContent = `⏱️ ${currentRoom.debateSeconds || 90}s`;
        el.scoringHost.classList.add('hidden');
        el.livesCountWrap.classList.add('hidden');
        el.scoringGuest.classList.remove('hidden');
        el.scoringGuest.textContent = isLives ? `❤️ Vidas (${maxLives}❤️)` : '🏆 Pontos';
        el.impostorHost.classList.add('hidden');
        el.impostorGuest.classList.remove('hidden');
        el.impostorGuest.textContent = (currentRoom.impostorCount === 2) ? '2 Impostores (6+)' : '1 Impostor';
        el.infiniteHost.classList.add('hidden');
        if ((currentRoom.customDeckCount || 0) > 0) {
          el.customGuestInfo.classList.remove('hidden');
          el.customGuestInfo.textContent = `🃏 ${currentRoom.customDeckCount} carta(s) do Baralho da Galera / IA na fila!`;
        } else {
          el.customGuestInfo.classList.add('hidden');
        }
        el.btnResetScores.classList.add('hidden');
        el.btnStart.classList.add('hidden');
        el.waitMsg.classList.remove('hidden');
      }

      const sorted = [...currentRoom.players].sort((a, b) => isLives
        ? ((b.lives ?? maxLives) - (a.lives ?? maxLives))
        : ((b.score || 0) - (a.score || 0)));
      const topScore = sorted[0]?.score || 0;

      el.playersList.innerHTML = sorted.map(p => {
        const isMe = p.name.toLowerCase() === localPlayer.name.toLowerCase();
        const isLeader = !isLives && topScore > 0 && (p.score || 0) === topScore;
        const lv = p.lives ?? maxLives;
        const hearts = isLives
          ? `${'❤️'.repeat(lv)}${'🖤'.repeat(Math.max(0, maxLives - lv))}`
          : '';
        return `
          <div class="glass-panel flex items-center justify-between p-3 rounded-xl border ${isLives && lv === 0 ? 'border-rose-500/40 opacity-65' : 'border-slate-800/80'}">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-full border flex items-center justify-center font-black text-sm uppercase shrink-0 ${getAvatarColor(p.name)}">
                ${escapeHtml(p.name.charAt(0))}
              </div>
              <div class="min-w-0">
                <div class="font-bold text-sm text-slate-100 truncate">
                  ${escapeHtml(p.name)}
                  ${isMe ? '<span class="text-[10px] text-amber-300 font-semibold">(Você)</span>' : ''}
                </div>
                <div class="flex items-center gap-1.5 text-[10px] text-slate-400 flex-wrap">
                  ${p.isHost ? '<span class="text-amber-300 font-bold">👑 Host</span>' : '<span>Jogador</span>'}
                  ${isLeader ? '<span class="text-emerald-300 font-bold">• Líder</span>' : ''}
                  ${isLives && lv === 0 ? '<span class="text-rose-400 font-black">• 👻 Espectador</span>' : ''}
                  ${p.disconnected ? '<span class="text-amber-400 font-black animate-pulse">• ⚠️ Reconectando</span>' : ''}
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <div class="bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg text-xs font-black text-amber-300">
                ${isLives ? hearts : `${p.score || 0} <span class="text-[9px] text-slate-500">pts</span>`}
              </div>
              ${localPlayer.isHost && !p.isHost ? `
                <button type="button" data-kick="${escapeHtml(p.name)}" class="kick-btn p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-500 hover:text-rose-300 text-[10px] font-black transition-colors" title="Expulsar jogador">✕</button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      el.playersList.querySelectorAll('.kick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetName = btn.getAttribute('data-kick');
          socket.emit('expulsar_jogador', { targetName }, (res) => {
            if (res && res.success) showToast(`${targetName} foi removido da sala.`, 'info');
            else if (res && res.error) showToast(res.error, 'error');
          });
        });
      });

      lucide.createIcons();
    }


    function updateVotingUI() {
      if (!currentRoom) return;

      const blocked = ['resposta', 'contagem', 'proibida', 'letra_envio', 'leilao', 'maleta', 'timer_draft', 'dupla_debate', 'palavra_dicas', 'pp_resposta'].includes(currentRoom.phase);
      const hidePanel = ['resposta', 'letra_envio', 'leilao', 'maleta', 'timer_draft', 'palavra_dicas', 'pp_resposta'].includes(currentRoom.phase) || currentRoom.mode === 'palavra_proibida' || currentRoom.mode === 'ache_dupla';
      el.votingPanel.classList.toggle('hidden', hidePanel);
      if (hidePanel) return;

      const isLetterMode = currentRoom.mode === 'melhor_letra';
      const isDraftVote = currentRoom.phase === 'draft_votacao' || ['leilao_time', 'jogo_maleta', 'troque_timer'].includes(currentRoom.mode);
      el.votingTitle.textContent = isDraftVote
        ? 'Quem montou o MELHOR time?'
        : isLetterMode
          ? 'Qual foi a MELHOR resposta?'
          : 'Quem é o Impostor?';

      const draftTeams = currentRoom.auction ? currentRoom.auction.teams : currentRoom.maleta ? currentRoom.maleta.teams : currentRoom.timerDraft ? currentRoom.timerDraft.teams : null;

      const playingPlayers = currentRoom.players.filter(p => !p.isSpectator);
      const secret = Boolean(voteState.secretVoting);
      const revealed = Boolean(voteState.votingRevealed);
      const votedPlayers = voteState.votedPlayers || [];
      const votes = voteState.votes || {};

      if (revealed) {
        el.votingStatus.textContent = 'Encerrada';
        el.votingStatus.className = 'bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full';
        el.votingHint.textContent = 'Todos os votos foram revelados!';
      } else if (secret) {
        el.votingStatus.textContent = 'Secreta (3,2,1)';
        el.votingStatus.className = 'bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full';
        el.votingHint.textContent = `Voto secreto! ${votedPlayers.length}/${playingPlayers.length} já votaram.`;
      } else {
        el.votingStatus.textContent = 'Aberta';
        el.votingStatus.className = 'bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full';
        el.votingHint.textContent = isLetterMode ? 'Vote na resposta mais criativa/certa!' : 'Clique em quem você suspeita ser o Impostor.';
      }

      const myVoteTarget = votes[localPlayer.name] || window.__mySecretVote || null;

      el.votingList.innerHTML = playingPlayers.map(p => {
        const isSelf = p.name.toLowerCase() === localPlayer.name.toLowerCase();
        const hasVoted = votedPlayers.includes(p.name);
        const isMyChoice = myVoteTarget === p.name;
        const letterEntry = isLetterMode && currentRoom.letter
          ? currentRoom.letter.entries.find(e => e.player === p.name)
          : null;
        const canReceiveVote = !isLetterMode || Boolean(letterEntry);

        let votersTags = '';
        let voteCountBadge = '';
        if (!secret || revealed) {
          const voters = Object.entries(votes).filter(([, tgt]) => tgt === p.name).map(([v]) => v);
          if (voters.length > 0) {
            voteCountBadge = `<span class="text-[10px] font-black text-amber-300">${voters.length}v</span>`;
            votersTags = `<div class="flex flex-wrap gap-1 mt-1">${voters.map(v => `<span class="text-[9px] bg-violet-500/20 text-violet-200 border border-violet-500/30 px-1.5 py-0.5 rounded font-bold">${escapeHtml(v.slice(0, 6))}</span>`).join('')}</div>`;
          }
        }

        return `
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/85 border ${isMyChoice && !revealed ? 'border-amber-400/60' : 'border-slate-800/90'}">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-sm text-slate-100 truncate">${escapeHtml(p.name)}</span>
                ${isSelf ? '<span class="text-[10px] text-amber-300 font-semibold">(Você)</span>' : ''}
                ${hasVoted && !revealed ? '<span class="text-[10px] text-emerald-400 font-black" title="Já votou">✓</span>' : ''}
                ${voteCountBadge}
              </div>
              ${isLetterMode ? `<div class="text-xs font-black mt-0.5 ${letterEntry ? 'text-amber-300' : 'text-slate-500 italic'}">${letterEntry ? `“${escapeHtml(letterEntry.word)}”` : '(não enviou resposta)'}</div>` : ''}
              ${isDraftVote && draftTeams ? `<div class="flex flex-wrap gap-1 mt-1">${(draftTeams[p.name] || []).map(c => `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300">${escapeHtml(c.name)}</span>`).join('') || '<span class="text-[10px] text-slate-500 italic">(time vazio)</span>'}</div>` : ''}
              ${votersTags}
            </div>
            ${!isSelf && !amISpectator() && canReceiveVote && !revealed && !blocked ? `
              <button type="button" data-vote-target="${escapeHtml(p.name)}"
                class="vote-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-black transition-all active:scale-95 ${
                  isMyChoice
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                }">
                ${isMyChoice ? 'Votado ✓' : 'Votar'}
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      // Attach listeners seguros (sem onclick inline!)
      el.votingList.querySelectorAll('.vote-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-vote-target');
          const current = (voteState.votes && voteState.votes[localPlayer.name]) || window.__mySecretVote || null;
          const next = current === target ? null : target;
          socket.emit('votar_jogador', { targetName: next }, (res) => {
            if (res.success) {
              window.__mySecretVote = next;
              playTone(next ? 620 : 300, 0.06, 'sine', 0.05);
              updateVotingUI();
            } else {
              showToast(res.error, 'error');
            }
          });
        });
      });

      const showRevealBtn = localPlayer.isHost && !revealed && currentRoom.phase !== 'desenho' && !blocked;
      el.btnRevealVoting.classList.toggle('hidden', !showRevealBtn);
      lucide.createIcons();
    }

    function renderResultCard(data) {
      el.resultCard.classList.remove('hidden');
      const isLives = (data.scoringMode || (currentRoom && currentRoom.scoringMode)) === 'vidas';
      const maxLives = data.startingLives || (currentRoom && currentRoom.startingLives) || 3;

      if (data.championName) {
        el.resultChampionBanner.classList.remove('hidden');
        el.resultChampionBanner.textContent = `🏆 CAMPEÃO DA MESA: ${data.championName}! (Último sobrevivente)`;
      } else {
        el.resultChampionBanner.classList.add('hidden');
      }

      if (data.mode === 'palavra_proibida') {
        el.resultWordsGrid.classList.remove('hidden');
        el.resultCivilLabel.textContent = isLives ? '✅ Palavra Correta (Outros -1 ❤️)' : '✅ Palavra Correta (+3 pts)';
        el.resultImpostorLabel.textContent = isLives ? '💣 Palavra Proibida (-1 ❤️)' : '💣 Palavra Proibida (Elimina!)';
        el.resultCivilWord.textContent = data.correctDisplay || '---';
        el.resultImpostorWord.textContent = data.forbiddenDisplay || '---';

        if (data.outcome === 'vitoria') {
          el.resultIcon.textContent = '🏆';
          el.resultTitle.textContent = `${data.actorName} cravou a CORRETA!`;
          el.resultDesc.innerHTML = isLives
            ? `Acertou <strong>"${escapeHtml(data.word)}"</strong> e tirou 1 vida de todos os outros!`
            : `Acertou <strong>"${escapeHtml(data.word)}"</strong> na categoria <strong>${escapeHtml(data.category)}</strong> e levou +3 pts!`;
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-emerald-500/50 space-y-3.5';
        } else if (data.outcome === 'proibida') {
          el.resultIcon.textContent = '💣';
          el.resultTitle.textContent = `${data.actorName} pisou na PROIBIDA!`;
          el.resultDesc.innerHTML = isLives
            ? `Falou <strong>"${escapeHtml(data.word)}"</strong> e perdeu <strong>1 vida (-1 ❤️)</strong>!`
            : `Falou <strong>"${escapeHtml(data.word)}"</strong> e explodiu! Todos os outros ganharam +2 pts!`;
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-rose-500/50 space-y-3.5';
        } else {
          el.resultIcon.textContent = '⏹️';
          el.resultTitle.textContent = 'Rodada Encerrada';
          el.resultDesc.textContent = 'O Host encerrou e revelou as cartas secretas!';
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-violet-500/40 space-y-3.5';
        }
      } else if (data.mode === 'ache_dupla') {
        el.resultWordsGrid.classList.remove('hidden');
        el.resultCivilLabel.textContent = `Cartas & Duplas (${data.universe || ''})`;
        el.resultImpostorLabel.textContent = 'Apertos de Mão Revelados';
        el.resultCivilWord.innerHTML = (data.identities || []).map(x =>
          `<span class="inline-block mr-2 mb-1 px-2 py-0.5 rounded-lg text-xs border ${x.role === 'Impostor' ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'bg-slate-900 border-slate-700 text-slate-100'}">${escapeHtml(x.name)}: <strong>${escapeHtml(x.card)}</strong></span>`
        ).join('');
        el.resultImpostorWord.innerHTML = Object.entries(data.handshakes || {}).map(([a, b]) =>
          `<span class="inline-block mr-2 mb-1 text-xs text-amber-200">${escapeHtml(a)} 🤝 ${escapeHtml(b)}</span>`
        ).join('') || '<span class="text-slate-400 text-xs">Ninguém apertou a mão.</span>';

        if (data.impostorWon) {
          el.resultIcon.textContent = '😈';
          el.resultTitle.textContent = 'Impostor Enganou a Mesa!';
          const tricks = (data.trickedPlayers || []).map(t => `<strong>${escapeHtml(t.victim)}</strong> caiu em <strong>${escapeHtml(t.impostor)}</strong>`).join(', ');
          el.resultDesc.innerHTML = `${tricks}!`;
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-rose-500/50 space-y-3.5';
        } else {
          el.resultIcon.textContent = '🤝';
          el.resultTitle.textContent = 'Duplas Venceram!';
          const pairsTxt = (data.matchedPairs || []).map(mp => `<strong>${mp.players.map(escapeHtml).join(' & ')}</strong> (${escapeHtml(mp.card)})`).join(' • ');
          el.resultDesc.innerHTML = pairsTxt ? `Duplas fechadas: ${pairsTxt}!` : 'Ninguém caiu no Impostor!';
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-emerald-500/50 space-y-3.5';
        }
      } else if (data.isDraftResult) {
        el.resultWordsGrid.classList.add('hidden');
        el.resultIcon.textContent = '🏆';
        if (data.maxVotes === 0) {
          el.resultTitle.textContent = 'Sem votos!';
          el.resultDesc.textContent = 'Ninguém votou no melhor time.';
        } else if (data.isTie) {
          el.resultTitle.textContent = 'Empate de Elencos!';
          el.resultDesc.innerHTML = isLives
            ? `<strong>${data.mostVoted.map(escapeHtml).join(' e ')}</strong> empataram no topo e salvaram as vidas!`
            : `<strong>${data.mostVoted.map(escapeHtml).join(' e ')}</strong> empataram (+${data.pointsAwarded} pts cada)!`;
        } else {
          el.resultTitle.textContent = `Melhor Time: ${data.mostVoted[0]}!`;
          el.resultDesc.innerHTML = isLives
            ? `<strong>${escapeHtml(data.mostVoted[0])}</strong> venceu a votação (${data.maxVotes}v)! Os demais perderam -1 ❤️.`
            : `<strong>${escapeHtml(data.mostVoted[0])}</strong> venceu a votação (${data.maxVotes}v) e levou +${data.pointsAwarded} pts!`;
        }
        el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-amber-400/60 space-y-3.5';
      } else if (data.mode === 'melhor_letra') {
        el.resultWordsGrid.classList.add('hidden');
        el.resultIcon.textContent = '🥇';
        if (data.maxVotes === 0) {
          el.resultTitle.textContent = 'Sem votos!';
          el.resultDesc.textContent = 'Ninguém votou nessa rodada.';
        } else if (data.isTie) {
          el.resultTitle.textContent = 'Empate no Topo!';
          el.resultDesc.innerHTML = isLives
            ? `<strong>${data.mostVoted.map(escapeHtml).join(' e ')}</strong> empataram e salvaram suas vidas!`
            : `<strong>${data.mostVoted.map(escapeHtml).join(' e ')}</strong> empataram com ${data.maxVotes}v (+${data.pointsAwarded} pts cada)!`;
        } else {
          el.resultTitle.textContent = `${data.mostVoted[0]} venceu!`;
          const entry = (data.entries || []).find(e => e.player === data.mostVoted[0]);
          el.resultDesc.innerHTML = isLives
            ? `Melhor resposta com <strong>${escapeHtml(data.letter)}</strong>: <strong>“${escapeHtml(entry ? entry.word : '')}”</strong>! Os outros perderam -1 ❤️.`
            : `Melhor resposta com a letra <strong>${escapeHtml(data.letter)}</strong>: <strong>“${escapeHtml(entry ? entry.word : '')}”</strong> (+${data.pointsAwarded} pts)!`;
        }
        el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-amber-400/60 space-y-3.5';
      } else {
        el.resultWordsGrid.classList.remove('hidden');
        el.resultCivilLabel.textContent = 'Informação dos Civis';
        el.resultImpostorLabel.textContent = 'Informação / Dica do Impostor';
        el.resultCivilWord.textContent = data.civilWord || '---';
        el.resultImpostorWord.textContent = data.impostorWord || '---';

        const impList = Array.isArray(data.impostorNames) && data.impostorNames.length > 0
          ? data.impostorNames
          : (data.impostorName ? [data.impostorName] : []);
        const impPlural = impList.length > 1;
        if (data.wasImpostorCaught) {
          el.resultIcon.textContent = '🏆';
          el.resultTitle.textContent = 'Impostor Descoberto!';
          const targetLabel = data.caughtName || data.impostorName;
          const extraOther = impPlural ? ` (Impostores: ${escapeHtml(impList.join(' e '))})` : '';
          el.resultDesc.innerHTML = isLives
            ? `A maioria pegou <strong>${escapeHtml(targetLabel)}</strong> (${data.maxVotes}v) — perdeu 1 vida!${extraOther}`
            : `A maioria pegou <strong>${escapeHtml(targetLabel)}</strong> com ${data.maxVotes} voto(s)! (+2 pts para quem acertou)${extraOther}`;
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-emerald-500/50 space-y-3.5';
        } else {
          el.resultIcon.textContent = '😈';
          el.resultTitle.textContent = impPlural ? 'Vitória dos Impostores!' : 'Vitória do Impostor!';
          const extra = data.isTie
            ? `Empate no topo (${data.mostVoted.map(escapeHtml).join(', ')}) salvou ${impPlural ? 'os Impostores' : 'o Impostor'}!`
            : data.mostVoted && data.mostVoted.length > 0
              ? `Mais votado foi <strong>${escapeHtml(data.mostVoted.join(', '))}</strong> (${data.maxVotes}v).`
              : 'Ninguém recebeu votos.';
          el.resultDesc.innerHTML = isLives
            ? `${extra} ${impPlural ? 'Os Impostores eram' : 'O Impostor era'} <strong>${escapeHtml(data.impostorName)}</strong>! Civis que erraram perderam -1 ❤️.`
            : `${extra} ${impPlural ? 'Os Impostores eram' : 'O verdadeiro Impostor era'} <strong>${escapeHtml(data.impostorName)}</strong> (+3 pts)!`;
          el.resultCard.className = 'glass-panel p-4 rounded-2xl border-2 border-rose-500/50 space-y-3.5';
        }
      }

      const impSet = new Set(Array.isArray(data.impostorNames) ? data.impostorNames : (data.impostorName ? [data.impostorName] : []));
      const sorted = [...(data.players || [])].sort((a, b) => isLives
        ? ((b.lives ?? maxLives) - (a.lives ?? maxLives))
        : ((b.score || 0) - (a.score || 0)));
      el.resultScoreboard.innerHTML = sorted.map((p, idx) => {
        const deltaPts = (data.scoreDelta && data.scoreDelta[p.name]) || 0;
        const deltaLv = (data.livesDelta && data.livesDelta[p.name]) || 0;
        const lv = p.lives ?? maxLives;
        const isImp = impSet.has(p.name);
        return `
          <div class="flex items-center justify-between text-xs bg-slate-950/80 border border-slate-800/80 px-3 py-2 rounded-xl">
            <span class="font-bold text-slate-100">
              ${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}
              ${escapeHtml(p.name)}
              ${isImp ? '<span class="text-[10px] text-rose-400 font-black ml-1">(IMPOSTOR)</span>' : ''}
              ${isLives && lv === 0 ? '<span class="text-[10px] text-rose-500 font-black ml-1">💀</span>' : ''}
            </span>
            <span class="font-black text-amber-300">
              ${isLives
                ? `${deltaLv < 0 ? `<span class="text-rose-400 mr-1.5">${deltaLv} ❤️</span>` : ''}${'❤️'.repeat(lv)}${'🖤'.repeat(Math.max(0, maxLives - lv))}`
                : `${deltaPts > 0 ? `<span class="text-emerald-400 mr-1.5">+${deltaPts}</span>` : ''}${p.score || 0} pts`}
            </span>
          </div>
        `;
      }).join('');

      el.btnRestart.classList.toggle('hidden', !localPlayer.isHost);
      lucide.createIcons();
    }

    // ==================== LISTENERS SOCKET.IO ====================
    socket.on('sala_atualizada', (updatedRoom) => {
      const wasLobby = !currentRoom || currentRoom.state === 'lobby';
      currentRoom = updatedRoom;
      syncLocalHostFlag();

      voteState = {
        secretVoting: updatedRoom.secretVoting,
        votingRevealed: updatedRoom.votingRevealed,
        votedPlayers: updatedRoom.votedPlayers || [],
        votes: updatedRoom.votes || {}
      };

      if (updatedRoom.state === 'lobby') {
        localPlayer.role = null;
        localPlayer.word = null;
        localPlayer.clue = null;
        localPlayer.extraTag = null;
        myAnswerSent = false;
        window.__mySecretVote = null;
        clearInterval(timerInterval);
        stopLocalTdChrono();
        window.__myHandshake = null;
        el.countdownOverlay.classList.add('hidden');
        updateLobbyUI();
        switchScreen('lobby');
      } else if (updatedRoom.state === 'jogando') {
        if (wasLobby) {
          // Reseta elementos de nova rodada
          cardIsRevealed = false;
          myAnswerSent = false;
          window.__mySecretVote = null;
          window.__myHandshake = null;
          hasDrawnOnce = false;
          crossedLocations.clear();
          stopLocalTdChrono();
          clearCanvasLocal();
          el.inputAnswer.value = '';
          el.cardRevealed.classList.add('hidden');
          el.cardHidden.classList.remove('hidden');
          el.resultCard.classList.add('hidden');
          el.secretImpostorBanner.classList.add('hidden');
          el.btnRestart.classList.add('hidden');
          switchScreen('game');
        }
        updateGameHeaderAndOrder();
        updateLocationListUI();
        updateSecretAnswerUI();
        updateSecretWordUI();
        updateWordQuestionUI();
        updateDrawingUI();
        updateForbiddenUI();
        updateLetterUI();
        updateDuplaUI();
        updateAuctionUI();
        updateMaletaUI();
        updateTimerDraftUI();
        updateVotingUI();
      }
    });

    function applyPrivateStart(data, silent = false) {
      localPlayer.role = data.role;
      localPlayer.word = data.word;
      localPlayer.clue = data.clue;
      localPlayer.extraTag = data.extraTag;
      el.secretImpostorBanner.classList.add('hidden');

      const isBlind = Boolean(data.blindMode);
      const isImpostor = !isBlind && data.role === 'Impostor';
      el.roleBadge.textContent = isBlind
        ? (data.mode === 'palavra_secreta' ? 'PALAVRA SECRETA' : data.mode === 'palavra_pergunta' ? 'PALAVRA + PERGUNTA' : 'PERGUNTA SECRETA')
        : data.role;
      el.roleBadge.className = isBlind
        ? 'px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-violet-500/20 text-violet-200 border border-violet-400/40'
        : isImpostor
          ? 'px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-rose-500/20 text-rose-300 border border-rose-500/40 text-glow-rose'
          : 'px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-glow-emerald';

      if (data.extraTag) {
        el.extraTag.textContent = data.extraTag;
        el.extraTag.classList.remove('hidden');
      } else {
        el.extraTag.classList.add('hidden');
      }

      el.wordLabel.textContent = data.mode === 'pergunta_secreta'
        ? 'Sua Pergunta Secreta'
        : data.mode === 'impostor_desenho'
          ? (isImpostor ? 'Sua Dica para Desenhar' : 'Palavra para Desenhar')
          : data.mode === 'locais_funcoes'
            ? (isImpostor ? 'Sua Missão' : 'Local Secreto')
            : 'Sua Palavra / Local';

      el.secretWord.textContent = data.word || '---';
      el.clueText.textContent = data.clue || '---';
      if (!silent) playTone(440, 0.14, 'triangle', 0.06);
    }

    socket.on('jogo_iniciado', (data) => {
      applyPrivateStart(data, false);
      if (currentRoom) {
        updateGameHeaderAndOrder();
        updateLocationListUI();
        updateSecretAnswerUI();
        updateSecretWordUI();
        updateWordQuestionUI();
        updateDrawingUI();
        updateForbiddenUI();
        updateLetterUI();
        updateDuplaUI();
        updateAuctionUI();
        updateMaletaUI();
        updateTimerDraftUI();
        updateVotingUI();
      }
    });

    socket.on('respostas_reveladas', (data) => {
      playWhistle();
      if (data && data.youAreImpostor) {
        localPlayer.role = 'Impostor';
        el.roleBadge.textContent = 'Impostor';
        el.roleBadge.className = 'px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-rose-500/20 text-rose-300 border border-rose-500/40 text-glow-rose';
        el.secretImpostorQuestion.textContent = `Sua pergunta era: "${data.yourQuestion}". Disfarce e sustente a sua tese!`;
        el.secretImpostorBanner.classList.remove('hidden');
        showToast('🤫 Shhh! Você era o Impostor! Disfarce!', 'error');
      } else {
        if (data && data.mainQuestion) {
          localPlayer.role = 'Civil';
          el.roleBadge.textContent = 'Civil';
          el.roleBadge.className = 'px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-widest bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-glow-emerald';
        }
        el.secretImpostorBanner.classList.add('hidden');
        showToast('Lousas reveladas! Agora sustente a sua tese!', 'info');
      }
    });

    socket.on('desenho_traco_novo', (stroke) => {
      committedStrokes.push(stroke);
      redrawAllStrokes();
    });

    socket.on('desenho_limpo', () => {
      clearCanvasLocal();
    });

    socket.on('proibida_pendente', ({ player, word }) => {
      playTone(460, 0.09, 'triangle', 0.06);
      showToast(`📺 VAR! Avalie "${word}" de ${player}.`, 'info');
    });

    socket.on('proibida_recusada', ({ player, word }) => {
      playWhistle();
      showToast(`❌ VAR anulou "${word}"! ${player}, tente outra!`, 'error');
    });

    socket.on('proibida_jogada', ({ player, word }) => {
      playTone(540, 0.08, 'sine', 0.05);
      showToast(`${player}: "${word}" — ACEITA e SEGURA! ✅`, 'success');
    });

    socket.on('proibida_pulada', ({ player, scoringMode }) => {
      playTone(320, 0.1, 'triangle', 0.05);
      showToast(`⏭️ ${player} pulou a vez (${scoringMode === 'vidas' ? '-1 ❤️' : '-1 pt'})`, 'info');
    });

    socket.on('proibida_resultado', (data) => {
      if (data.outcome === 'vitoria') playBeepCountdown(0);
      else playWhistle();
      renderResultCard({ mode: 'palavra_proibida', ...data });
    });

    socket.on('letra_travada', ({ player, word }) => {
      playTone(680, 0.07, 'triangle', 0.05);
      showToast(`🔒 ${player} travou: "${word}"!`, 'info');
    });

    socket.on('dupla_dica_nova', ({ player, text }) => {
      playTone(540, 0.06, 'sine', 0.04);
      showToast(`💬 ${player}: "${text}"`, 'info');
    });

    socket.on('leilao_vendido', ({ buyer, item, price }) => {
      playBeepCountdown(0);
      showToast(`🔨 ${buyer} levou ${item.name} por R$ ${price}!`, 'success');
    });

    socket.on('maleta_decisao', ({ player, shocked, item }) => {
      playTone(shocked ? 760 : 520, 0.12, 'triangle', 0.07);
      showToast(shocked ? `⚡ ${player} FOI PRO CHOQUE e tirou ${item.name}!` : `✅ ${player} ficou com ${item.name}!`, shocked ? 'info' : 'success');
    });

    socket.on('timer_rodada_revelada', ({ winner, choice, mysteryCard }) => {
      playBeepCountdown(0);
      showToast(`⏱️ ${winner} escolheu ${choice === 'misteriosa' ? `a ? (${mysteryCard.name})` : 'a carta aberta'}!`, 'info');
    });

    socket.on('palavra_dica_nova', ({ round, player, text }) => {
      playTone(560, 0.06, 'sine', 0.04);
      showToast(`Giro ${round} • ${player}: "${text}"`, 'info');
    });

    socket.on('pp_rodada_revelada', ({ roundIdx }) => {
      playWhistle();
      showToast(`Pergunta ${roundIdx + 1} revelada! Analise as respostas!`, 'info');
    });

    socket.on('timer_encerrado', () => {
      playWhistle();
      showToast('⏰ Tempo esgotado! Hora de votar!', 'error');
    });

    socket.on('votos_atualizados', (data) => {
      voteState = data;
      if (!screens.game.classList.contains('hidden')) {
        updateVotingUI();
      }
    });

    socket.on('contagem_votacao', ({ from }) => {
      clearInterval(countdownInterval);
      let n = from || 3;
      el.countdownOverlay.classList.remove('hidden');
      const show = () => {
        el.countdownNumber.textContent = String(n);
        el.countdownNumber.classList.remove('animate-pop');
        void el.countdownNumber.offsetWidth;
        el.countdownNumber.classList.add('animate-pop');
        playBeepCountdown(n);
      };
      show();
      countdownInterval = setInterval(() => {
        n -= 1;
        if (n >= 1) show();
        else {
          clearInterval(countdownInterval);
          playBeepCountdown(0);
        }
      }, 880);
    });

    socket.on('resultado_votacao', (data) => {
      clearInterval(countdownInterval);
      el.countdownOverlay.classList.add('hidden');
      if (data.impostorName && data.impostorName === localPlayer.name) {
        localPlayer.role = 'Impostor';
      }
      voteState = {
        ...voteState,
        votingRevealed: true,
        votes: data.votes || {},
        votedPlayers: Object.keys(data.votes || {})
      };
      updateVotingUI();
      renderResultCard(data);
    });

    socket.on('aviso_sala', ({ message }) => {
      showToast(message, 'error');
    });

    socket.on('carta_usada', ({ mode, key, reset }) => {
      const hist = loadJSON(HISTORY_KEY, {});
      if (reset || !Array.isArray(hist[mode])) hist[mode] = [];
      if (key && !hist[mode].includes(key)) hist[mode].push(key);
      saveJSON(HISTORY_KEY, hist);
    });

    socket.on('custom_decks_atualizados', ({ customDecks }) => {
      if (!customDecks) return;
      hostCustomDecks = customDecks;
      saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
      if (!el.modalDeck.classList.contains('hidden')) {
        renderDeckModal();
      }
    });

    socket.on('expulso_da_sala', ({ message }) => {
      clearActiveSession();
      currentRoom = null;
      switchScreen('welcome');
      showToast(message || 'Você foi removido da sala.', 'error');
    });

    socket.on('disconnect', () => {
      el.connDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
      el.connText.textContent = 'Reconectando...';
      showToast('Conexão pausada — reconectando automaticamente...', 'info');
    });

    socket.on('connect', () => {
      el.connDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
      el.connText.textContent = 'Online';

      // Reconexão automática se havia sessão ativa (bloqueio de tela no celular / F5 dentro de 30s)
      const saved = loadActiveSession();
      if (saved && saved.roomCode && saved.sessionId) {
        socket.emit('reconectar_sala', { roomCode: saved.roomCode, sessionId: saved.sessionId }, (res) => {
          if (!res || !res.success) {
            clearActiveSession();
            if (currentRoom) {
              currentRoom = null;
              switchScreen('welcome');
              showToast('Sua sessão na sala expirou.', 'error');
            }
            return;
          }
          localPlayer.name = res.playerName || saved.playerName;
          currentRoom = res.room;
          syncLocalHostFlag();
          if (res.customDecks) {
            hostCustomDecks = res.customDecks;
            saveJSON(CUSTOM_DECKS_KEY, hostCustomDecks);
          }

          voteState = {
            secretVoting: res.room.secretVoting,
            votingRevealed: res.room.votingRevealed,
            votedPlayers: res.room.votedPlayers || [],
            votes: res.room.votes || {}
          };

          if (res.room.state === 'lobby') {
            updateLobbyUI();
            switchScreen('lobby');
          } else {
            const ps = res.privateState || {};
            if (ps.myVote) window.__mySecretVote = ps.myVote;
            if (ps.myHandshake) window.__myHandshake = ps.myHandshake;
            if (ps.gameStart) applyPrivateStart(ps.gameStart, true);
            if (Array.isArray(ps.strokes)) {
              committedStrokes = ps.strokes;
              pendingStroke = null;
              el.drawConfirmBar.classList.add('hidden');
              redrawAllStrokes();
            }
            switchScreen('game');
            updateGameHeaderAndOrder();
            updateSecretAnswerUI();
            updateSecretWordUI();
            updateWordQuestionUI();
            updateDrawingUI();
            updateForbiddenUI();
            updateLetterUI();
            updateDuplaUI();
            updateAuctionUI();
            updateMaletaUI();
            updateTimerDraftUI();
            updateVotingUI();
            if (ps.answersReveal && ps.answersReveal.youAreImpostor) {
              localPlayer.role = 'Impostor';
              el.secretImpostorQuestion.textContent = `Sua pergunta era: "${ps.answersReveal.yourQuestion}". Disfarce e sustente a sua tese!`;
              el.secretImpostorBanner.classList.remove('hidden');
            }
            if (ps.lastResult) {
              renderResultCard(ps.lastResult);
            }
          }
          showToast(res.scoreRestored
            ? `Bem-vindo de volta! Placar restaurado na sala ${res.room.code}!`
            : `Reconectado à sala ${res.room.code}!`, 'success');
        });
      }
    });

    if (typeof window.initUXControls === 'function') {
      window.initUXControls();
    }
