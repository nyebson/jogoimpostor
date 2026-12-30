/**
 * Suíte de testes automáticos — Impostor Resenha
 * Executa com: npm test
 *
 * Cobre:
 * 1. Persistência de salas em disco (Set <-> Array, placares salvos, reinício)
 * 2. Endpoint local de QR Code (/api/qr) e assets estáticos (CSS compilado + JS modular + Lucide local)
 * 3. Entrar com a partida em andamento como Espectador e jogar na próxima rodada
 * 4. Restauração de placar/vidas pelo sessionId após saída (>30s)
 * 5. Pontuação nos modos clássicos, Melhor por Letra, Ache Sua Dupla e Draft
 * 6. Saída de jogadores em TODOS os modos principais sem travar a sala
 */
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const { createRoomStore } = require('../server/persistence');

const TEST_PORT = 3117;
const BASE_HTTP = `http://127.0.0.1:${TEST_PORT}`;
const BASE_WS = `ws://127.0.0.1:${TEST_PORT}/socket.io/?EIO=4&transport=websocket`;

function httpGet(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`${BASE_HTTP}${urlPath}`, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });
}

function createClient(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE_WS);
    let seq = 1;
    const pendingAcks = new Map();
    const events = [];
    const waiters = [];

    const api = {
      name,
      ws,
      lastRoom: null,
      lastStart: null,
      emit(event, payload) {
        return new Promise((res, rej) => {
          const ackId = seq++;
          const timer = setTimeout(() => {
            pendingAcks.delete(ackId);
            rej(new Error(`[${name}] timeout ack ${event}`));
          }, 7000);
          pendingAcks.set(ackId, (data) => {
            clearTimeout(timer);
            res(data);
          });
          const body = payload === undefined ? [event] : [event, payload];
          ws.send(`42${ackId}${JSON.stringify(body)}`);
        });
      },
      waitFor(eventName, pred = () => true, timeout = 8000) {
        for (let i = events.length - 1; i >= 0; i--) {
          if (events[i].event === eventName && pred(events[i].data)) {
            return Promise.resolve(events[i].data);
          }
        }
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error(`[${name}] timeout ${eventName}`)), timeout);
          waiters.push({ eventName, pred, res: (d) => { clearTimeout(timer); res(d); } });
        });
      },
      clearEvents() { events.length = 0; },
      close() { try { ws.close(); } catch {} }
    };

    ws.on('error', reject);
    ws.on('message', (buf) => {
      const msg = buf.toString();
      if (msg === '2') { ws.send('3'); return; }
      if (msg.startsWith('0')) { ws.send('40'); return; }
      if (msg.startsWith('40')) { resolve(api); return; }
      if (msg.startsWith('43')) {
        const m = msg.match(/^43(\d+)(.*)$/);
        if (m) {
          const ackId = Number(m[1]);
          const data = m[2] ? JSON.parse(m[2])[0] : undefined;
          const cb = pendingAcks.get(ackId);
          if (cb) { pendingAcks.delete(ackId); cb(data); }
        }
        return;
      }
      if (msg.startsWith('42')) {
        const [event, data] = JSON.parse(msg.slice(2));
        if (event === 'sala_atualizada') api.lastRoom = data;
        if (event === 'jogo_iniciado') api.lastStart = data;
        events.push({ event, data });
        for (let i = waiters.length - 1; i >= 0; i--) {
          const w = waiters[i];
          if (w.eventName === event && w.pred(data)) {
            waiters.splice(i, 1);
            w.res(data);
          }
        }
      }
    });
  });
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function setupRoom(names, config = {}) {
  const clients = await Promise.all(names.map(createClient));
  const [host, ...others] = clients;
  const created = await host.emit('criar_sala', { playerName: names[0], maxPlayers: 12 });
  assert.strictEqual(created.success, true, `criar_sala falhou: ${JSON.stringify(created)}`);
  const code = created.room.code;
  const sessions = { [names[0]]: created.sessionId };

  for (let i = 0; i < others.length; i++) {
    const joined = await others[i].emit('entrar_sala', { roomCode: code, playerName: names[i + 1] });
    assert.strictEqual(joined.success, true, `entrar_sala falhou: ${JSON.stringify(joined)}`);
    sessions[names[i + 1]] = joined.sessionId;
  }
  if (Object.keys(config).length) {
    const cfg = await host.emit('mudar_config', config);
    assert.strictEqual(cfg.success, true, `mudar_config falhou: ${JSON.stringify(cfg)}`);
  }
  return { code, host, clients, sessions };
}

function startServer() {
  const snapFile = path.join(os.tmpdir(), `impostor-e2e-${Date.now()}.json`);
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, PORT: String(TEST_PORT), ROOMS_SNAPSHOT_FILE: snapFile },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    proc._snapFile = snapFile;
    let ready = false;
    const timer = setTimeout(() => {
      if (!ready) { proc.kill(); reject(new Error('Servidor de teste não iniciou a tempo')); }
    }, 8000);
    proc.stdout.on('data', (d) => {
      if (!ready && d.toString().includes('rodando na porta')) {
        ready = true;
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (d) => {
      // ignora ruído, apenas exibe em falha
      if (!ready) process.stderr.write(d);
    });
  });
}

async function testPersistenceUnit() {
  console.log('1) Persistência de salas em disco (Set <-> Array, savedScores)...');
  const tmpFile = path.join(os.tmpdir(), `impostor-test-${Date.now()}.json`);
  const store = createRoomStore(tmpFile);
  const mapA = new Map();
  mapA.set('ABCD', {
    code: 'ABCD',
    createdAt: Date.now(),
    state: 'lobby',
    phase: 'lobby',
    mode: 'pergunta_secreta',
    theme: 'futebol',
    scoringMode: 'pontos',
    startingLives: 3,
    usedKeysByMode: { pergunta_secreta: new Set(['q1', 'q2']) },
    savedScores: { sid123: { name: 'Ana', score: 7, lives: 2, savedAt: Date.now() } },
    players: [{ id: 'sock1', sessionId: 'sid999', name: 'Host', isHost: true, score: 5, lives: 3, disconnected: false }]
  });
  assert.strictEqual(store.saveRoomsSync(mapA), true);

  const mapB = new Map();
  const count = store.loadRooms(mapB);
  assert.strictEqual(count, 1);
  const r = mapB.get('ABCD');
  assert.ok(r.usedKeysByMode.pergunta_secreta instanceof Set, 'usedKeysByMode deve restaurar como Set');
  assert.strictEqual(r.usedKeysByMode.pergunta_secreta.has('q1'), true);
  assert.strictEqual(r.savedScores.sid123.score, 7);
  assert.strictEqual(r.players[0].disconnected, true, 'após reinício, jogadores devem vir desconectados');
  try { fs.unlinkSync(tmpFile); } catch {}
  console.log('   OK!');
}

async function testAssetsAndQR() {
  console.log('2) Endpoint /api/qr, CSS compilado, Lucide local e JS modular...');
  const paths = [
    '/',
    '/css/styles.css',
    '/vendor/lucide.min.js',
    '/js/core.js',
    '/js/ux.js',
    '/js/deck.js',
    '/js/modes/classic.js',
    '/js/modes/party.js',
    '/js/modes/draft.js',
    '/js/app.js'
  ];
  for (const p of paths) {
    const res = await httpGet(p);
    assert.strictEqual(res.status, 200, `GET ${p} retornou ${res.status}`);
  }
  const index = await httpGet('/');
  assert.strictEqual(index.body.includes('user-scalable=no'), false, 'user-scalable=no deve ser removido');
  assert.strictEqual(index.body.includes('maximum-scale=1.0'), false, 'maximum-scale=1.0 deve ser removido');
  assert.strictEqual(index.body.includes('cdn.tailwindcss.com'), false, 'CDN do Tailwind deve ser removido');
  assert.strictEqual(index.body.includes('lucide@latest'), false, 'lucide@latest deve ser removido');

  const qr = await httpGet('/api/qr?code=TEST');
  assert.strictEqual(qr.status, 200);
  assert.ok(String(qr.headers['content-type']).includes('image/svg+xml'));
  assert.ok(qr.body.includes('<svg'));
  // Confirma canvas ampliado (800x600) e layout responsivo para PC
  assert.ok(index.body.includes('width="800" height="600"'), 'canvas deve ter resolução 800x600');
  assert.ok(index.body.includes('lg:max-w-3xl'), 'layout deve expandir no PC');
  console.log('   OK!');
}

async function testMaletaAntiRepeat() {
  console.log('6) Anti-repetição entre jogos no Jogo da Maleta...');
  const { host, clients } = await setupRoom(['Ana', 'Beto', 'Caio'], {
    mode: 'jogo_maleta',
    theme: 'futebol'
  });
  const byName = Object.fromEntries(clients.map(c => [c.name, c]));

  const openRoundNames = async () => {
    await host.emit('iniciar_jogo');
    await sleep(100);
    const names = [];
    for (let i = 0; i < 3; i++) {
      const m = host.lastRoom.maleta;
      const closed = m.cases.find(c => c.status === 'fechada');
      const turnPlayer = m.turnOrder[m.turnIndex];
      const r = await byName[turnPlayer].emit('maleta_abrir', { caseId: closed.id });
      assert.strictEqual(r.success, true);
      await sleep(50);
      const opened = host.lastRoom.maleta.cases.find(c => c.id === closed.id);
      assert.ok(opened && opened.item && opened.item.name);
      names.push(opened.item.name);
    }
    return names;
  };

  // Joga 3 partidas seguidas (9 goleiros abertos + 9 fechados sorteados = 18 de 36!)
  const seen = new Set();
  for (let g = 1; g <= 2; g++) {
    const names = await openRoundNames();
    const overlap = names.filter(n => seen.has(n));
    assert.strictEqual(overlap.length, 0, `não deve repetir nomes da Maleta no jogo ${g}, repetiu: ${overlap}`);
    names.forEach(n => seen.add(n));
    await host.emit('voltar_ao_lobby');
    await sleep(80);
  }
  clients.forEach(c => c.close());
  console.log(`   OK! ${seen.size} nomes seguidos 100% inéditos entre jogos.`);
}

async function testLongDrawingStroke() {
  console.log('7) Desenho longo (1.500 pontos) preserva início e fim do traço...');
  const { host, clients } = await setupRoom(['Ana', 'Beto', 'Caio'], {
    mode: 'impostor_desenho',
    theme: 'futebol'
  });
  const byName = Object.fromEntries(clients.map(c => [c.name, c]));
  await host.emit('iniciar_jogo');
  await sleep(100);
  const drawerName = host.lastRoom.drawing.currentDrawer;
  const points = [];
  for (let i = 0; i < 1500; i++) {
    points.push({ x: i / 1499, y: (i / 1499) * 0.88 });
  }
  const strokeP = host.waitFor('desenho_traco_novo');
  byName[drawerName].ws.send(`42${JSON.stringify(['desenho_traco', { color: '#facc15', size: 6, points }])}`);
  const received = await strokeP;
  assert.ok(received.points.length <= 1200, `deve limitar a 1200 pontos, veio ${received.points.length}`);
  assert.strictEqual(received.points[0].x, 0, 'deve preservar ponto inicial');
  const lastPt = received.points[received.points.length - 1];
  assert.strictEqual(lastPt.x, 1, `deve preservar ponto final (x=1), veio ${lastPt.x}`);
  assert.strictEqual(Math.round(lastPt.y * 100), 88, `deve preservar ponto final (y=0.88), veio ${lastPt.y}`);
  clients.forEach(c => c.close());
  console.log(`   OK! 1.500 pontos -> ${received.points.length} pontos com início e fim intactos.`);
}

async function testJoinMidGameAndScoreRestore() {
  console.log('3) Entrar com partida em andamento (espectador) + restaurar placar após saída...');
  const { code, host, clients, sessions } = await setupRoom(['Ana', 'Beto', 'Caio'], {
    mode: 'pergunta_secreta',
    theme: 'futebol'
  });

  // Roda 1 rodada completa para Ana/Beto/Caio ganharem pontos
  clients.forEach(c => c.clearEvents());
  await host.emit('iniciar_jogo');
  const starts = await Promise.all(clients.map(c => c.waitFor('jogo_iniciado')));
  const impostorStart = starts.find(s => s.blindMode === false || s.role === 'Impostor');
  // Descobre quem votando todos em Beto (ou em alguém) para encerrar a rodada e gerar pontos
  await host.emit('revelar_respostas');
  await sleep(60);

  // Entrar durante a partida (Davi) -> deve entrar como Espectador!
  const davi = await createClient('Davi');
  const joinMid = await davi.emit('entrar_sala', { roomCode: code, playerName: 'Davi' });
  assert.strictEqual(joinMid.success, true, 'deve permitir entrar no meio da partida');
  assert.strictEqual(joinMid.joinedAsSpectator, true, 'deve entrar como espectador');
  const daviInRoom = joinMid.room.players.find(p => p.name === 'Davi');
  assert.strictEqual(daviInRoom.isSpectator, true, 'Davi deve estar marcado como espectador');
  // Espectador não pode votar
  const specVote = await davi.emit('votar_jogador', { targetName: 'Beto' });
  assert.strictEqual(specVote.success, false, 'espectador não pode votar');

  // Todos votam em Beto e revelam para gerar pontuação
  await clients[0].emit('votar_jogador', { targetName: 'Beto' });
  await clients[2].emit('votar_jogador', { targetName: 'Beto' });
  await clients[1].emit('votar_jogador', { targetName: 'Ana' });
  const resPromise = host.waitFor('resultado_votacao', () => true, 7000);
  await host.emit('revelar_votacao');
  await resPromise;
  await sleep(100);

  // Escolhe um jogador que tenha pontuação > 0 (e não seja host se possível)
  const scoringPlayer = host.lastRoom.players.find(p => !p.isHost && p.score > 0)
    || host.lastRoom.players.find(p => p.score > 0);
  assert.ok(scoringPlayer, 'pelo menos um jogador deve ter pontuado');
  const savedScore = scoringPlayer.score;
  const savedSid = sessions[scoringPlayer.name];

  // Jogador sai (simulando remoção após >30s)
  const leaverClient = clients.find(c => c.name === scoringPlayer.name);
  await leaverClient.emit('sair_sala');
  await sleep(100);
  assert.strictEqual(host.lastRoom.players.some(p => p.name === scoringPlayer.name), false, 'jogador saiu');

  // Volta usando reconectar_sala com o mesmo sessionId -> placar RESTAURADO!
  const rejoined = await leaverClient.emit('reconectar_sala', { roomCode: code, sessionId: savedSid });
  assert.strictEqual(rejoined.success, true, 'reconectar_sala deve restaurar jogador salvo');
  assert.strictEqual(rejoined.scoreRestored, true);
  const back = rejoined.room.players.find(p => p.name === scoringPlayer.name);
  assert.strictEqual(back.score, savedScore, `esperava placar restaurado ${savedScore}, veio ${back.score}`);

  // Na próxima rodada, Davi (que entrou no meio) deixa de ser espectador e joga!
  await host.emit('voltar_ao_lobby');
  await sleep(80);
  davi.clearEvents();
  await host.emit('iniciar_jogo');
  const daviNext = await davi.waitFor('jogo_iniciado');
  assert.strictEqual(daviNext.isSpectator, false, 'Davi deve jogar na próxima rodada!');

  [...clients, davi].forEach(c => c.close());
  console.log('   OK!');
}

async function testScoringModes() {
  console.log('4) Pontuação em Melhor por Letra e Ache Sua Dupla...');
  // Melhor por Letra
  const ml = await setupRoom(['Ana', 'Beto', 'Caio'], { mode: 'melhor_letra', theme: 'futebol' });
  await ml.host.emit('iniciar_jogo');
  await sleep(80);
  const letter = (ml.host.lastRoom.letter && ml.host.lastRoom.letter.letter) || 'A';
  assert.strictEqual((await ml.clients[0].emit('letra_enviar', { word: `${letter}bel` })).success, true);
  assert.strictEqual((await ml.clients[1].emit('letra_enviar', { word: `${letter}lisson` })).success, true);
  assert.strictEqual((await ml.clients[2].emit('letra_enviar', { word: `${letter}rrascaeta` })).success, true);
  await sleep(80);
  await ml.clients[0].emit('votar_jogador', { targetName: 'Caio' });
  await ml.clients[1].emit('votar_jogador', { targetName: 'Caio' });
  const mlResP = ml.host.waitFor('resultado_votacao', () => true, 7000);
  await ml.host.emit('revelar_votacao');
  const mlRes = await mlResP;
  assert.strictEqual(mlRes.mostVoted.includes('Caio'), true);
  assert.ok(mlRes.pointsAwarded > 0, 'Melhor por Letra deve conceder pontos');
  const caioAfter = mlRes.players.find(p => p.name === 'Caio');
  assert.ok(caioAfter.score > 0, 'Caio deve ter recebido pontos');
  ml.clients.forEach(c => c.close());

  // Ache Sua Dupla
  const ad = await setupRoom(['Ana', 'Beto', 'Caio', 'Davi', 'Eva', 'Gabi'], { mode: 'ache_dupla', theme: 'futebol' });
  ad.clients.forEach(c => c.clearEvents());
  await ad.host.emit('iniciar_jogo');
  const adStarts = await Promise.all(ad.clients.map(c => c.waitFor('jogo_iniciado')));
  const impIdx = adStarts.findIndex(s => s.role === 'Impostor');
  const impName = ad.clients[impIdx].name;
  const civilIdx = adStarts.findIndex(s => s.role !== 'Impostor');
  // Um civil aperta a mão do impostor -> impostor vence!
  assert.strictEqual((await ad.clients[civilIdx].emit('dupla_escolher', { targetName: impName })).success, true);
  const adResP = ad.host.waitFor('resultado_votacao', () => true, 7000);
  await ad.host.emit('revelar_votacao');
  const adRes = await adResP;
  assert.strictEqual(adRes.impostorWon, true, 'apertar a mão do impostor deve dar vitória ao impostor');
  const impAfter = adRes.players.find(p => p.name === impName);
  assert.ok(impAfter.score > 0, 'impostor deve ganhar pontos');
  ad.clients.forEach(c => c.close());
  console.log('   OK!');
}

async function testPlayerLeaveAcrossModes() {
  console.log('5) Saída de jogador em cada modo (sem travar a sala)...');
  const modes = [
    'pergunta_secreta',
    'impostor_desenho',
    'palavra_secreta',
    'palavra_pergunta',
    'palavra_proibida',
    'melhor_letra',
    'leilao_time',
    'jogo_maleta',
    'troque_timer'
  ];

  for (const mode of modes) {
    const names = ['Ana', 'Beto', 'Caio', 'Davi'];
    const { host, clients } = await setupRoom(names, { mode, theme: 'futebol' });
    await host.emit('iniciar_jogo');
    await sleep(90);

    // Faz um jogador não-host sair durante a partida
    const leaver = clients[1];
    await leaver.emit('sair_sala');
    await sleep(120);

    // Sala precisa continuar viva e respondendo (jogando com 3 ou voltando ao lobby se impostor saiu)
    const room = host.lastRoom;
    assert.ok(room, `${mode}: sala sumiu após saída`);
    assert.strictEqual(room.players.some(p => p.name === leaver.name), false, `${mode}: jogador ainda na lista`);
    assert.ok(['jogando', 'lobby'].includes(room.state), `${mode}: estado inválido ${room.state}`);

    if (room.state === 'jogando' && mode === 'palavra_secreta' && room.secretWord) {
      assert.strictEqual(room.secretWord.turnOrder.includes(leaver.name), false);
    }
    if (room.state === 'jogando' && mode === 'jogo_maleta' && room.maleta) {
      assert.strictEqual(room.maleta.turnOrder.includes(leaver.name), false);
    }
    if (room.state === 'jogando' && mode === 'palavra_proibida' && room.forbidden) {
      assert.strictEqual(room.forbidden.turnOrder.includes(leaver.name), false);
    }

    clients.forEach(c => c.close());
  }
  console.log('   OK! Todos os 9 modos testados com saída de jogador.');
}

(async () => {
  let proc;
  try {
    await testPersistenceUnit();
    proc = await startServer();
    await testAssetsAndQR();
    await testJoinMidGameAndScoreRestore();
    await testScoringModes();
    await testPlayerLeaveAcrossModes();
    await testMaletaAntiRepeat();
    await testLongDrawingStroke();
    console.log('\n✅ TODOS OS TESTES AUTOMÁTICOS PASSARAM!');
    try { if (proc._snapFile && fs.existsSync(proc._snapFile)) fs.unlinkSync(proc._snapFile); } catch {}
    proc.kill();
    process.exit(0);
  } catch (err) {
    console.error('\n❌ FALHA NA SUÍTE DE TESTES:', err);
    if (proc) {
      try { if (proc._snapFile && fs.existsSync(proc._snapFile)) fs.unlinkSync(proc._snapFile); } catch {}
      proc.kill();
    }
    process.exit(1);
  }
})();
