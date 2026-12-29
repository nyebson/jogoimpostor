// ==================== UX: WAKE LOCK, QR CODE & AUTO-CONVITE ====================
(function () {
  let wakeLockSentinel = null;
  let wakeLockDesired = false;

  async function requestWakeLock() {
    wakeLockDesired = true;
    if (!('wakeLock' in navigator)) return;
    if (wakeLockSentinel && !wakeLockSentinel.released) return;
    if (document.visibilityState !== 'visible') return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      // Alguns navegadores bloqueiam em economia de bateria ou sem gesto do usuário
    }
  }

  async function releaseWakeLock() {
    wakeLockDesired = false;
    if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch {}
      wakeLockSentinel = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wakeLockDesired) {
      requestWakeLock();
    }
  });

  // Mantém a tela acesa enquanto o usuário está no lobby ou jogando
  window.syncWakeLockForScreen = function (screenName) {
    if (screenName === 'game' || screenName === 'lobby') {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }
  };

  // Atualiza QR Code no lobby com link direto ?sala=XXXX (gerado localmente em /api/qr)
  window.updateLobbyQRCode = function (roomCode) {
    const img = document.getElementById('lobby-qr-img');
    const urlLabel = document.getElementById('lobby-invite-url');
    if (!img || !roomCode) return;
    const expectedSrc = `/api/qr?code=${encodeURIComponent(roomCode)}`;
    if (img.getAttribute('src') !== expectedSrc) {
      img.setAttribute('src', expectedSrc);
    }
    if (urlLabel) {
      urlLabel.textContent = `${window.location.origin}/?sala=${roomCode}`;
    }
  };

  window.initUXControls = function () {
    // 1. Preenche código da sala automaticamente quando entra via QR Code / link (?sala=XXXX)
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = (params.get('sala') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const inputCode = document.getElementById('input-room-code');
      if (roomParam && inputCode) {
        inputCode.value = roomParam;
        inputCode.classList.add('border-amber-400');
        const nick = document.getElementById('input-nickname');
        if (nick) setTimeout(() => nick.focus(), 150);
      }
    } catch {}

    // 2. Toggle QR Code no lobby
    const btnToggleQR = document.getElementById('btn-toggle-qr');
    const qrBox = document.getElementById('lobby-qr-box');
    const btnCopyLink = document.getElementById('btn-copy-invite-link');
    if (btnToggleQR && qrBox) {
      btnToggleQR.addEventListener('click', () => {
        qrBox.classList.toggle('hidden');
        if (!qrBox.classList.contains('hidden') && window.currentRoom && window.currentRoom.code) {
          window.updateLobbyQRCode(window.currentRoom.code);
        }
      });
    }
    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', () => {
        const code = document.getElementById('lobby-room-code')?.textContent?.trim();
        if (!code || code === '----') return;
        const url = `${window.location.origin}/?sala=${code}`;
        navigator.clipboard?.writeText(url).then(() => {
          if (typeof showToast === 'function') showToast('Link de convite copiado!', 'success');
        }).catch(() => {
          if (typeof showToast === 'function') showToast(`Link: ${url}`, 'info');
        });
      });
    }
  };
})();
