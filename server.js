const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Servir arquivos estáticos da pasta public
app.use(express.static(path.join(__dirname, 'public')));

// Rota padrão para servir a SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Banco de dados em memória para as salas
const rooms = new Map();

// 1. MODO: Palavra Secreta (Diferença Sutil)
const WORD_PAIRS = [
  { civil: 'Avião', impostor: 'Helicóptero' },
  { civil: 'Cachorro', impostor: 'Gato' },
  { civil: 'Maçã', impostor: 'Pera' },
  { civil: 'Futebol', impostor: 'Basquete' },
  { civil: 'Praia', impostor: 'Piscina' },
  { civil: 'Livro', impostor: 'Caderno' },
  { civil: 'Café', impostor: 'Chá' },
  { civil: 'Carro', impostor: 'Moto' },
  { civil: 'Sol', impostor: 'Lua' },
  { civil: 'Chuva', impostor: 'Neve' },
  { civil: 'Pizza', impostor: 'Hambúrguer' },
  { civil: 'Computador', impostor: 'Celular' },
  { civil: 'Cinema', impostor: 'Teatro' },
  { civil: 'Ouro', impostor: 'Prata' },
  { civil: 'Cerveja', impostor: 'Vinho' },
  { civil: 'Leão', impostor: 'Tigre' },
  { civil: 'Guitarra', impostor: 'Violão' },
  { civil: 'Médico', impostor: 'Enfermeiro' },
  { civil: 'Escola', impostor: 'Faculdade' },
  { civil: 'Supermercado', impostor: 'Shopping' }
];

// 2. MODO: Locais & Funções
const LOCATIONS_DB = [
  { location: 'Hospital', roles: ['Médico', 'Enfermeiro', 'Paciente', 'Cirurgião', 'Diretor'] },
  { location: 'Aeroporto', roles: ['Piloto', 'Comissário', 'Passageiro', 'Segurança', 'Controlador de Voo'] },
  { location: 'Escola', roles: ['Professor', 'Diretor', 'Aluno', 'Zelador', 'Bibliotecário'] },
  { location: 'Restaurante', roles: ['Chef', 'Garçom', 'Cliente', 'Gerente', 'Lava-pratos'] },
  { location: 'Delegacia', roles: ['Delegado', 'Investigador', 'Policial', 'Prisioneiro', 'Escrivão'] },
  { location: 'Cinema', roles: ['Pipoqueiro', 'Espectador', 'Projetista', 'Faxineiro', 'Gerente'] },
  { location: 'Espaço', roles: ['Comandante', 'Astronauta', 'Cientista', 'Turista', 'Médico de Voo'] },
  { location: 'Academia', roles: ['Instrutor', 'Aluno', 'Recepcionista', 'Personal Trainer', 'Nutricionista'] },
  { location: 'Circo', roles: ['Palhaço', 'Mágico', 'Trapezista', 'Espectador', 'Domador'] },
  { location: 'Navio Pirata', roles: ['Capitão', 'Imediato', 'Marinheiro', 'Cozinheiro', 'Prisioneiro'] }
];

// 3. MODO: Categoria + Item
const CATEGORIES_DB = [
  { category: 'Frutas', item: 'Banana' },
  { category: 'Frutas', item: 'Morango' },
  { category: 'Animais', item: 'Leão' },
  { category: 'Animais', item: 'Elefante' },
  { category: 'Países', item: 'Brasil' },
  { category: 'Países', item: 'Japão' },
  { category: 'Esportes', item: 'Futebol' },
  { category: 'Esportes', item: 'Tênis' },
  { category: 'Comidas', item: 'Pizza' },
  { category: 'Comidas', item: 'Hambúrguer' },
  { category: 'Super-heróis', item: 'Batman' },
  { category: 'Super-heróis', item: 'Homem-Aranha' },
  { category: 'Instrumentos Musicais', item: 'Violão' },
  { category: 'Instrumentos Musicais', item: 'Bateria' },
  { category: 'Profissões', item: 'Médico' },
  { category: 'Profissões', item: 'Bombeiro' }
];

// 4. MODO: Filmes & Séries
const MOVIES_DB = [
  { title: 'Batman: O Cavaleiro das Trevas', genre: 'Ação / Policial', year: '2008' },
  { title: 'Titanic', genre: 'Drama / Romance', year: '1997' },
  { title: 'Stranger Things', genre: 'Ficção Científica / Suspense', year: '2016' },
  { title: 'Coringa', genre: 'Drama / Suspense', year: '2019' },
  { title: 'Vingadores: Ultimato', genre: 'Ação / Ficção Científica', year: '2019' },
  { title: 'La Casa de Papel', genre: 'Ação / Suspense', year: '2017' },
  { title: 'Breaking Bad', genre: 'Drama / Policial', year: '2008' },
  { title: 'Harry Potter e a Pedra Filosofal', genre: 'Fantasia / Aventura', year: '2001' },
  { title: 'Interestelar', genre: 'Ficção Científica / Aventura', year: '2014' },
  { title: 'Round 6', genre: 'Drama / Suspense', year: '2021' },
  { title: 'Toy Story', genre: 'Animação / Aventura', year: '1995' },
  { title: 'O Rei Leão', genre: 'Animação / Drama', year: '1994' },
  { title: 'Matrix', genre: 'Ficção Científica / Ação', year: '1999' },
  { title: 'Star Wars: Uma Nova Esperança', genre: 'Ficção Científica / Aventura', year: '1977' }
];

// Helper para gerar um código de sala alfanumérico único de 4 caracteres
function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(code));
  return code;
}

// Helper para encontrar em qual sala um socket está
function findRoomBySocketId(socketId) {
  for (const [code, room] of rooms.entries()) {
    const player = room.players.find(p => p.id === socketId);
    if (player) return { room, player };
  }
  return { room: null, player: null };
}

io.on('connection', (socket) => {
  console.log(`[CONEXÃO] Novo socket conectado: ${socket.id}`);

  // 1. Evento: criar_sala
  socket.on('criar_sala', (playerName, callback) => {
    try {
      if (!playerName || playerName.trim() === '') {
        return callback({ success: false, error: 'Nome do jogador é obrigatório.' });
      }

      const roomCode = generateRoomCode();
      const newRoom = {
        code: roomCode,
        state: 'lobby', // 'lobby' | 'jogando'
        mode: 'palavra_secreta', // 'palavra_secreta' | 'locais_funcoes' | 'categoria_item' | 'filmes_series'
        wordPair: null,
        votes: {},
        votingRevealed: false,
        players: [
          {
            id: socket.id,
            name: playerName.trim(),
            isHost: true,
            role: null,
            word: null,
            clue: null
          }
        ]
      };

      rooms.set(roomCode, newRoom);
      socket.join(roomCode);

      console.log(`[CRIAR] Sala ${roomCode} criada pelo Host: ${playerName} (${socket.id})`);
      
      // Retorna sucesso e os dados públicos da sala
      callback({
        success: true,
        room: {
          code: newRoom.code,
          state: newRoom.state,
          mode: newRoom.mode,
          players: newRoom.players.map(p => ({ name: p.name, isHost: p.isHost }))
        }
      });
    } catch (err) {
      console.error('[ERRO criar_sala]', err);
      callback({ success: false, error: 'Erro interno ao criar sala.' });
    }
  });

  // 2. Evento: entrar_sala
  socket.on('entrar_sala', ({ roomCode, playerName }, callback) => {
    try {
      if (!roomCode || !playerName) {
        return callback({ success: false, error: 'Código da sala e nome são obrigatórios.' });
      }

      const formattedCode = roomCode.trim().toUpperCase();
      const room = rooms.get(formattedCode);

      if (!room) {
        return callback({ success: false, error: 'Sala não encontrada.' });
      }

      if (room.state !== 'lobby') {
        return callback({ success: false, error: 'O jogo já iniciou nesta sala.' });
      }

      if (room.players.some(p => p.name.toLowerCase() === playerName.trim().toLowerCase())) {
        return callback({ success: false, error: 'Já existe um jogador com este nome na sala.' });
      }

      const newPlayer = {
        id: socket.id,
        name: playerName.trim(),
        isHost: false,
        role: null,
        word: null,
        clue: null
      };

      room.players.push(newPlayer);
      socket.join(formattedCode);

      console.log(`[ENTRAR] Jogador ${playerName} (${socket.id}) entrou na sala ${formattedCode}`);

      // Callback de sucesso para quem entrou
      callback({
        success: true,
        room: {
          code: room.code,
          state: room.state,
          mode: room.mode,
          players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
        }
      });

      // Notifica todos na sala que a lista de jogadores atualizou
      io.to(formattedCode).emit('sala_atualizada', {
        code: room.code,
        state: room.state,
        mode: room.mode,
        players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
      });

    } catch (err) {
      console.error('[ERRO entrar_sala]', err);
      callback({ success: false, error: 'Erro interno ao entrar na sala.' });
    }
  });

  // Evento: mudar_modo (Alteração de modo pelo Host)
  socket.on('mudar_modo', (newMode, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) {
        return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      }
      if (!player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode alterar o modo de jogo.' });
      }
      if (room.state !== 'lobby') {
        return callback({ success: false, error: 'Não é possível alterar o modo com o jogo em andamento.' });
      }

      const validModes = ['palavra_secreta', 'locais_funcoes', 'categoria_item', 'filmes_series'];
      if (!validModes.includes(newMode)) {
        return callback({ success: false, error: 'Modo de jogo inválido.' });
      }

      room.mode = newMode;
      console.log(`[MODO] Sala ${room.code} alterada para: ${newMode}`);

      io.to(room.code).emit('sala_atualizada', {
        code: room.code,
        state: room.state,
        mode: room.mode,
        players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
      });

      callback({ success: true });
    } catch (err) {
      console.error('[ERRO mudar_modo]', err);
      callback({ success: false, error: 'Erro interno ao alterar o modo.' });
    }
  });

  // 3. Evento: iniciar_jogo
  socket.on('iniciar_jogo', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);

      if (!room) {
        return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      }

      if (!player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode iniciar o jogo.' });
      }

      if (room.players.length < 3) {
        return callback({ success: false, error: 'São necessários pelo menos 3 jogadores para iniciar.' });
      }

      if (room.state !== 'lobby') {
        return callback({ success: false, error: 'O jogo já está em andamento.' });
      }

      const impostorIndex = Math.floor(Math.random() * room.players.length);

      // Distribuição assimétrica com dicas (Impostor sempre recebe uma dica útil)
      if (room.mode === 'palavra_secreta') {
        const randomPair = WORD_PAIRS[Math.floor(Math.random() * WORD_PAIRS.length)];
        room.wordPair = randomPair;

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = randomPair.impostor;
            p.clue = 'Você é o Impostor! Sua palavra é parecida com a dos Civis (é uma dica da categoria).';
          } else {
            p.role = 'Civil';
            p.word = randomPair.civil;
            p.clue = 'Você é um Civil. Tente descrever a palavra sem revelar.';
          }
        });
      } 
      else if (room.mode === 'locais_funcoes') {
        const randomLoc = LOCATIONS_DB[Math.floor(Math.random() * LOCATIONS_DB.length)];
        const shuffledRoles = [...randomLoc.roles].sort(() => Math.random() - 0.5);

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = randomLoc.location;
            p.clue = `Você é o Impostor! Dica: Você sabe o local (${randomLoc.location}), mas não a função dos outros. Finja ser alguém lá!`;
          } else {
            const role = shuffledRoles[idx % shuffledRoles.length];
            p.role = role;
            p.word = randomLoc.location;
            p.clue = `Local: ${randomLoc.location} | Sua Função: ${role}. Dê dicas sobre sua função!`;
          }
        });
        room.wordPair = { civil: randomLoc.location, impostor: `${randomLoc.location} (Sem Função)` };
      } 
      else if (room.mode === 'categoria_item') {
        const randomCat = CATEGORIES_DB[Math.floor(Math.random() * CATEGORIES_DB.length)];

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = randomCat.category;
            p.clue = `Você é o Impostor! Dica: Você sabe apenas a categoria (${randomCat.category}), mas não o item. Tente descobri-lo!`;
          } else {
            p.role = 'Civil';
            p.word = randomCat.item;
            p.clue = `Categoria: ${randomCat.category} | Item: ${randomCat.item}.`;
          }
        });
        room.wordPair = { civil: randomCat.item, impostor: randomCat.category };
      } 
      else if (room.mode === 'filmes_series') {
        const randomMovie = MOVIES_DB[Math.floor(Math.random() * MOVIES_DB.length)];

        room.players.forEach((p, idx) => {
          if (idx === impostorIndex) {
            p.role = 'Impostor';
            p.word = `Gênero: ${randomMovie.genre} (${randomMovie.year})`;
            p.clue = `Você é o Impostor! Dica: Você sabe o Gênero (${randomMovie.genre}) e o Ano (${randomMovie.year}), mas não o título!`;
          } else {
            p.role = 'Civil';
            p.word = randomMovie.title;
            p.clue = `Filme/Série: ${randomMovie.title} | Gênero: ${randomMovie.genre} | Ano: ${randomMovie.year}.`;
          }
        });
        room.wordPair = { civil: randomMovie.title, impostor: `Gênero: ${randomMovie.genre} (${randomMovie.year})` };
      }

      // Atualiza o estado da sala
      room.state = 'jogando';
      room.votes = {};
      room.votingRevealed = false;

      console.log(`[JOGO_INICIADO] Sala ${room.code} (${room.mode}) iniciou. Impostor: ${room.players[impostorIndex].name}.`);

      // Envia as informações privadas para cada jogador individualmente
      room.players.forEach((p) => {
        io.to(p.id).emit('jogo_iniciado', {
          role: p.role,
          word: p.word,
          clue: p.clue
        });
      });

      // Notifica a sala inteira que o estado geral mudou para "jogando"
      io.to(room.code).emit('sala_atualizada', {
        code: room.code,
        state: room.state,
        mode: room.mode,
        players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
      });

      callback({ success: true });

    } catch (err) {
      console.error('[ERRO iniciar_jogo]', err);
      callback({ success: false, error: 'Erro interno ao iniciar o jogo.' });
    }
  });

  // 4. Evento: voltar_ao_lobby (Para permitir jogar novas rodadas)
  socket.on('voltar_ao_lobby', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);

      if (!room) {
        return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      }

      if (!player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode reiniciar a partida.' });
      }

      // Reseta estado, papéis e palavras
      room.state = 'lobby';
      room.wordPair = null;
      room.votes = {};
      room.votingRevealed = false;
      room.players.forEach(p => {
        p.role = null;
        p.word = null;
        p.clue = null;
      });

      console.log(`[REINICIAR] Sala ${room.code} voltou ao lobby.`);

      // Notifica todos para voltarem ao estado de lobby
      io.to(room.code).emit('sala_atualizada', {
        code: room.code,
        state: room.state,
        mode: room.mode,
        players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
      });

      callback({ success: true });

    } catch (err) {
      console.error('[ERRO voltar_ao_lobby]', err);
      callback({ success: false, error: 'Erro interno ao voltar ao lobby.' });
    }
  });

  // Evento: votar_jogador
  socket.on('votar_jogador', ({ targetName }, callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) {
        return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      }
      if (room.state !== 'jogando') {
        return callback({ success: false, error: 'O jogo não está em andamento.' });
      }
      if (room.votingRevealed) {
        return callback({ success: false, error: 'A votação já foi encerrada.' });
      }

      if (!targetName) {
        delete room.votes[player.name];
      } else {
        const targetExists = room.players.some(p => p.name === targetName);
        if (!targetExists) {
          return callback({ success: false, error: 'Jogador votado não encontrado.' });
        }
        room.votes[player.name] = targetName;
      }

      console.log(`[VOTO] Sala ${room.code}: ${player.name} votou em ${targetName || 'Ninguém'}`);

      io.to(room.code).emit('votos_atualizados', {
        votes: room.votes
      });

      callback({ success: true });
    } catch (err) {
      console.error('[ERRO votar_jogador]', err);
      callback({ success: false, error: 'Erro ao registrar voto.' });
    }
  });

  // Evento: revelar_votacao
  socket.on('revelar_votacao', (callback) => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);
      if (!room) {
        return callback({ success: false, error: 'Você não está em nenhuma sala.' });
      }
      if (!player.isHost) {
        return callback({ success: false, error: 'Apenas o host pode encerrar a votação.' });
      }
      if (room.state !== 'jogando') {
        return callback({ success: false, error: 'O jogo não está em andamento.' });
      }

      room.votingRevealed = true;

      // Inicializa contagem de votos
      const voteCounts = {};
      room.players.forEach(p => {
        voteCounts[p.name] = 0;
      });

      // Soma os votos
      Object.values(room.votes).forEach(targetName => {
        if (voteCounts[targetName] !== undefined) {
          voteCounts[targetName]++;
        }
      });

      // Acha quem foi o mais votado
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

      const impostor = room.players.find(p => p.role === 'Impostor');
      const impostorName = impostor ? impostor.name : '';
      
      let impostorWordToShow = '';
      let civilWordToShow = '';

      if (room.mode === 'palavra_secreta') {
        impostorWordToShow = room.wordPair ? room.wordPair.impostor : '';
        civilWordToShow = room.wordPair ? room.wordPair.civil : '';
      } else if (room.mode === 'locais_funcoes') {
        impostorWordToShow = 'Sabia apenas o Local';
        civilWordToShow = room.wordPair ? room.wordPair.civil : '';
      } else if (room.mode === 'categoria_item') {
        impostorWordToShow = `Sabia apenas a Categoria: ${room.wordPair ? room.wordPair.impostor : ''}`;
        civilWordToShow = room.wordPair ? room.wordPair.civil : '';
      } else if (room.mode === 'filmes_series') {
        impostorWordToShow = `Sabia apenas Gênero/Ano: ${room.wordPair ? room.wordPair.impostor : ''}`;
        civilWordToShow = room.wordPair ? room.wordPair.civil : '';
      }

      const wasImpostorCaught = mostVotedPlayers.includes(impostorName);

      const result = {
        votes: room.votes,
        mostVoted: mostVotedPlayers,
        maxVotes: maxVotes,
        impostorName: impostorName,
        impostorWord: impostorWordToShow,
        civilWord: civilWordToShow,
        wasImpostorCaught: wasImpostorCaught
      };

      console.log(`[VOTACAO_REVELADA] Sala ${room.code}: Impostor = ${impostorName}. Mais votados = ${mostVotedPlayers.join(', ')}. Pego? ${wasImpostorCaught}`);

      io.to(room.code).emit('resultado_votacao', result);
      callback({ success: true });
    } catch (err) {
      console.error('[ERRO revelar_votacao]', err);
      callback({ success: false, error: 'Erro ao revelar votação.' });
    }
  });

  // 5. Evento: disconnect
  socket.on('disconnect', () => {
    try {
      const { room, player } = findRoomBySocketId(socket.id);

      if (room && player) {
        console.log(`[DESCONEXÃO] Jogador ${player.name} (${socket.id}) saiu da sala ${room.code}`);

        // Remove o jogador
        room.players = room.players.filter(p => p.id !== socket.id);

        // Limpa os votos relacionados a esse jogador
        if (room.votes) {
          delete room.votes[player.name];
          for (const [voter, target] of Object.entries(room.votes)) {
            if (target === player.name) {
              delete room.votes[voter];
            }
          }
          io.to(room.code).emit('votos_atualizados', { votes: room.votes });
        }

        if (room.players.length === 0) {
          rooms.delete(room.code);
          console.log(`[SALA] Sala ${room.code} removida da memória por ficar vazia.`);
        } else {
          // Se quem saiu era o host, promove o próximo jogador
          if (player.isHost) {
            room.players[0].isHost = true;
            console.log(`[HOST] Nova liderança atribuída para: ${room.players[0].name} na sala ${room.code}`);
          }

          if (room.state === 'jogando' && room.players.length < 3) {
            room.state = 'lobby';
            room.wordPair = null;
            room.votes = {};
            room.votingRevealed = false;
            room.players.forEach(p => {
              p.role = null;
              p.word = null;
              p.clue = null;
            });
            console.log(`[SALA] Sala ${room.code} retornou ao lobby por falta de jogadores suficientes.`);
          }

          // Notifica os jogadores restantes sobre a atualização da sala
          io.to(room.code).emit('sala_atualizada', {
            code: room.code,
            state: room.state,
            mode: room.mode,
            players: room.players.map(p => ({ name: p.name, isHost: p.isHost }))
          });
        }
      }
    } catch (err) {
      console.error('[ERRO disconnect]', err);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` Servidor rodando na porta ${PORT}`);
  console.log(` Acesse localmente em http://localhost:${PORT}`);
  console.log(`===================================================`);
});
