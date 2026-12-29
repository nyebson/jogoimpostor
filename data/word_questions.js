// Banco do modo híbrido: Palavra + Pergunta (3 perguntas por par!)
// Civis recebem `civil`, Impostor recebe `impostor` (palavras parecidas) — modo às cegas.
// A cada rodada (até 3), o jogo faz uma pergunta cuja resposta soa compatível para ambas as palavras!

const WORD_QUESTIONS_DB = [
  // ==================== FUTEBOL (20 pares × 3 perguntas = 60 perguntas) ====================
  {
    theme: 'futebol',
    civil: 'Lionel Messi',
    impostor: 'Cristiano Ronaldo',
    questions: [
      'Em qual país ele mais brilhou na carreira?',
      'Qual número ou característica mais define ele?',
      'Com qual palavra você descreveria o estilo dele?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Pelé',
    impostor: 'Maradona',
    questions: [
      'Qual imagem vem primeiro na cabeça quando falam nele?',
      'Qual geração mais venera esse jogador?',
      'Qual qualidade em campo mais impressionava?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Neymar',
    impostor: 'Vinícius Jr',
    questions: [
      'O que ele faz em campo que mais irrita os adversários?',
      'Qual momento da carreira dele você lembra primeiro?',
      'Onde ele joga melhor no ataque?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Ronaldinho Gaúcho',
    impostor: 'Ronaldo Fenômeno',
    questions: [
      'Qual clube europeu mais marcou a fase mágica dele?',
      'Qual adjetivo resume ele em campo?',
      'Qual título com a Seleção mais lembra ele?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Flamengo',
    impostor: 'Corinthians',
    questions: [
      'Qual cor mais simboliza esse clube?',
      'Qual é a maior força desse time em casa?',
      'Qual título recente ou histórico vem primeiro à cabeça?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Palmeiras',
    impostor: 'São Paulo',
    questions: [
      'Qual palavra define a fase histórica desse clube?',
      'O que o torcedor rival mais zoa ou teme nele?',
      'Qual competição ele mais gosta de jogar?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Grêmio',
    impostor: 'Internacional',
    questions: [
      'Qual característica marca a identidade desse clube?',
      'Qual jogador ídolo você associa logo a ele?',
      'Qual rivalidade ou jogo grande resume esse time?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Real Madrid',
    impostor: 'Barcelona',
    questions: [
      'Qual craque histórico define esse clube?',
      'Em qual torneio ele mais chama atenção?',
      'Qual palavra resume o DNA desse time?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Manchester City',
    impostor: 'Liverpool',
    questions: [
      'Qual a principal marca desse time nos últimos anos?',
      'Qual treinador vem primeiro à mente?',
      'Qual cor ou símbolo lembra esse clube?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Maracanã',
    impostor: 'Morumbis',
    questions: [
      'Que tipo de jogo você imagina acontecendo lá?',
      'Qual sensação dá assistir uma final nesse estádio?',
      'Qual detalhe físico ou visual chama atenção lá?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Libertadores',
    impostor: 'Champions League',
    questions: [
      'Qual clima/ambiente marca esse campeonato?',
      'Qual palavra define um mata-mata nele?',
      'Qual horário ou dia você associa a assistir ele?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Pênalti',
    impostor: 'Falta na entrada da área',
    questions: [
      'O que passa pela cabeça de quem vai bater?',
      'Qual a reação da torcida no segundo anterior?',
      'Qual jogador você escolheria para cobrar?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'VAR',
    impostor: 'Bandeirinha',
    questions: [
      'Qual sentimento a torcida sente quando ele entra em ação?',
      'Qual tipo de lance mais depende dele?',
      'Qual crítica mais fazem ao trabalho dele?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Cartão Amarelo',
    impostor: 'Cartão Vermelho',
    questions: [
      'Qual lance clássico provoca isso?',
      'Como o jogador reage imediatamente após levar?',
      'Como o técnico reage na beira do campo?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Goleiro',
    impostor: 'Zagueiro',
    questions: [
      'Qual equipamento ou característica ajuda mais na posição?',
      'O que acontece quando ele falha num jogo grande?',
      'Qual jogador é referência nessa função?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Pep Guardiola',
    impostor: 'Carlo Ancelotti',
    questions: [
      'Qual gesto ou postura dele na beira do campo é clássica?',
      'Qual estilo de time ele costuma montar?',
      'Em qual liga ele mais provou seu valor?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Mbappé',
    impostor: 'Haaland',
    questions: [
      'Qual atributo físico mais assusta os defensores?',
      'Em que tipo de jogada ele é quase imparável?',
      'Qual seleção ou país ele representa?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Rogério Ceni',
    impostor: 'Marcos',
    questions: [
      'Qual defesa ou momento eternizou esse ídolo?',
      'Qual virtude fora debaixo das traves ele tinha?',
      'Em qual década ele teve seu auge?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Bicicleta',
    impostor: 'Voleio',
    questions: [
      'O que precisa acontecer para esse gol sair bonito?',
      'Qual craque você imagina acertando esse lance?',
      'Qual o maior risco de tentar isso no jogo?'
    ]
  },
  {
    theme: 'futebol',
    civil: 'Copa do Mundo',
    impostor: 'Copa América',
    questions: [
      'Qual memória de assistir com amigos/família vem primeiro?',
      'Qual seleção sempre entra como uma das favoritas?',
      'O que torna esse torneio diferente de um campeonato de pontos corridos?'
    ]
  },

  // ==================== GERAL (14 pares × 3 perguntas = 42 perguntas) ====================
  {
    theme: 'geral',
    civil: 'Pizza',
    impostor: 'Hambúrguer',
    questions: [
      'Qual o melhor horário/ocasião para pedir isso?',
      'Qual ingrediente não pode faltar de jeito nenhum?',
      'O que combina melhor para beber junto?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Praia',
    impostor: 'Piscina',
    questions: [
      'O que você nunca esquece de levar para lá?',
      'Qual o ponto mais chato de ir nesse lugar?',
      'Qual o melhor horário do dia para ficar lá?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Cachorro',
    impostor: 'Gato',
    questions: [
      'Qual comportamento fofo ele mais faz em casa?',
      'Qual o maior trabalho de cuidar de um?',
      'Onde ele mais gosta de dormir?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Netflix',
    impostor: 'YouTube',
    questions: [
      'Em que momento do dia você mais abre isso?',
      'Qual tipo de conteúdo você mais assiste lá?',
      'Qual a coisa mais irritante nessa plataforma?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Café',
    impostor: 'Chá',
    questions: [
      'Em qual período do dia mais combina?',
      'Qual acompanhamento fica perfeito junto?',
      'Você prefere quente ou gelado, forte ou leve?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Instagram',
    impostor: 'TikTok',
    questions: [
      'O que mais faz você perder tempo lá dentro?',
      'Qual tipo de pessoa mais posta lá?',
      'Qual função dele você mais usa?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Batman',
    impostor: 'Homem de Ferro',
    questions: [
      'Qual a maior arma ou recurso dele?',
      'Qual traço de personalidade mais define ele?',
      'Em que tipo de ambiente ele age melhor?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Churrasco',
    impostor: 'Feijoada',
    questions: [
      'Qual dia da semana mais combina com isso?',
      'Qual acompanhamento não pode faltar no prato?',
      'O que dá mais sono depois de comer?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Avião',
    impostor: 'Ônibus',
    questions: [
      'Qual a parte mais chata dessa viagem?',
      'O que você leva na mochila para passar o tempo?',
      'Qual assento você prefere escolher?'
    ]
  },
  {
    theme: 'geral',
    civil: 'PlayStation',
    impostor: 'Xbox',
    questions: [
      'Qual jogo exclusivo ou clássico lembra ele?',
      'Qual detalhe do controle ou aparelho você gosta mais?',
      'Qual geração dele foi mais marcante?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Cinema',
    impostor: 'Show / Festival',
    questions: [
      'O que mais estraga a experiência nesse lugar?',
      'Qual item ou comida você costuma comprar lá?',
      'Com quem é mais legal ir?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Coxinha',
    impostor: 'Pastel',
    questions: [
      'Em que lugar você mais costuma comer isso?',
      'Qual recheio é o clássico imbatível?',
      'Qual molho ou bebida combina mais?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Sertanejo',
    impostor: 'Pagode',
    questions: [
      'Qual ambiente mais toca esse estilo?',
      'Sobre o que as letras mais falam?',
      'Qual instrumento ou som você lembra primeiro?'
    ]
  },
  {
    theme: 'geral',
    civil: 'Açaí',
    impostor: 'Sorvete',
    questions: [
      'Qual adicional/cobertura não pode faltar?',
      'Em que clima dá mais vontade de tomar?',
      'No copo ou na tigela/casquinha?'
    ]
  }
];

module.exports = { WORD_QUESTIONS_DB };
