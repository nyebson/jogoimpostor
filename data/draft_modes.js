// Bancos de conteúdo para:
// - Ache Sua Dupla (PAIR_GROUPS_DB — grupos de 4 cartas do mesmo nicho)
// - Leilão de Time, Jogo da Maleta e Troque pelo Timer (DRAFT_POOL — futebol + geral)

const PAIR_GROUPS_DB = [
  // ==================== FUTEBOL (20 universos = 80 cartas) ====================
  { theme: 'futebol', universe: 'Craques Brasileiros Modernos', cards: ['Neymar', 'Vinícius Jr', 'Rodrygo', 'Raphinha'] },
  { theme: 'futebol', universe: 'Lendas do Ataque Brasileiro', cards: ['Pelé', 'Ronaldo Fenômeno', 'Romário', 'Ronaldinho Gaúcho'] },
  { theme: 'futebol', universe: 'Gênios Mundiais', cards: ['Lionel Messi', 'Cristiano Ronaldo', 'Mbappé', 'Haaland'] },
  { theme: 'futebol', universe: 'Meias Clássicos', cards: ['Zidane', 'Iniesta', 'Modrić', 'Kaká'] },
  { theme: 'futebol', universe: 'Goleiros Lendários', cards: ['Rogério Ceni', 'Marcos', 'Buffon', 'Neuer'] },
  { theme: 'futebol', universe: 'Goleiros do Brasil Atual', cards: ['Alisson', 'Ederson', 'Weverton', 'Cássio'] },
  { theme: 'futebol', universe: 'Zagueiros Xerifões', cards: ['Sérgio Ramos', 'Thiago Silva', 'Van Dijk', 'Maldini'] },
  { theme: 'futebol', universe: 'Laterais Brasileiros', cards: ['Roberto Carlos', 'Cafu', 'Marcelo', 'Daniel Alves'] },
  { theme: 'futebol', universe: 'Clubes Paulistas', cards: ['Corinthians', 'Palmeiras', 'São Paulo', 'Santos'] },
  { theme: 'futebol', universe: 'Clubes Cariocas', cards: ['Flamengo', 'Vasco', 'Fluminense', 'Botafogo'] },
  { theme: 'futebol', universe: 'Clubes do Sul e Minas', cards: ['Grêmio', 'Internacional', 'Cruzeiro', 'Atlético-MG'] },
  { theme: 'futebol', universe: 'Gigantes da Europa', cards: ['Real Madrid', 'Barcelona', 'Manchester City', 'Liverpool'] },
  { theme: 'futebol', universe: 'Técnicos Famosos', cards: ['Pep Guardiola', 'Carlo Ancelotti', 'José Mourinho', 'Abel Ferreira'] },
  { theme: 'futebol', universe: 'Estádios Icônicos', cards: ['Maracanã', 'Morumbis', 'La Bombonera', 'Santiago Bernabéu'] },
  { theme: 'futebol', universe: 'Seleções Campeãs Mundiais', cards: ['Brasil', 'Argentina', 'França', 'Alemanha'] },
  { theme: 'futebol', universe: 'Camisas 10 do Brasileirão', cards: ['Arrascaeta', 'Raphael Veiga', 'Ganso', 'Lucas Moura'] },
  { theme: 'futebol', universe: 'Artilheiros do Brasil', cards: ['Gabigol', 'Pedro', 'Hulk', 'Cano'] },
  { theme: 'futebol', universe: 'Competições de Futebol', cards: ['Libertadores', 'Champions League', 'Brasileirão', 'Copa do Mundo'] },
  { theme: 'futebol', universe: 'Dribles & Lances', cards: ['Bicicleta', 'Caneta', 'Chapéu', 'Cavadinha'] },
  { theme: 'futebol', universe: 'Clássicos Sul-Americanos', cards: ['Boca Juniors', 'River Plate', 'Peñarol', 'Nacional'] },

  // ==================== GERAL (12 universos = 48 cartas) ====================
  { theme: 'geral', universe: 'Cantoras Pop Brasileiras', cards: ['Anitta', 'Ludmilla', 'Ivete Sangalo', 'Luísa Sonza'] },
  { theme: 'geral', universe: 'Redes de Fast-Food', cards: ['McDonald\'s', 'Burger King', 'KFC', 'Subway'] },
  { theme: 'geral', universe: 'Streamings & Vídeos', cards: ['Netflix', 'YouTube', 'Prime Video', 'Disney+'] },
  { theme: 'geral', universe: 'Redes Sociais', cards: ['Instagram', 'TikTok', 'WhatsApp', 'X (Twitter)'] },
  { theme: 'geral', universe: 'Super-Heróis', cards: ['Homem-Aranha', 'Batman', 'Homem de Ferro', 'Superman'] },
  { theme: 'geral', universe: 'Animes Lendários', cards: ['Dragon Ball Z', 'Naruto', 'One Piece', 'Attack on Titan'] },
  { theme: 'geral', universe: 'Comidas de Rolê', cards: ['Pizza', 'Hambúrguer', 'Churrasco', 'Sushi'] },
  { theme: 'geral', universe: 'Consoles & Games', cards: ['PlayStation', 'Xbox', 'Nintendo Switch', 'PC Gamer'] },
  { theme: 'geral', universe: 'Bebidas Populares', cards: ['Coca-Cola', 'Guaraná', 'Cerveja', 'Café'] },
  { theme: 'geral', universe: 'Marcas Esportivas', cards: ['Nike', 'Adidas', 'Puma', 'New Balance'] },
  { theme: 'geral', universe: 'Séries Famosas', cards: ['Breaking Bad', 'Stranger Things', 'La Casa de Papel', 'Round 6'] },
  { theme: 'geral', universe: 'Destinos de Viagem', cards: ['Rio de Janeiro', 'Paris', 'Nova York', 'Tóquio'] }
];

// Banco de Draft por posição (usado em Leilão de Time, Jogo da Maleta e Troque pelo Timer)
// Mistura craques absolutos, ótimos jogadores e alguns "sustos/folclóricos" para deixar Maleta e Timer hilários!
const DRAFT_POOL = {
  futebol: {
    slots: ['Goleiro', 'Zagueiro', 'Meia', 'Atacante', 'Coringa'],
    bySlot: {
      Goleiro: [
        { name: 'Alisson', tag: 'Liverpool / Brasil' },
        { name: 'Courtois', tag: 'Real Madrid / Bélgica' },
        { name: 'Manuel Neuer', tag: 'Bayern / Alemanha' },
        { name: 'Gianluigi Buffon', tag: 'Lenda / Itália' },
        { name: 'Iker Casillas', tag: 'Real Madrid / Espanha' },
        { name: 'Rogério Ceni', tag: 'São Paulo / Artilheiro' },
        { name: 'Marcos', tag: 'Palmeiras / Penta' },
        { name: 'Dida', tag: 'Milan / Brasil' },
        { name: 'Ederson', tag: 'Man City / Brasil' },
        { name: 'Emiliano Martínez', tag: 'Argentina / Pênaltis' },
        { name: 'Cássio', tag: 'Mundial 2012 / Brasil' },
        { name: 'Weverton', tag: 'Palmeiras / Brasil' },
        { name: 'Taffarel', tag: 'Tetra / Brasil' },
        { name: 'Donnarumma', tag: 'PSG / Itália' },
        { name: 'Muralha', tag: '⚠️ Susto da Maleta!' },
        { name: 'Loris Karius', tag: '⚠️ Final 2018...' }
      ],
      Zagueiro: [
        { name: 'Paolo Maldini', tag: 'Milan / Lenda' },
        { name: 'Sérgio Ramos', tag: 'Real Madrid / Espanha' },
        { name: 'Virgil van Dijk', tag: 'Liverpool / Holanda' },
        { name: 'Thiago Silva', tag: 'Monstro / Brasil' },
        { name: 'Beckenbauer', tag: 'Kaiser / Alemanha' },
        { name: 'Carles Puyol', tag: 'Barcelona / Raça' },
        { name: 'Lúcio', tag: 'Penta / Brasil' },
        { name: 'Gustavo Gómez', tag: 'Palmeiras / Paraguai' },
        { name: 'Rúben Dias', tag: 'Man City / Portugal' },
        { name: 'Marquinhos', tag: 'PSG / Brasil' },
        { name: 'Pepe', tag: 'Portugal / Xerifão' },
        { name: 'Fabio Cannavaro', tag: 'Bola de Ouro / Itália' },
        { name: 'Éder Militão', tag: 'Real Madrid / Brasil' },
        { name: 'Saliba', tag: 'Arsenal / França' },
        { name: 'Harry Maguire', tag: '⚠️ Susto da Maleta!' },
        { name: 'David Luiz (2014)', tag: '⚠️ Emoção garantida' }
      ],
      Meia: [
        { name: 'Zinédine Zidane', tag: 'França / Lenda' },
        { name: 'Andrés Iniesta', tag: 'Barcelona / Espanha' },
        { name: 'Luka Modrić', tag: 'Real Madrid / Croácia' },
        { name: 'Kevin De Bruyne', tag: 'Man City / Bélgica' },
        { name: 'Kaká', tag: 'Milan / Bola de Ouro' },
        { name: 'Zico', tag: 'Flamengo / Galinho' },
        { name: 'Arrascaeta', tag: 'Flamengo / Uruguai' },
        { name: 'Jude Bellingham', tag: 'Real Madrid / Inglaterra' },
        { name: 'Toni Kroos', tag: 'Real Madrid / Precisão' },
        { name: 'Xavi Hernández', tag: 'Barcelona / Maestro' },
        { name: 'Andrea Pirlo', tag: 'Itália / Classe' },
        { name: 'Rodri', tag: 'Man City / Bola de Ouro' },
        { name: 'Vitinha', tag: 'PSG / Portugal' },
        { name: 'Martin Ødegaard', tag: 'Arsenal / Noruega' },
        { name: 'Raphael Veiga', tag: 'Palmeiras / Brasil' },
        { name: 'Luan (2023)', tag: '⚠️ Susto da Maleta!' }
      ],
      Atacante: [
        { name: 'Pelé', tag: 'Rei do Futebol / 3 Copas' },
        { name: 'Lionel Messi', tag: '8 Bolas de Ouro / Argentina' },
        { name: 'Cristiano Ronaldo', tag: 'CR7 / Mr. Champions' },
        { name: 'Ronaldo Fenômeno', tag: 'R9 / Brasil' },
        { name: 'Ronaldinho Gaúcho', tag: 'O Bruxo / Brasil' },
        { name: 'Neymar (Auge)', tag: 'Barcelona / Santos' },
        { name: 'Romário', tag: 'Baixinho / Tetra' },
        { name: 'Kylian Mbappé', tag: 'Real Madrid / França' },
        { name: 'Vinícius Jr', tag: 'Real Madrid / Brasil' },
        { name: 'Erling Haaland', tag: 'Man City / Cometa' },
        { name: 'Thierry Henry', tag: 'Arsenal / França' },
        { name: 'Luis Suárez', tag: 'Uruguai / Pistoleiro' },
        { name: 'Adriano Imperador', tag: 'Inter / Flamengo' },
        { name: 'Lamine Yamal', tag: 'Barcelona / Joia' },
        { name: 'Ribamar', tag: '⚠️ Lenda do Meme!' },
        { name: 'Yuri Alberto (fase seca)', tag: '⚠️ Teste cardíaco' }
      ],
      Coringa: [
        { name: 'Diego Maradona', tag: 'Argentina / Lenda' },
        { name: 'Johan Cruyff', tag: 'Holanda / Futebol Total' },
        { name: 'Roberto Carlos', tag: 'Lateral / Canhão' },
        { name: 'Cafu', tag: 'Capitão do Penta' },
        { name: 'Marcelo', tag: 'Real Madrid / Fluminense' },
        { name: 'Casemiro (Auge)', tag: 'Real Madrid / Tanque' },
        { name: 'N\'Golo Kanté', tag: 'França / Pulmão Infinito' },
        { name: 'Garrincha', tag: 'Anjo das Pernas Tortas' },
        { name: 'Rivaldo', tag: 'Bola de Ouro / Penta' },
        { name: 'Mohamed Salah', tag: 'Liverpool / Egito' },
        { name: 'Karim Benzema', tag: 'Bola de Ouro / França' },
        { name: 'Federico Valverde', tag: 'Real Madrid / Motor' },
        { name: 'Hulk', tag: 'Atlético-MG / Força' },
        { name: 'Endrick', tag: 'Joia Brasileira' },
        { name: 'Deyverson', tag: '⚠️ Caos & Gol de Título!' },
        { name: 'Felipe Melo', tag: '⚠️ Cartão garantido!' }
      ]
    }
  },
  geral: {
    slots: ['Líder', 'Cérebro', 'Força', 'Comédia', 'Coringa'],
    bySlot: {
      Líder: [
        { name: 'Capitão América', tag: 'Vingadores' },
        { name: 'Batman', tag: 'Liga da Justiça' },
        { name: 'Luffy', tag: 'One Piece' },
        { name: 'Optimus Prime', tag: 'Transformers' },
        { name: 'Aragorn', tag: 'Senhor dos Anéis' },
        { name: 'Professor (La Casa)', tag: 'Estratégia' },
        { name: 'Naruto', tag: 'Hokage' },
        { name: 'Michael Scott', tag: '⚠️ The Office (Caos)' }
      ],
      Cérebro: [
        { name: 'Homem de Ferro', tag: 'Gênio Bilionário' },
        { name: 'Sherlock Holmes', tag: 'Detetive' },
        { name: 'Walter White', tag: 'Breaking Bad' },
        { name: 'Hermione Granger', tag: 'Harry Potter' },
        { name: 'L (Death Note)', tag: 'Investigador' },
        { name: 'Rick Sanchez', tag: 'Rick and Morty' },
        { name: 'Shikamaru', tag: 'Naruto' },
        { name: 'Patrick Estrela', tag: '⚠️ Susto da Maleta!' }
      ],
      Força: [
        { name: 'Goku', tag: 'Dragon Ball Z' },
        { name: 'Superman', tag: 'DC Comics' },
        { name: 'Hulk', tag: 'Marvel' },
        { name: 'Thor', tag: 'Asgard' },
        { name: 'Saitama', tag: 'One Punch Man' },
        { name: 'Kratos', tag: 'God of War' },
        { name: 'Wolverine', tag: 'X-Men' },
        { name: 'Seu Madruga', tag: '⚠️ Esquiva lendária' }
      ],
      Comédia: [
        { name: 'Shrek', tag: 'Pântano' },
        { name: 'Deadpool', tag: 'Marvel' },
        { name: 'Chaves', tag: 'Vila' },
        { name: 'Burro do Shrek', tag: 'Fala sem parar' },
        { name: 'João Grilo', tag: 'Auto da Compadecida' },
        { name: 'Homer Simpson', tag: 'Springfield' },
        { name: 'Pica-Pau', tag: 'Caos Clássico' },
        { name: 'Minion', tag: '⚠️ Banana!' }
      ],
      Coringa: [
        { name: 'Homem-Aranha', tag: 'Amigão da Vizinhança' },
        { name: 'Darth Vader', tag: 'Star Wars' },
        { name: 'John Wick', tag: 'Lápis mortal' },
        { name: 'Jack Sparrow', tag: 'Piratas do Caribe' },
        { name: 'Coringa', tag: 'Gotham' },
        { name: 'Vegeta', tag: 'Príncipe Saiyajin' },
        { name: 'Mestre Yoda', tag: 'Força' },
        { name: 'Pombo Urbano', tag: '⚠️ Susto da Maleta!' }
      ]
    }
  }
};

// Banco para Leilão de Time — modo TIME COMPLETO (11 vagas, formação 4-3-3)
// Vários craques são polivalentes (fazem 2+ posições) para deixar a estratégia ainda melhor!
const FULL_FOOTBALL_SLOTS = ['GOL', 'LD', 'ZAG 1', 'ZAG 2', 'LE', 'VOL', 'MEI 1', 'MEI 2', 'PE', 'CA', 'PD'];

const FULL_FOOTBALL_PLAYERS = [
  // Goleiros
  { name: 'Alisson', tag: 'Liverpool / Brasil', positions: ['GOL'] },
  { name: 'Courtois', tag: 'Real Madrid / Bélgica', positions: ['GOL'] },
  { name: 'Manuel Neuer', tag: 'Bayern / Alemanha', positions: ['GOL'] },
  { name: 'Buffon', tag: 'Lenda / Itália', positions: ['GOL'] },
  { name: 'Rogério Ceni', tag: 'São Paulo / Artilheiro', positions: ['GOL'] },
  { name: 'Marcos', tag: 'Palmeiras / Penta', positions: ['GOL'] },
  { name: 'Dida', tag: 'Milan / Brasil', positions: ['GOL'] },
  { name: 'Ederson', tag: 'Man City / Brasil', positions: ['GOL'] },
  // Laterais e polivalentes defensivos
  { name: 'Cafu', tag: 'Capitão do Penta', positions: ['LD'] },
  { name: 'Roberto Carlos', tag: 'Canhão da Esquerda', positions: ['LE'] },
  { name: 'Marcelo', tag: 'Real Madrid / Polivalente', positions: ['LE', 'MEI'] },
  { name: 'Daniel Alves', tag: 'Lateral / Meia', positions: ['LD', 'MEI'] },
  { name: 'Achraf Hakimi', tag: 'PSG / Velocidade', positions: ['LD', 'PD'] },
  { name: 'João Cancelo', tag: 'Faz as duas laterais!', positions: ['LD', 'LE'] },
  { name: 'Alphonso Davies', tag: 'Bayern / Turbinado', positions: ['LE', 'PE'] },
  { name: 'Trent Alexander-Arnold', tag: 'Liverpool / Passe', positions: ['LD', 'MEI'] },
  { name: 'Filipe Luís', tag: 'Técnica e leitura', positions: ['LE'] },
  { name: 'Danilo', tag: 'Brasil / Polivalente', positions: ['LD', 'ZAG'] },
  { name: 'Paolo Maldini', tag: 'Milan / Lenda', positions: ['ZAG', 'LE'] },
  { name: 'Sérgio Ramos', tag: 'Real Madrid / Raça', positions: ['ZAG', 'LD'] },
  { name: 'Marquinhos', tag: 'PSG / Brasil', positions: ['ZAG', 'LD', 'VOL'] },
  { name: 'Éder Militão', tag: 'Real Madrid / Brasil', positions: ['ZAG', 'LD'] },
  // Zagueiros puros
  { name: 'Virgil van Dijk', tag: 'Liverpool / Holanda', positions: ['ZAG'] },
  { name: 'Thiago Silva', tag: 'Monstro / Brasil', positions: ['ZAG'] },
  { name: 'Beckenbauer', tag: 'Kaiser / Alemanha', positions: ['ZAG', 'VOL'] },
  { name: 'Puyol', tag: 'Barcelona / Capitão', positions: ['ZAG', 'LD'] },
  { name: 'Rúben Dias', tag: 'Man City / Portugal', positions: ['ZAG'] },
  { name: 'Gustavo Gómez', tag: 'Palmeiras / Xerife', positions: ['ZAG'] },
  { name: 'Cannavaro', tag: 'Bola de Ouro / Itália', positions: ['ZAG'] },
  { name: 'Saliba', tag: 'Arsenal / França', positions: ['ZAG'] },
  { name: 'Pepe', tag: 'Portugal / Xerifão', positions: ['ZAG'] },
  // Volantes e Meias polivalentes
  { name: 'Casemiro (Auge)', tag: 'Real Madrid / Tanque', positions: ['VOL'] },
  { name: 'Rodri', tag: 'Man City / Bola de Ouro', positions: ['VOL', 'MEI'] },
  { name: 'N\'Golo Kanté', tag: 'França / Pulmão', positions: ['VOL', 'MEI'] },
  { name: 'Joshua Kimmich', tag: 'Bayern / Polivalente', positions: ['VOL', 'LD', 'MEI'] },
  { name: 'Federico Valverde', tag: 'Real Madrid / Motor', positions: ['MEI', 'VOL', 'PD'] },
  { name: 'Toni Kroos', tag: 'Real Madrid / Precisão', positions: ['VOL', 'MEI'] },
  { name: 'Andrea Pirlo', tag: 'Itália / Maestro', positions: ['VOL', 'MEI'] },
  { name: 'Bruno Guimarães', tag: 'Newcastle / Brasil', positions: ['VOL', 'MEI'] },
  { name: 'Zinédine Zidane', tag: 'França / Lenda', positions: ['MEI'] },
  { name: 'Andrés Iniesta', tag: 'Barcelona / Espanha', positions: ['MEI', 'PE'] },
  { name: 'Luka Modrić', tag: 'Real Madrid / Croácia', positions: ['MEI', 'VOL'] },
  { name: 'Kevin De Bruyne', tag: 'Man City / Assistências', positions: ['MEI', 'PD'] },
  { name: 'Kaká', tag: 'Milan / Bola de Ouro', positions: ['MEI', 'CA'] },
  { name: 'Zico', tag: 'Flamengo / Galinho', positions: ['MEI'] },
  { name: 'Jude Bellingham', tag: 'Real Madrid / Polivalente', positions: ['MEI', 'VOL', 'CA'] },
  { name: 'Xavi Hernández', tag: 'Barcelona / Maestro', positions: ['MEI', 'VOL'] },
  { name: 'Arrascaeta', tag: 'Flamengo / Uruguai', positions: ['MEI', 'PE'] },
  { name: 'Bernardo Silva', tag: 'Man City / Polivalente', positions: ['MEI', 'PD'] },
  // Atacantes, Pontas e Polivalentes ofensivos
  { name: 'Lionel Messi', tag: '8 Bolas de Ouro', positions: ['PD', 'MEI', 'CA'] },
  { name: 'Cristiano Ronaldo', tag: 'CR7 / Mr. Champions', positions: ['CA', 'PE', 'PD'] },
  { name: 'Pelé', tag: 'Rei do Futebol', positions: ['CA', 'MEI'] },
  { name: 'Diego Maradona', tag: 'Argentina / Lenda', positions: ['MEI', 'CA'] },
  { name: 'Johan Cruyff', tag: 'Futebol Total', positions: ['CA', 'MEI', 'PE'] },
  { name: 'Ronaldinho Gaúcho', tag: 'O Bruxo', positions: ['PE', 'MEI'] },
  { name: 'Neymar (Auge)', tag: 'Barcelona / Santos', positions: ['PE', 'MEI'] },
  { name: 'Ronaldo Fenômeno', tag: 'R9 / Brasil', positions: ['CA'] },
  { name: 'Romário', tag: 'Baixinho / Área', positions: ['CA'] },
  { name: 'Kylian Mbappé', tag: 'Real Madrid / França', positions: ['PE', 'CA'] },
  { name: 'Vinícius Jr', tag: 'Real Madrid / Brasil', positions: ['PE'] },
  { name: 'Erling Haaland', tag: 'Man City / Cometa', positions: ['CA'] },
  { name: 'Mohamed Salah', tag: 'Liverpool / Egito', positions: ['PD'] },
  { name: 'Lamine Yamal', tag: 'Barcelona / Joia', positions: ['PD'] },
  { name: 'Rodrygo', tag: 'Real Madrid / Polivalente', positions: ['PD', 'PE', 'CA'] },
  { name: 'Raphinha', tag: 'Barcelona / Polivalente', positions: ['PD', 'PE', 'MEI'] },
  { name: 'Thierry Henry', tag: 'Arsenal / França', positions: ['CA', 'PE'] },
  { name: 'Garrincha', tag: 'Anjo das Pernas Tortas', positions: ['PD'] },
  { name: 'Luis Suárez', tag: 'Uruguai / Pistoleiro', positions: ['CA'] },
  { name: 'Karim Benzema', tag: 'Bola de Ouro / França', positions: ['CA'] },
  { name: 'Rivaldo', tag: 'Bola de Ouro / Penta', positions: ['MEI', 'PE', 'CA'] },
  { name: 'Hulk', tag: 'Atlético-MG / Força', positions: ['PD', 'CA'] },
  { name: 'Adriano Imperador', tag: 'Inter / Flamengo', positions: ['CA'] }
];

module.exports = { PAIR_GROUPS_DB, DRAFT_POOL, FULL_FOOTBALL_SLOTS, FULL_FOOTBALL_PLAYERS };
