// Banco de conteúdo do Impostor Resenha
// Foco principal em Futebol, com excelente acervo Geral para jogar no modo Misto ou Geral.

// 1. MODO: Pergunta Secreta (Diferença Sutil & Polaridade Oposta)
// Inspirado no formato mais jogado do Sport Resenha:
// Todos os inocentes respondem `civil`; o Impostor recebe `impostor` (parecida ou oposta)
// + `hint` (dica curta para o Impostor não ficar no escuro) + `distractors` (para o chute final se for pego).
const SECRET_QUESTIONS = [
  // ==================== FUTEBOL — DIFERENÇA SUTIL ====================
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Zagueiros',
    civil: 'Qual o melhor zagueiro que você já viu jogar?',
    impostor: 'Qual o melhor zagueiro brasileiro dos últimos 15 anos?',
    hint: 'A conversa envolve zagueiros marcantes (pode aparecer brasileiro ou estrangeiro).',
    distractors: [
      'Qual o zagueiro mais violento da história?',
      'Qual o melhor zagueiro da atualidade?',
      'Qual zagueiro você escolheria para seu time?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Estádios',
    civil: 'Qual o estádio mais bonito ou icônico do Brasil?',
    impostor: 'Qual o maior estádio que você conhece no Brasil?',
    hint: 'Todo mundo vai citar um estádio brasileiro.',
    distractors: [
      'Qual o pior estádio da Série A?',
      'Qual estádio tem a torcida mais barulhenta?',
      'Qual estádio você mais sonha em visitar?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Estádios',
    civil: 'Qual o pior estádio em que você já viu um jogo?',
    impostor: 'Qual o menor estádio que você já conhece?',
    hint: 'A resposta é o nome de um estádio de futebol.',
    distractors: [
      'Qual estádio tem o pior gramado do Brasil?',
      'Qual estádio tem a atmosfera mais fria?',
      'Qual estádio deu mais azar ao seu time?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Goleiros',
    civil: 'Qual o melhor goleiro da história da Seleção Brasileira?',
    impostor: 'Qual o melhor goleiro em atividade no Brasil?',
    hint: 'Todo mundo vai responder com o nome de um goleiro.',
    distractors: [
      'Qual goleiro mais falhou em jogo grande?',
      'Qual goleiro mais difícil de fazer gol de pênalti?',
      'Qual o maior goleiro estrangeiro da história?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Técnicos',
    civil: 'Qual o melhor técnico em atividade no mundo?',
    impostor: 'Qual o melhor técnico da história da Champions League?',
    hint: 'O tema envolve treinadores de alto nível.',
    distractors: [
      'Qual o técnico mais superestimado do futebol?',
      'Qual técnico você queria na Seleção Brasileira?',
      'Qual o técnico mais retranqueiro que existe?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Atacantes',
    civil: 'Qual o melhor camisa 9 que você já viu jogar?',
    impostor: 'Qual o maior artilheiro que seu time já teve?',
    hint: 'Todo mundo vai citar um atacante / centroavante.',
    distractors: [
      'Qual o atacante mais pipoqueiro em finais?',
      'Qual o atacante mais rápido da história?',
      'Qual o melhor atacante sul-americano da década?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Clubes',
    civil: 'Qual o maior clube brasileiro fora do eixo Rio–SP?',
    impostor: 'Qual o clube mais simpático do Brasil (fora o seu)?',
    hint: 'A resposta é um clube brasileiro.',
    distractors: [
      'Qual o maior rival do seu time?',
      'Qual clube brasileiro tem a camisa mais bonita?',
      'Qual clube grande mais caiu de rendimento?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Jogos Históricos',
    civil: 'Qual foi o maior jogo de futebol que você já assistiu?',
    impostor: 'Qual foi a maior virada da história do futebol?',
    hint: 'Vão citar uma partida marcante ou confronto famoso.',
    distractors: [
      'Qual a final mais chata que você já viu?',
      'Qual o jogo que mais te deu raiva na vida?',
      'Qual jogo de Copa do Mundo mais te emocionou?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Dribladores',
    civil: 'Qual o jogador mais habilidoso (drible) que você já viu?',
    impostor: 'Qual o jogador brasileiro mais divertido de ver jogar?',
    hint: 'Todo mundo vai citar um craque de drible / plástica.',
    distractors: [
      'Qual o jogador mais fominha que você conhece?',
      'Qual jogador tem o chute mais forte?',
      'Qual o melhor batedor de falta da história?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Camisas',
    civil: 'Qual clube europeu tem o uniforme mais bonito?',
    impostor: 'Qual o clube europeu mais rico/badalado hoje?',
    hint: 'Todo mundo vai citar um time da Europa.',
    distractors: [
      'Qual o clube europeu mais chato de torcer?',
      'Qual clube da Europa tem a melhor base?',
      'Qual clube europeu mais contrata brasileiros?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Meias',
    civil: 'Qual o melhor batedor de falta que você já viu?',
    impostor: 'Qual o melhor cobrador de pênalti da história?',
    hint: 'A conversa envolve especialistas em bola parada.',
    distractors: [
      'Qual o meia com melhor passe da história?',
      'Qual o melhor volante que você já viu?',
      'Qual jogador bate mais forte de fora da área?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'sutil',
    topic: 'Seleções',
    civil: 'Qual seleção mais forte que NÃO ganhou a Copa do Mundo?',
    impostor: 'Qual a maior zebra recente em Copas do Mundo?',
    hint: 'Todo mundo vai responder com o nome de uma seleção.',
    distractors: [
      'Qual a melhor seleção de todos os tempos?',
      'Qual seleção mais decepciona em Copa?',
      'Qual seleção vai ganhar a próxima Copa?'
    ]
  },

  // ==================== FUTEBOL — POLARIDADE OPOSTA ====================
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Promessas',
    civil: 'Qual o jogador mais promissor do futebol mundial hoje?',
    impostor: 'Qual promessa do futebol você acha que vai flopar?',
    hint: '⚠️ Armadilha oposta! Sua resposta vai parecer elogiável — sustente a tese!',
    distractors: [
      'Qual jovem já merece ganhar a Bola de Ouro?',
      'Qual o melhor sub-20 do futebol brasileiro?',
      'Qual jogador você contrataria para os próximos 10 anos?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Craques',
    civil: 'Qual jogador você mais respeita mesmo sendo rival?',
    impostor: 'Qual jogador famoso você acha mais superestimado?',
    hint: '⚠️ Polaridade oposta! Todos vão citar nomes gigantes do futebol.',
    distractors: [
      'Qual o jogador mais completo que já jogou?',
      'Qual craque merecia ter ganhado uma Copa?',
      'Qual o melhor jogador que nunca ganhou Bola de Ouro?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Clubes',
    civil: 'Qual clube brasileiro está mais forte para a temporada?',
    impostor: 'Qual clube brasileiro tem mais chance de decepcionar este ano?',
    hint: '⚠️ Polaridade oposta! Você vai citar um time grande do Brasil.',
    distractors: [
      'Qual clube brasileiro tem o melhor elenco da história?',
      'Qual clube brasileiro tem a melhor base do país?',
      'Qual clube brasileiro você acha mais difícil de bater fora de casa?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Treinadores',
    civil: 'Qual técnico brasileiro merecia uma chance na Seleção?',
    impostor: 'Qual técnico você NUNCA aceitaria no seu time?',
    hint: '⚠️ Polaridade oposta! A resposta é um treinador conhecido no Brasil.',
    distractors: [
      'Qual o técnico mais vencedor da história do Brasil?',
      'Qual técnico revela mais garotos da base?',
      'Qual técnico mais marca época no futebol brasileiro?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Bola de Ouro',
    civil: 'Qual craque merecia ter ganhado a Bola de Ouro e não ganhou?',
    impostor: 'Qual vencedor da Bola de Ouro foi o mais injusto/contestável?',
    hint: '⚠️ Polaridade oposta! Todo mundo vai citar jogadores de elite.',
    distractors: [
      'Qual o jogador mais decisivo em finais de Champions?',
      'Qual craque teve o auge mais curto da história?',
      'Qual jogador merecia mais uma Copa do Mundo?'
    ]
  },
  {
    theme: 'futebol',
    variant: 'oposta',
    topic: 'Contratações',
    civil: 'Qual foi a melhor contratação recente do futebol brasileiro?',
    impostor: 'Qual foi a contratação mais cara que menos deu certo?',
    hint: '⚠️ Polaridade oposta! Vão citar nomes que movimentaram o mercado da bola.',
    distractors: [
      'Qual jogador brasileiro mais faz falta na Europa?',
      'Qual contratação mais te empolgou nos últimos anos?',
      'Qual jogador mais barato que virou ídolo?'
    ]
  },

  // ==================== GERAL — DIFERENÇA SUTIL ====================
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Viagens',
    civil: 'Qual cidade do Brasil você mais gostaria de morar?',
    impostor: 'Qual cidade do Brasil você mais gostaria de passar férias?',
    hint: 'Todo mundo vai citar uma cidade brasileira.',
    distractors: [
      'Qual a cidade mais cara do Brasil?',
      'Qual cidade tem a melhor comida do Brasil?',
      'Qual cidade brasileira você não voltaria?'
    ]
  },
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Comidas',
    civil: 'Qual a melhor comida de churrasco / rolê com amigos?',
    impostor: 'Qual comida você comeria todos os dias pelo resto da vida?',
    hint: 'A conversa é sobre comida favorita.',
    distractors: [
      'Qual a pior comida de festa de aniversário?',
      'Qual comida você sempre pede no delivery?',
      'Qual a melhor sobremesa do mundo?'
    ]
  },
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Entretenimento',
    civil: 'Qual série você mais recomenda para quem nunca viu?',
    impostor: 'Qual série tem o melhor final (ou auge) da TV?',
    hint: 'Todo mundo vai responder com uma série famosa.',
    distractors: [
      'Qual série te fez dormir no primeiro episódio?',
      'Qual série foi mais esticada sem necessidade?',
      'Qual a melhor série de comédia de todas?'
    ]
  },
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Famosos',
    civil: 'Qual famoso brasileiro você chamaria para um churrasco?',
    impostor: 'Qual famoso brasileiro você mais acha engraçado?',
    hint: 'Todo mundo vai citar uma celebridade do Brasil.',
    distractors: [
      'Qual famoso você nunca iria num restaurante junto?',
      'Qual celebridade seria o melhor prefeito?',
      'Qual famoso brasileiro tem mais carisma?'
    ]
  },
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Superpoderes',
    civil: 'Qual superpoder seria mais útil no seu dia a dia?',
    impostor: 'Qual superpoder seria mais roubado em um filme de ação?',
    hint: 'A resposta é um superpoder clássico.',
    distractors: [
      'Qual superpoder mais te daria trabalho?',
      'Qual superpoder mais assustador de ter?',
      'Qual superpoder você daria ao seu pior inimigo?'
    ]
  },
  {
    theme: 'geral',
    variant: 'sutil',
    topic: 'Música',
    civil: 'Qual artista ou banda nunca pode faltar na sua playlist?',
    impostor: 'Qual artista ou banda você mais ouviu na adolescência?',
    hint: 'Todo mundo vai citar um cantor, dupla ou banda.',
    distractors: [
      'Qual show você mais se arrepende de não ter ido?',
      'Qual artista mais estourado do Brasil hoje?',
      'Qual artista você não aguenta mais ouvir?'
    ]
  },

  // ==================== GERAL — POLARIDADE OPOSTA ====================
  {
    theme: 'geral',
    variant: 'oposta',
    topic: 'Comidas',
    civil: 'Qual a comida que todo mundo AMA e você também ama?',
    impostor: 'Qual a comida que todo mundo ama mas você acha superestimada?',
    hint: '⚠️ Polaridade oposta! Todos vão citar pratos muito populares.',
    distractors: [
      'Qual a comida mais nostálgica da sua infância?',
      'Qual prato você pagaria caro em um restaurante?',
      'Qual a comida ideal para sexta à noite?'
    ]
  },
  {
    theme: 'geral',
    variant: 'oposta',
    topic: 'Filmes',
    civil: 'Qual o melhor filme que você viu nos últimos anos?',
    impostor: 'Qual filme famoso todo mundo elogia mas você achou ruim?',
    hint: '⚠️ Polaridade oposta! Todo mundo vai citar um filme bem conhecido.',
    distractors: [
      'Qual filme você mais chorou assistindo?',
      'Qual filme você reveria 10 vezes seguidas?',
      'Qual o filme mais engraçado da história?'
    ]
  },
  {
    theme: 'geral',
    variant: 'oposta',
    topic: 'Apps',
    civil: 'Qual aplicativo do celular você não vive sem?',
    impostor: 'Qual aplicativo mais rouba seu tempo e deveria ser apagado?',
    hint: '⚠️ Polaridade oposta! Todo mundo vai citar um app bem popular.',
    distractors: [
      'Qual o primeiro app que você abre ao acordar?',
      'Qual aplicativo melhorou sua vida de verdade?',
      'Qual app mais gasta sua bateria?'
    ]
  },
  {
    theme: 'geral',
    variant: 'oposta',
    topic: 'Esportes / Jogos',
    civil: 'Qual jogo (videogame ou tabuleiro) é diversão garantida?',
    impostor: 'Qual jogo mais acaba com amizades e gera briga?',
    hint: '⚠️ Polaridade oposta! Vão citar jogos clássicos entre amigos.',
    distractors: [
      'Qual o melhor jogo para jogar sozinho?',
      'Qual jogo marcou mais a sua infância?',
      'Qual jogo você jogaria por 24 horas seguidas?'
    ]
  }
];

// 2. MODO: Impostor pelo Desenho (1 traço por turno)
// Palavras com duplo sentido ficam incríveis porque até os inocentes divergem!
const DRAWING_WORDS = [
  // Futebol (com bastante duplo sentido!)
  { theme: 'futebol', word: 'BICICLETA', hint: 'Acrobacia / equilíbrio', duploSentido: true },
  { theme: 'futebol', word: 'CARRINHO', hint: 'Rodas ou desarme no chão', duploSentido: true },
  { theme: 'futebol', word: 'CHAPÉU', hint: 'Cabeça ou drible por cima', duploSentido: true },
  { theme: 'futebol', word: 'CANETA', hint: 'Tinta ou drible entre as pernas', duploSentido: true },
  { theme: 'futebol', word: 'FRANGO', hint: 'Comida ou falha feia', duploSentido: true },
  { theme: 'futebol', word: 'CARTÃO', hint: 'Retângulo importante ou punição', duploSentido: true },
  { theme: 'futebol', word: 'MURALHA', hint: 'Defesa intransponível', duploSentido: true },
  { theme: 'futebol', word: 'CAVADINHA', hint: 'Toque sutil ou buraco', duploSentido: true },
  { theme: 'futebol', word: 'PÊNALTI', hint: 'Momento decisivo com alvo e marca', duploSentido: false },
  { theme: 'futebol', word: 'VAR', hint: 'Tela e revisão de lance', duploSentido: false },
  { theme: 'futebol', word: 'TROFÉU LIBERTADORES', hint: 'Taça icônica com base grande', duploSentido: false },
  { theme: 'futebol', word: 'APITO', hint: 'Objeto pequeno que para tudo', duploSentido: false },
  { theme: 'futebol', word: 'CHUTEIRA', hint: 'Calçado esportivo com travas', duploSentido: false },
  { theme: 'futebol', word: 'ESCANTEIO (BANDEIRINHA)', hint: 'Canto demarcado com mastro', duploSentido: false },
  { theme: 'futebol', word: 'GOLEIRO', hint: 'Usa luvas e protege o fundo', duploSentido: false },
  { theme: 'futebol', word: 'BARREIRA', hint: 'Proteção alinhada na frente do perigo', duploSentido: true },
  // Geral (duplo sentido + clássicos)
  { theme: 'geral', word: 'MANGA', hint: 'Roupa ou fruta', duploSentido: true },
  { theme: 'geral', word: 'BANCO', hint: 'Assento ou dinheiro', duploSentido: true },
  { theme: 'geral', word: 'PONTE', hint: 'Travessia sobre algo', duploSentido: false },
  { theme: 'geral', word: 'MICROFONE', hint: 'Objeto para falar / cantar alto', duploSentido: false },
  { theme: 'geral', word: 'FOGUETE', hint: 'Sobe rápido com fogo atrás', duploSentido: false },
  { theme: 'geral', word: 'RELÓGIO', hint: 'Marca tempo / formato circular', duploSentido: false },
  { theme: 'geral', word: 'PIZZA', hint: 'Formato redondo em fatias', duploSentido: false },
  { theme: 'geral', word: 'CHURRASQUEIRA', hint: 'Calor, fumaça e comida', duploSentido: false },
  { theme: 'geral', word: 'GUARDA-CHUVA', hint: 'Abre em cima para proteger', duploSentido: false },
  { theme: 'geral', word: 'BATERIA', hint: 'Energia ou instrumento musical', duploSentido: true },
  { theme: 'geral', word: 'COROA', hint: 'Cabeça ou realeza', duploSentido: true },
  { theme: 'geral', word: 'CÂMERA', hint: 'Lente e captura de imagem', duploSentido: false }
];

// 3. MODO: Palavra Secreta (Diferença Sutil)
const WORD_PAIRS = [
  // Futebol
  { theme: 'futebol', civil: 'Lionel Messi', impostor: 'Cristiano Ronaldo' },
  { theme: 'futebol', civil: 'Maracanã', impostor: 'Morumbis' },
  { theme: 'futebol', civil: 'Libertadores', impostor: 'Champions League' },
  { theme: 'futebol', civil: 'Pênalti', impostor: 'Falta na entrada da área' },
  { theme: 'futebol', civil: 'VAR', impostor: 'Bandeirinha' },
  { theme: 'futebol', civil: 'Neymar', impostor: 'Vinícius Jr' },
  { theme: 'futebol', civil: 'Pelé', impostor: 'Maradona' },
  { theme: 'futebol', civil: 'Real Madrid', impostor: 'Barcelona' },
  { theme: 'futebol', civil: 'Flamengo', impostor: 'Corinthians' },
  { theme: 'futebol', civil: 'Palmeiras', impostor: 'São Paulo' },
  { theme: 'futebol', civil: 'Goleiro', impostor: 'Zagueiro' },
  { theme: 'futebol', civil: 'Cartão Amarelo', impostor: 'Cartão Vermelho' },
  { theme: 'futebol', civil: 'Escanteio', impostor: 'Lateral' },
  { theme: 'futebol', civil: 'Chuteira', impostor: 'Caneleira' },
  { theme: 'futebol', civil: 'Copa do Mundo', impostor: 'Eurocopa' },
  { theme: 'futebol', civil: 'Ronaldinho Gaúcho', impostor: 'Ronaldo Fenômeno' },
  { theme: 'futebol', civil: 'Bicicleta', impostor: 'Voleio' },
  { theme: 'futebol', civil: 'Abel Ferreira', impostor: 'Pep Guardiola' },
  { theme: 'futebol', civil: 'Camisa 10', impostor: 'Camisa 9' },
  { theme: 'futebol', civil: 'Drible da Vaca', impostor: 'Caneta' },
  // Geral
  { theme: 'geral', civil: 'Avião', impostor: 'Helicóptero' },
  { theme: 'geral', civil: 'Cachorro', impostor: 'Gato' },
  { theme: 'geral', civil: 'Maçã', impostor: 'Pera' },
  { theme: 'geral', civil: 'Futebol', impostor: 'Basquete' },
  { theme: 'geral', civil: 'Praia', impostor: 'Piscina' },
  { theme: 'geral', civil: 'Café', impostor: 'Chá' },
  { theme: 'geral', civil: 'Pizza', impostor: 'Hambúrguer' },
  { theme: 'geral', civil: 'Cinema', impostor: 'Teatro' },
  { theme: 'geral', civil: 'Cerveja', impostor: 'Vinho' },
  { theme: 'geral', civil: 'Guitarra', impostor: 'Violão' },
  { theme: 'geral', civil: 'Uber', impostor: 'Táxi' },
  { theme: 'geral', civil: 'Netflix', impostor: 'YouTube' },
  { theme: 'geral', civil: 'Churrasco', impostor: 'Feijoada' }
];

// 4. MODO: Locais & Funções
const LOCATIONS_DB = [
  // Futebol
  { theme: 'futebol', location: 'Vestiário no Intervalo', roles: ['Técnico', 'Capitão', 'Atacante cobrado', 'Médico', 'Roupeiro', 'Goleiro'] },
  { theme: 'futebol', location: 'Cabine do VAR', roles: ['Árbitro de Vídeo', 'Assistente do VAR', 'Operador de Replay', 'Observador FIFA', 'Técnico de Imagem'] },
  { theme: 'futebol', location: 'Final da Libertadores', roles: ['Torcedor Organizado', 'Narrador', 'Repórter de Campo', 'Segurança', 'Gandula', 'Árbitro'] },
  { theme: 'futebol', location: 'Centro de Treinamento', roles: ['Preparador Físico', 'Garoto da Base', 'Nutricionista', 'Empresário', 'Diretor de Futebol'] },
  { theme: 'futebol', location: 'Mesa Redonda / Podcast', roles: ['Apresentador', 'Comentarista Clubista', 'Ex-jogador', 'Produtor', 'Convidado'] },
  { theme: 'futebol', location: 'Concentração da Seleção', roles: ['Treinador', 'Camisa 10', 'Chef de Cozinha', 'Fisioterapeuta', 'Assessor de Imprensa'] },
  { theme: 'futebol', location: 'Peneira de Clube', roles: ['Olheiro', 'Pai nervoso', 'Atacante fominha', 'Goleiro', 'Auxiliar técnico'] },
  { theme: 'futebol', location: 'Coletiva Pós-Jogo', roles: ['Técnico pressionado', 'Repórter polêmico', 'Assessor', 'Cinegrafista', 'Jogador expulso'] },
  // Geral
  { theme: 'geral', location: 'Hospital', roles: ['Médico', 'Enfermeiro', 'Paciente', 'Cirurgião', 'Recepcionista'] },
  { theme: 'geral', location: 'Aeroporto', roles: ['Piloto', 'Comissário', 'Passageiro', 'Segurança', 'Controlador de Voo'] },
  { theme: 'geral', location: 'Restaurante', roles: ['Chef', 'Garçom', 'Cliente', 'Gerente', 'Lava-pratos'] },
  { theme: 'geral', location: 'Delegacia', roles: ['Delegado', 'Investigador', 'Policial', 'Suspeito', 'Escrivão'] },
  { theme: 'geral', location: 'Cinema', roles: ['Pipoqueiro', 'Espectador', 'Projetista', 'Faxineiro', 'Gerente'] },
  { theme: 'geral', location: 'Academia', roles: ['Instrutor', 'Aluno', 'Recepcionista', 'Personal Trainer', 'Nutricionista'] },
  { theme: 'geral', location: 'Churrasco de Domingo', roles: ['Churrasqueiro', 'Tio das piadas', 'Dono da casa', 'Filão de cerveja', 'DJ do som'] }
];

// 5. MODO: Categoria + Item
const CATEGORIES_DB = [
  // Futebol
  { theme: 'futebol', category: 'Clubes Brasileiros', item: 'Flamengo' },
  { theme: 'futebol', category: 'Clubes Brasileiros', item: 'Corinthians' },
  { theme: 'futebol', category: 'Clubes Brasileiros', item: 'Palmeiras' },
  { theme: 'futebol', category: 'Clubes Brasileiros', item: 'Grêmio' },
  { theme: 'futebol', category: 'Clubes Brasileiros', item: 'Cruzeiro' },
  { theme: 'futebol', category: 'Clubes Europeus', item: 'Real Madrid' },
  { theme: 'futebol', category: 'Clubes Europeus', item: 'Barcelona' },
  { theme: 'futebol', category: 'Clubes Europeus', item: 'Liverpool' },
  { theme: 'futebol', category: 'Clubes Europeus', item: 'Milan' },
  { theme: 'futebol', category: 'Clubes Europeus', item: 'Manchester City' },
  { theme: 'futebol', category: 'Bolas de Ouro / Craques', item: 'Ronaldinho Gaúcho' },
  { theme: 'futebol', category: 'Bolas de Ouro / Craques', item: 'Kaká' },
  { theme: 'futebol', category: 'Bolas de Ouro / Craques', item: 'Modrić' },
  { theme: 'futebol', category: 'Bolas de Ouro / Craques', item: 'Zidane' },
  { theme: 'futebol', category: 'Estádios Famosos', item: 'La Bombonera' },
  { theme: 'futebol', category: 'Estádios Famosos', item: 'Santiago Bernabéu' },
  { theme: 'futebol', category: 'Estádios Famosos', item: 'Maracanã' },
  { theme: 'futebol', category: 'Estádios Famosos', item: 'Wembley' },
  { theme: 'futebol', category: 'Seleções de Copa', item: 'Argentina' },
  { theme: 'futebol', category: 'Seleções de Copa', item: 'França' },
  { theme: 'futebol', category: 'Seleções de Copa', item: 'Croácia' },
  { theme: 'futebol', category: 'Técnicos Famosos', item: 'Ancelotti' },
  { theme: 'futebol', category: 'Técnicos Famosos', item: 'Mourinho' },
  { theme: 'futebol', category: 'Técnicos Famosos', item: 'Jorge Jesus' },
  // Geral
  { theme: 'geral', category: 'Frutas', item: 'Morango' },
  { theme: 'geral', category: 'Animais', item: 'Leão' },
  { theme: 'geral', category: 'Países', item: 'Japão' },
  { theme: 'geral', category: 'Comidas', item: 'Pizza' },
  { theme: 'geral', category: 'Super-heróis', item: 'Homem-Aranha' },
  { theme: 'geral', category: 'Instrumentos Musicais', item: 'Bateria' },
  { theme: 'geral', category: 'Profissões', item: 'Bombeiro' },
  { theme: 'geral', category: 'Videogames', item: 'FIFA / EA FC' }
];

// 6. MODO: Filmes & Séries (inclui docs e clássicos de esporte!)
const MOVIES_DB = [
  { theme: 'futebol', title: 'Pelé Eterno', genre: 'Documentário / Futebol', year: '2004' },
  { theme: 'futebol', title: 'Gol! O Sonho Impossível', genre: 'Drama / Futebol', year: '2005' },
  { theme: 'futebol', title: 'Ted Lasso', genre: 'Comédia / Futebol', year: '2020' },
  { theme: 'futebol', title: 'All or Nothing: Seleção Brasileira', genre: 'Documentário / Esporte', year: '2020' },
  { theme: 'futebol', title: 'Bem-Vindo ao Wrexham', genre: 'Documentário / Futebol', year: '2022' },
  { theme: 'futebol', title: 'Sunderland Até Morrer', genre: 'Documentário / Futebol', year: '2018' },
  { theme: 'futebol', title: 'Fuga para a Vitória', genre: 'Drama / Futebol', year: '1981' },
  { theme: 'futebol', title: 'Shaolin Soccer', genre: 'Comédia / Futebol', year: '2001' },
  { theme: 'geral', title: 'Batman: O Cavaleiro das Trevas', genre: 'Ação / Policial', year: '2008' },
  { theme: 'geral', title: 'Titanic', genre: 'Drama / Romance', year: '1997' },
  { theme: 'geral', title: 'Stranger Things', genre: 'Ficção Científica / Suspense', year: '2016' },
  { theme: 'geral', title: 'Coringa', genre: 'Drama / Suspense', year: '2019' },
  { theme: 'geral', title: 'Vingadores: Ultimato', genre: 'Ação / Ficção Científica', year: '2019' },
  { theme: 'geral', title: 'La Casa de Papel', genre: 'Ação / Suspense', year: '2017' },
  { theme: 'geral', title: 'Breaking Bad', genre: 'Drama / Policial', year: '2008' },
  { theme: 'geral', title: 'Interestelar', genre: 'Ficção Científica / Aventura', year: '2014' },
  { theme: 'geral', title: 'Round 6', genre: 'Drama / Suspense', year: '2021' },
  { theme: 'geral', title: 'Tropa de Elite', genre: 'Ação / Drama', year: '2007' },
  { theme: 'geral', title: 'Cidade de Deus', genre: 'Drama / Crime', year: '2002' },
  { theme: 'geral', title: 'O Rei Leão', genre: 'Animação / Drama', year: '1994' }
];

// 7. MODO: Palavra Proibida! (Inspirado no Sport Resenha)
// Todos veem a categoria; uma resposta oculta dá VITÓRIA na hora e outra ELIMINA na hora.
const FORBIDDEN_ROUNDS = [
  // Futebol
  {
    theme: 'futebol',
    category: 'Clubes da Série A do Brasileirão',
    correctDisplay: 'Palmeiras',
    correct: ['palmeiras', 'verdao', 'sep'],
    forbiddenDisplay: 'Flamengo',
    forbidden: ['flamengo', 'mengao', 'mengo', 'crf']
  },
  {
    theme: 'futebol',
    category: 'Clubes Brasileiros (qualquer divisão)',
    correctDisplay: 'Botafogo',
    correct: ['botafogo', 'fogao'],
    forbiddenDisplay: 'Corinthians',
    forbidden: ['corinthians', 'timao', 'coringa', 'sccp']
  },
  {
    theme: 'futebol',
    category: 'Craques Brasileiros que jogaram Copa',
    correctDisplay: 'Ronaldo Fenômeno',
    correct: ['ronaldo', 'ronaldo fenomeno', 'fenomeno', 'r9'],
    forbiddenDisplay: 'Neymar',
    forbidden: ['neymar', 'neymar jr', 'ney']
  },
  {
    theme: 'futebol',
    category: 'Jogadores da História do Real Madrid',
    correctDisplay: 'Modrić',
    correct: ['modric', 'luka modric'],
    forbiddenDisplay: 'Cristiano Ronaldo',
    forbidden: ['cristiano ronaldo', 'cr7', 'cristiano']
  },
  {
    theme: 'futebol',
    category: 'Jogadores da História do Barcelona',
    correctDisplay: 'Iniesta',
    correct: ['iniesta', 'andres iniesta'],
    forbiddenDisplay: 'Messi',
    forbidden: ['messi', 'lionel messi', 'leo messi']
  },
  {
    theme: 'futebol',
    category: 'Seleções Campeãs da Copa do Mundo',
    correctDisplay: 'Uruguai',
    correct: ['uruguai'],
    forbiddenDisplay: 'Argentina',
    forbidden: ['argentina']
  },
  {
    theme: 'futebol',
    category: 'Técnicos Famosos do Futebol Mundial',
    correctDisplay: 'Ancelotti',
    correct: ['ancelotti', 'carlo ancelotti'],
    forbiddenDisplay: 'Guardiola',
    forbidden: ['guardiola', 'pep guardiola', 'pep']
  },
  {
    theme: 'futebol',
    category: 'Goleiros Famosos (Brasil ou Mundo)',
    correctDisplay: 'Alisson',
    correct: ['alisson', 'alisson becker'],
    forbiddenDisplay: 'Neuer',
    forbidden: ['neuer', 'manuel neuer']
  },
  {
    theme: 'futebol',
    category: 'Estádios Famosos do Brasil',
    correctDisplay: 'Mineirão',
    correct: ['mineirao'],
    forbiddenDisplay: 'Maracanã',
    forbidden: ['maracana']
  },
  {
    theme: 'futebol',
    category: 'Atacantes Brasileiros em Atividade ou Aposentados',
    correctDisplay: 'Adriano Imperador',
    correct: ['adriano', 'adriano imperador', 'imperador', 'didico'],
    forbiddenDisplay: 'Romário',
    forbidden: ['romario', 'baixinho']
  },
  // Geral
  {
    theme: 'geral',
    category: 'Frutas Populares',
    correctDisplay: 'Morango',
    correct: ['morango'],
    forbiddenDisplay: 'Banana',
    forbidden: ['banana']
  },
  {
    theme: 'geral',
    category: 'Capitais do Brasil',
    correctDisplay: 'Salvador',
    correct: ['salvador'],
    forbiddenDisplay: 'São Paulo',
    forbidden: ['sao paulo', 'sp']
  },
  {
    theme: 'geral',
    category: 'Super-heróis Famosos',
    correctDisplay: 'Homem-Aranha',
    correct: ['homem aranha', 'homem-aranha', 'spider man', 'spiderman'],
    forbiddenDisplay: 'Batman',
    forbidden: ['batman']
  },
  {
    theme: 'geral',
    category: 'Países da Europa',
    correctDisplay: 'Portugal',
    correct: ['portugal'],
    forbiddenDisplay: 'França',
    forbidden: ['franca']
  },
  {
    theme: 'geral',
    category: 'Comidas de Churrasco ou Lanche',
    correctDisplay: 'Picanha',
    correct: ['picanha'],
    forbiddenDisplay: 'Pizza',
    forbidden: ['pizza']
  }
];

// 8. MODO: Melhor por Letra! (Short #1 do Sport Resenha!)
// Critério divertido + letra sorteada -> primeiro a travar um nome vence a reserva -> votação no 3, 2, 1!
const LETTER_PROMPTS = [
  // Futebol
  { theme: 'futebol', prompt: 'Jogador com mais cara de bravo', letters: ['A', 'B', 'C', 'D', 'F', 'G', 'J', 'M', 'P', 'R', 'S', 'V'] },
  { theme: 'futebol', prompt: 'Melhor cobrador de falta que você viu', letters: ['A', 'B', 'C', 'D', 'J', 'M', 'N', 'P', 'R', 'Z'] },
  { theme: 'futebol', prompt: 'Jogador mais habilidoso / driblador', letters: ['A', 'D', 'G', 'L', 'M', 'N', 'P', 'R', 'V'] },
  { theme: 'futebol', prompt: 'Zagueiro mais xerifão da história', letters: ['A', 'C', 'D', 'F', 'G', 'L', 'M', 'P', 'R', 'S', 'T', 'V'] },
  { theme: 'futebol', prompt: 'Jogador mais subestimado do futebol', letters: ['A', 'B', 'C', 'D', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'T'] },
  { theme: 'futebol', prompt: 'Atacante mais matador (frio na cara do gol)', letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'L', 'M', 'P', 'R', 'S', 'V'] },
  { theme: 'futebol', prompt: 'Técnico mais folclórico ou maluco', letters: ['A', 'C', 'D', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'S', 'T', 'V'] },
  { theme: 'futebol', prompt: 'Camisa 10 mais clássico / raiz', letters: ['A', 'D', 'G', 'J', 'K', 'M', 'N', 'P', 'R', 'T', 'Z'] },
  { theme: 'futebol', prompt: 'Goleiro mais paredão que você viu', letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'J', 'M', 'N', 'T', 'W'] },
  { theme: 'futebol', prompt: 'Jogador mais carismático do futebol', letters: ['A', 'B', 'C', 'D', 'G', 'H', 'J', 'L', 'M', 'N', 'R', 'V'] },
  { theme: 'futebol', prompt: 'Clube com a torcida mais apaixonada', letters: ['A', 'B', 'C', 'F', 'G', 'I', 'L', 'M', 'N', 'P', 'R', 'S', 'V'] },
  { theme: 'futebol', prompt: 'Jogador que mais pipoca em jogo grande', letters: ['A', 'B', 'C', 'D', 'F', 'G', 'H', 'L', 'M', 'N', 'P', 'R'] },
  { theme: 'futebol', prompt: 'Craque mais lento que já jogou muito', letters: ['A', 'B', 'C', 'D', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'S', 'T'] },
  { theme: 'futebol', prompt: 'Jogador mais bonito do futebol', letters: ['A', 'B', 'C', 'D', 'G', 'J', 'K', 'L', 'M', 'N', 'P', 'R'] },
  // Geral
  { theme: 'geral', prompt: 'Famoso que você levaria pro churrasco', letters: ['A', 'B', 'C', 'D', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'S', 'T'] },
  { theme: 'geral', prompt: 'Melhor comida de rolê / fim de semana', letters: ['A', 'B', 'C', 'E', 'F', 'H', 'L', 'M', 'P', 'R', 'S', 'T'] },
  { theme: 'geral', prompt: 'Personagem mais apelão (filme/anime/game)', letters: ['A', 'B', 'C', 'D', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'S', 'T', 'V'] },
  { theme: 'geral', prompt: 'Desenho ou anime mais nostálgico', letters: ['A', 'B', 'C', 'D', 'F', 'H', 'J', 'M', 'N', 'P', 'S', 'T', 'Y'] },
  { theme: 'geral', prompt: 'Cantor(a) ou banda que todo mundo respeita', letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'J', 'L', 'M', 'P', 'R', 'S', 'T'] },
  { theme: 'geral', prompt: 'Cidade/país perfeito para férias', letters: ['A', 'B', 'C', 'F', 'G', 'I', 'J', 'L', 'M', 'N', 'P', 'R', 'S', 'T'] },
  { theme: 'geral', prompt: 'Filme que você veria 10 vezes seguidas', letters: ['A', 'B', 'C', 'D', 'E', 'G', 'H', 'I', 'J', 'M', 'O', 'P', 'S', 'T', 'V'] }
];

// Helper para filtrar pelo pacote temático selecionado:
// 'futebol' -> prioriza só futebol (fallback para todos se vazio)
// 'misto'   -> ~65% futebol / ~35% geral (padrão ideal: foco em futebol mas não 100%)
// 'geral'   -> só geral
function pickByTheme(list, theme, avoidSet = null) {
  let pool = list;
  if (theme === 'futebol') {
    const f = list.filter(i => i.theme === 'futebol');
    if (f.length > 0) pool = f;
  } else if (theme === 'geral') {
    const g = list.filter(i => i.theme === 'geral');
    if (g.length > 0) pool = g;
  } else {
    // 'misto': foco em futebol (~65%) sem ser 100%
    const f = list.filter(i => i.theme === 'futebol');
    const g = list.filter(i => i.theme === 'geral');
    if (f.length > 0 && g.length > 0) {
      pool = Math.random() < 0.65 ? f : g;
    }
  }

  // Evita repetir os últimos sorteados da sala quando possível
  if (avoidSet && avoidSet.size > 0) {
    const fresh = pool.filter(item => !avoidSet.has(keyOfItem(item)));
    if (fresh.length > 0) pool = fresh;
  }

  return pool[Math.floor(Math.random() * pool.length)];
}

function keyOfItem(item) {
  return item.civil || item.word || item.location || item.item || item.title || item.category || item.prompt || '';
}

module.exports = {
  SECRET_QUESTIONS,
  DRAWING_WORDS,
  WORD_PAIRS,
  LOCATIONS_DB,
  CATEGORIES_DB,
  MOVIES_DB,
  FORBIDDEN_ROUNDS,
  LETTER_PROMPTS,
  pickByTheme,
  keyOfItem
};
