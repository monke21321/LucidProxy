import { defineQuestions } from '@/lib/game/define';

export const sport = defineQuestions('sport', [
  {
    id: 'sport-summer-olympics',
    prompt: 'Name a sport that has been part of the Summer Olympics',
    hint: 'At any Games, past or present.',
    note: 'Tug of war was an Olympic event from 1900 to 1920.',
    obvious: `Swimming; Athletics|Track and field|Track; Gymnastics; Basketball; Football|Soccer; Tennis;
      Volleyball; Boxing`,
    offbeat: `Cycling; Rowing; Diving; Fencing; Archery; Judo; Wrestling; Weightlifting; Sailing;
      Equestrian|Horse riding|Dressage|Show jumping|Eventing; Shooting; Table tennis|Ping pong; Badminton;
      Handball; Field hockey|Hockey; Water polo; Golf; Rugby|Rugby sevens; Triathlon; Taekwondo|Tae kwon do;
      Beach volleyball; Skateboarding; Surfing; BMX; Marathon; Sprinting|Sprint|100 metres|100m`,
    obscure: `Canoeing|Canoe|Kayaking|Kayak|Canoe sprint|Canoe slalom; Modern pentathlon|Pentathlon;
      Sport climbing|Climbing|Rock climbing; Breaking|Breakdancing; Artistic swimming|Synchronized swimming|Synchronised swimming;
      Trampoline|Trampolining; Rhythmic gymnastics; Marathon swimming|Open water swimming; Karate; Baseball;
      Softball; Mountain biking; Decathlon; Heptathlon; Pole vault; Javelin; Discus; Hammer throw; Shot put;
      Long jump; High jump; Triple jump; Hurdles; Steeplechase; Race walking|Racewalking; Relay`,
    oddball: `Tug of war; Croquet; Polo; Lacrosse; Cricket; Jeu de paume|Real tennis; Rackets|Racquets;
      Motorboating|Powerboating; Basque pelota|Pelota; Roque; Rope climbing; Live pigeon shooting;
      Plunge for distance; Standing long jump; Club swinging; Underwater swimming; Obstacle swimming`,
    traps: {
      'Squash|Flag football': 'Coming at LA 2028 — but it has not been contested yet.',
      'Chess|Esports|Darts|Bowling|Snooker|Pool|Billiards|Netball|Pickleball':
        'Not an Olympic sport (at least not yet).',
      'Art|Art competitions|Painting': 'Medals were awarded for art from 1912 to 1948 — but it is not a sport!',
      'Skiing|Ice hockey|Figure skating|Curling|Bobsleigh|Snowboarding|Luge':
        "That's a Winter Olympic sport.",
    },
  },
  {
    id: 'sport-winter-olympics',
    prompt: 'Name a Winter Olympic sport or discipline',
    obvious: `Alpine skiing|Skiing|Downhill; Ice hockey|Hockey; Figure skating; Snowboarding`,
    offbeat: `Speed skating; Bobsleigh|Bobsled; Curling; Luge; Ski jumping; Biathlon;
      Cross-country skiing|Cross country skiing`,
    obscure: `Skeleton; Freestyle skiing|Moguls|Aerials|Slopestyle|Halfpipe|Ski cross;
      Short track|Short track speed skating; Nordic combined; Ice dance|Ice dancing; Big air;
      Slalom|Giant slalom|Super-G|Super G; Snowboard cross`,
    oddball: `Ski mountaineering|Skimo; Military patrol; Pairs skating; Team pursuit; Mass start; Parallel giant slalom`,
    traps: {
      'Sledding|Snowball fight|Ice fishing|Snowman building|Tobogganing':
        'Fun — but not on the Olympic programme.',
    },
  },
  {
    id: 'sport-chess-terms',
    prompt: 'Name a chess term or opening',
    obvious: `Checkmate|Mate; Check; Stalemate; Castling|Castle`,
    offbeat: `Gambit; Promotion|Pawn promotion|Queening; En passant; Opening; Endgame; Sacrifice|Sac; Blunder;
      Grandmaster|GM; Fork; Pin; Draw; Resign|Resignation; Queen's Gambit; Sicilian|Sicilian Defence|Sicilian Defense`,
    obscure: `Skewer; Discovered attack|Discovered check; Double check; Fianchetto; Zugzwang; Tempo; Rank;
      File; Diagonal; Middlegame; Elo|Elo rating; Smothered mate; Back rank mate|Back-rank mate;
      Fool's mate; Scholar's mate; Perpetual check|Perpetual; Threefold repetition|Repetition;
      Fifty-move rule|50 move rule; Underpromotion; Isolated pawn; Passed pawn; Doubled pawns; Outpost;
      Opposition; Ruy Lopez|Spanish|Spanish Game; French Defence|French Defense|French;
      Caro-Kann|Caro Kann; King's Indian|Kings Indian Defence; London System|London;
      Italian Game|Giuoco Piano|Italian; English Opening|English; King's Gambit; Scandinavian|Scandinavian Defence`,
    oddball: `Zwischenzug; J'adoube; Patzer; Kibitzer|Kibitz; Luft; Prophylaxis; Desperado; Windmill; Swindle;
      Hanging pawns; Minority attack; Bongcloud; Fortress; Lucena position|Lucena; Philidor position|Philidor;
      Triangulation; Hypermodern; Poisoned pawn; Greek gift; Rook lift; Battery; Overloading; Deflection;
      Decoy; Interference; X-ray; Epaulette mate; Anastasia's mate; Boden's mate; Arabian mate;
      Dutch Defence|Dutch; Pirc|Pirc Defence; Alekhine's Defence|Alekhine; Nimzo-Indian; Grunfeld; Benoni;
      Slav|Slav Defence; Evans Gambit; Vienna Game|Vienna`,
    traps: {
      'King|Queen|Rook|Bishop|Knight|Pawn': "That's a piece — we're after a term or opening.",
    },
  },
  {
    id: 'sport-card-games',
    prompt: 'Name a card game you can play with a standard deck',
    obvious: `Poker; Blackjack|Twenty-one|21; Solitaire|Klondike|Patience; Go Fish; Rummy; War`,
    offbeat: `Gin rummy|Gin; Bridge; Hearts; Spades; Crazy eights; Snap; Old maid; Texas hold 'em|Texas holdem|Holdem;
      Cribbage; Euchre; Canasta; Speed; Spit; Slapjack; Egyptian ratscrew|Egyptian rat screw|ERS;
      Cheat|BS|I doubt it; Spoons; President; Baccarat`,
    obscure: `Pinochle; Whist; Kings in the corner; Pyramid; FreeCell|Free cell; Spider solitaire|Spider;
      Durak; Briscola; Scopa; Oh Hell|Oh Heck; Nertz|Nerts; Omaha; Five card draw; Seven card stud;
      Rummy 500|500 rum; Mau Mau; Skat; Belote; Beggar my neighbour|Beggar thy neighbor;
      Concentration|Memory|Pairs; Golf; Thirty-one|31|Scat; Pitch; Hand and foot; Pontoon; Cassino; Piquet;
      Bezique; Sheepshead|Schafkopf`,
    oddball: `Bourre; Bouillotte; Cuarenta; Tute; Truco; Mus; Sueca; Bisca; Jass; Klaverjas;
      Kaluki|Kalooki; Écarté|Ecarte; Faro; Loo; Ombre; Napoleon|Nap; Pope Joan; Speculation;
      Shithead|Palace|Karma; Tien Len|Thirteen; Big Two|Choh Dai Di; Pusoy dos; Bura; Thousand|1000;
      Twenty-eight|28; Twenty-nine|29; Teen Patti; Rang; Kemps; Ninety-nine|99; Calypso`,
    traps: {
      'Uno|Phase 10|Skip-Bo|Exploding Kittens|Magic: The Gathering|Magic|Pokemon|Yu-Gi-Oh|Cards Against Humanity|Dutch Blitz|Rook|Tichu':
        'A great card game, but it needs its own special deck.',
    },
  },
  {
    id: 'sport-board-games',
    prompt: 'Name a board game',
    obvious: `Chess; Checkers|Draughts; Monopoly; Scrabble; Clue|Cluedo; Risk; Sorry; Candy Land|Candyland;
      Chutes and Ladders|Snakes and Ladders; Battleship; Connect Four|Connect 4; The Game of Life|Life;
      Trivial Pursuit`,
    offbeat: `Backgammon; Go|Weiqi|Baduk; Catan|Settlers of Catan; Ticket to Ride; Mouse Trap; Operation;
      Parcheesi|Ludo|Pachisi; Mancala; Othello|Reversi; Stratego; Guess Who; Chinese checkers; Trouble;
      Pictionary; Mastermind; Carcassonne; Pandemic; Yahtzee`,
    obscure: `Azul; Wingspan; Terraforming Mars; 7 Wonders|Seven Wonders; Splendor; Codenames; Gloomhaven;
      Twilight Struggle; Agricola; Puerto Rico; Power Grid; Diplomacy; Axis and Allies; Shogi; Xiangqi|Chinese chess;
      Mahjong; Dominoes; Blokus; Qwirkle; Rummikub; Hive; Santorini; Patchwork; Root; Scythe; Brass;
      Dominion; Kingdomino; Cranium; Boggle; Scattergories; Aggravation; Hungry Hungry Hippos;
      Nine men's morris|Mill; Halma`,
    oddball: `Hnefatafl|Tafl; Senet; Royal Game of Ur|Game of Ur|Ur; Mehen; Patolli; Fanorona; Bao; Oware|Awale;
      Konane; Pente; Gomoku; Hex; Tablut; Alquerque; Surakarta; Janggi|Korean chess; Makruk|Thai chess;
      Shatranj; Chaturanga; Liubo; Puluc; Bul; Kalah; Fox and geese; Ludus latrunculorum; Twixt; Abalone;
      Onitama; Tzolk'in|Tzolkin; Caylus; El Grande; Tigris and Euphrates; Brass Birmingham; Spirit Island;
      Arkham Horror; Twilight Imperium; Through the Ages; Concordia; Great Western Trail; Ark Nova`,
    traps: {
      'Poker|Blackjack|Uno|Solitaire': "That's a card game.",
      'Charades|Twister|Jenga': 'Fun, but no board in sight.',
    },
  },
  {
    id: 'sport-martial-arts',
    prompt: 'Name a martial art or combat sport',
    obvious: `Karate; Judo; Taekwondo|Tae kwon do; Kung fu; Boxing; Jiu-jitsu|Jiu jitsu|Brazilian jiu-jitsu|BJJ|Jujutsu`,
    offbeat: `Muay Thai|Thai boxing; Krav Maga; Aikido; Kickboxing; Wrestling; MMA|Mixed martial arts;
      Capoeira; Kendo; Tai chi|Tai chi chuan; Sumo; Wing Chun; Fencing`,
    obscure: `Hapkido; Sambo; Savate; Silat|Pencak silat; Eskrima|Kali|Arnis; Systema; Kyokushin;
      Jeet Kune Do; Kalaripayattu|Kalari; Shaolin kung fu|Shaolin; Sanda|Sanshou; Iaido; Kyudo; Ninjutsu;
      Lethwei; Pankration; Bojutsu; Shorinji Kempo; Kenpo|Kempo; Vale tudo; Glima; Bartitsu`,
    oddball: `Vovinam; Bokator; Krabi Krabong; Dambe; Laamb|Senegalese wrestling; Gatka; Kudo; Baguazhang|Bagua;
      Xingyiquan|Xingyi; Hung Gar; Choy Li Fut; Naginatajutsu|Naginata; Bataireacht; Canne de combat;
      Jogo do pau; Schwingen; Yağlı güreş|Oil wrestling; Kurash; Bökh|Mongolian wrestling; Ssireum; Tahtib;
      Zulu stick fighting|Nguni stick fighting; Kajukenbo; Shuai jiao; Kushti|Pehlwani; Lucha libre`,
  },
  {
    id: 'sport-ball-sports',
    prompt: 'Name a sport played with a ball',
    obvious: `Football|Soccer; Basketball; Baseball; Tennis; Golf; Volleyball; American football|Gridiron;
      Cricket; Rugby`,
    offbeat: `Bowling|Ten-pin bowling|Tenpin bowling; Softball; Handball; Water polo; Table tennis|Ping pong;
      Squash; Pool; Billiards; Snooker; Lacrosse; Field hockey; Dodgeball; Kickball; Racquetball;
      Beach volleyball; Netball; Polo; Pickleball; Croquet; Bocce|Boules|Petanque|Pétanque; Padel|Paddle tennis`,
    obscure: `Hurling; Gaelic football; Australian rules football|Aussie rules|AFL; Sepak takraw; Jai alai|Pelota;
      Korfball; Rounders; Lawn bowls|Bowls; Bandy; Floorball; Futsal; Goalball; Teqball; Tchoukball;
      Quadball|Quidditch; Kin-ball|Kinball; Roundnet|Spikeball; Four square; Tetherball; Wiffle ball; Stickball;
      Skee-ball|Skeeball; Fives|Eton fives; Real tennis|Court tennis; Rackets|Racquets; Shinty; Camogie`,
    oddball: `Calcio storico; Bossaball; Footvolley; Underwater rugby; Canoe polo; Cycle ball|Radball; Horseball;
      Pato; Chinlone; Kemari; Cuju; Ulama; Lagori|Pittu; Pesapallo|Finnish baseball; Lapta; Oina; Knattleikr;
      Ball badminton; Throwball; Pelota mixteca; Hornussen; Kilikiti`,
    traps: {
      Badminton: 'Played with a shuttlecock, not a ball.',
      'Ice hockey|Hockey': 'If you mean ice hockey, that is played with a puck.',
      'Ultimate|Frisbee|Ultimate frisbee|Disc golf': "That's a disc!",
      Cornhole: 'Beanbags, not balls.',
      Curling: 'Stones, not balls.',
      Buzkashi: "Buzkashi famously isn't played with a ball.",
    },
  },
]);
