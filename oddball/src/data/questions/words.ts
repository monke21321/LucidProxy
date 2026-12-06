import { defineQuestions } from '@/lib/game/define';

export const words = defineQuestions('words', [
  {
    id: 'words-greek-letters',
    prompt: 'Name a letter of the Greek alphabet',
    obvious: `Alpha; Beta; Omega; Delta; Pi; Gamma; Sigma`,
    offbeat: `Theta; Lambda; Epsilon; Kappa; Zeta; Phi; Mu; Psi; Chi`,
    obscure: `Omicron; Rho; Tau; Iota; Eta`,
    oddball: `Xi; Upsilon; Nu`,
    traps: {
      'Digamma|Koppa|Sampi|San|Stigma': 'An archaic letter — not in the modern 24.',
    },
  },
  {
    id: 'words-nato-alphabet',
    prompt: 'Name a code word from the NATO phonetic alphabet',
    obvious: `Alfa|Alpha; Bravo; Charlie; Delta; Echo; Foxtrot; Tango; Zulu`,
    offbeat: `Romeo; Juliett|Juliet; Sierra; Hotel; Lima; Mike; Oscar; Victor; Whiskey|Whisky; X-ray|Xray;
      Yankee`,
    obscure: `India; Golf; November; Papa; Kilo`,
    oddball: `Uniform; Quebec`,
    traps: {
      'Able|Baker|Dog|Easy|Fox|George|How|Item|Jig|King|Love|Nan|Oboe|Peter|Queen|Roger|Sugar|Tare|Uncle|William|Yoke|Zebra':
        'From an older, pre-NATO spelling alphabet!',
    },
  },
  {
    id: 'words-collective-nouns',
    prompt: 'Name a collective noun for a group of animals',
    hint: "Just the noun is fine — 'a ___ of …' works too.",
    beforeOf: true,
    obvious: `Flock; Herd; Pack; School; Swarm; Pride; Murder`,
    offbeat: `Pod; Gaggle; Colony; Litter; Hive; Parliament; Troop; Brood; Clutch; Shoal; Bevy; Drove; Army; Mob;
      Nest; Team; Band; Crash`,
    obscure: `Tower; Dazzle; Bloat; Business; Unkindness; Murmuration; Convocation; Romp; Prickle; Leap; Ambush;
      Streak; Cauldron; Mischief; Skulk; Sleuth|Sloth; Raft; Charm; Kaleidoscope; Smack|Bloom; Bask; Knot;
      Parade; Memory; Scurry|Drey|Dray; Wake; Kettle; Gam; Clowder; Kindle; Flamboyance; Coalition; Covey;
      Waddle; Huddle; Rookery; Cackle; Conspiracy; Float; Paddling; Skein; Trip; Cast; Siege; Sounder`,
    oddball: `Exaltation; Shrewdness; Implausibility; Pandemonium; Ostentation|Muster; Cete; Rhumba; Labour|Labor;
      Congregation; Lounge; Quiver; Intrusion; Bouquet; Nye|Nide; Descent; Host; Stand; Bale; Dule; Zeal; Bed;
      Chattering`,
    traps: {
      'Group|Bunch|Lot|Crowd|Gang of|Load|Pile|Family': 'Too generic — be more poetic!',
    },
  },
  {
    id: 'words-baby-animals',
    prompt: 'Name a word for a baby animal',
    obvious: `Puppy|Pup; Kitten; Calf; Cub; Chick; Lamb`,
    offbeat: `Foal; Piglet; Duckling; Fawn; Joey; Tadpole|Polliwog; Kid; Bunny; Baby`,
    obscure: `Gosling; Cygnet; Colt; Filly; Kit; Owlet; Eaglet; Hatchling; Fry; Larva|Larvae; Nymph; Caterpillar;
      Leveret; Cria; Heifer; Whelp; Squab; Poult; Elver; Yearling; Fledgling|Nestling; Kitling`,
    oddball: `Spat; Eyas|Eyass; Shoat; Pullet; Cockerel; Squeaker; Pinkie|Pinky; Parr; Smolt; Alevin; Fingerling;
      Keet; Puggle; Hoglet; Codling; Wriggler; Weaner`,
    traps: {
      'Infant|Toddler|Child|Kiddo': "That's for humans!",
    },
  },
  {
    id: 'words-palindromes',
    prompt: 'Name a word that reads the same backwards',
    hint: 'Single words, names included.',
    obvious: `Racecar|Race car; Level; Radar; Kayak; Mom; Dad; Noon; Wow; Civic; Madam; Bob`,
    offbeat: `Refer; Rotor; Tenet; Stats; Peep; Pop; Eye; Did; Deed; Sees; Solos; Anna; Hannah; Otto; Nun; Tot; Gig;
      Pup; Ewe; Toot; Mum; Sis; Gag; Tat; Pip; Bib; Dud; Kook; Sagas; Minim; Redder; Ada; Eve`,
    obscure: `Reviver; Rotator; Repaper; Deified; Redivider; Shahs; Stets; Ere; Aha; Huh; Yay; Nan; Ava; Elle;
      Eke`,
    oddball: `Detartrated; Tattarrattat; Aibohphobia; Rotavator; Saippuakivikauppias; Kinnikinnik; Malayalam;
      Murdrum; Reifier; Alula`,
  },
  {
    id: 'words-zodiac',
    prompt: 'Name a sign of the Western zodiac',
    note: 'Ophiuchus, the serpent-bearer, is the "thirteenth sign" the Sun passes through.',
    obvious: `Leo; Aries; Scorpio; Gemini; Virgo`,
    offbeat: `Cancer; Taurus; Libra; Pisces`,
    obscure: `Sagittarius; Capricorn; Aquarius`,
    oddball: `Ophiuchus`,
    traps: {
      'Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig': "That's from the Chinese zodiac.",
    },
  },
  {
    id: 'words-spanish-numbers',
    prompt: 'Name a number from one to ten in Spanish',
    obvious: `Uno; Dos; Tres`,
    offbeat: `Cuatro; Cinco; Diez`,
    obscure: `Seis; Siete; Ocho`,
    oddball: `Nueve`,
    traps: {
      'Un|Deux|Trois|Quatre|Cinq|Six|Sept|Huit|Neuf|Dix': "That's French!",
      'Due|Tre|Quattro|Sei|Sette|Otto|Nove|Dieci': "That's Italian!",
      'Cero|Once|Doce': 'Right language, wrong range.',
    },
  },
  {
    id: 'words-punctuation',
    prompt: 'Name a punctuation mark or typographic symbol',
    obvious: `Period|Full stop|Dot; Comma; Question mark; Exclamation mark|Exclamation point; Apostrophe`,
    offbeat: `Colon; Semicolon; Quotation marks|Quotation mark|Quotes|Quote marks|Inverted commas|Speech marks;
      Hyphen; Dash; Parentheses|Parenthesis|Brackets|Round brackets; Ellipsis|Dot dot dot`,
    obscure: `Slash|Forward slash|Solidus|Virgule|Oblique; Square brackets; Braces|Curly brackets|Curly braces;
      Em dash; En dash; Angle brackets|Chevrons; Asterisk; Ampersand; Backslash; Bullet|Bullet point;
      At sign|At symbol; Hash|Hashtag|Pound sign|Number sign|Octothorpe; Underscore`,
    oddball: `Interrobang; Guillemets|Guillemet; Pilcrow|Paragraph mark; Section sign; Caret; Tilde;
      Pipe|Vertical bar; Interpunct|Middle dot; Irony mark; Obelus; Dagger|Obelisk; Double dagger;
      Prime; Inverted question mark; Inverted exclamation mark; Asterism; Manicule|Index;
      Percontation point; Hedera|Floral heart`,
  },
  {
    id: 'words-phobias',
    prompt: 'Name a phobia',
    hint: 'Type the "-phobia" word itself.',
    obvious: `Arachnophobia; Claustrophobia; Acrophobia; Agoraphobia`,
    offbeat: `Aerophobia|Aviophobia; Nyctophobia; Ophidiophobia; Trypophobia; Coulrophobia; Glossophobia;
      Mysophobia|Germophobia; Hemophobia|Haemophobia; Trypanophobia; Emetophobia; Cynophobia; Thanatophobia;
      Hydrophobia|Aquaphobia; Nomophobia; Social phobia`,
    obscure: `Triskaidekaphobia; Arachibutyrophobia; Hippopotomonstrosesquippedaliophobia; Ailurophobia;
      Astraphobia|Brontophobia; Pyrophobia; Thalassophobia; Chronophobia; Gephyrophobia; Entomophobia;
      Ornithophobia; Dentophobia|Odontophobia; Iatrophobia; Nosophobia; Somniphobia|Hypnophobia; Pogonophobia;
      Philophobia; Gamophobia; Selenophobia; Heliophobia; Phonophobia; Technophobia; Atychiphobia;
      Necrophobia`,
    oddball: `Paraskevidekatriaphobia; Hexakosioihexekontahexaphobia; Pteronophobia; Turophobia; Omphalophobia;
      Xanthophobia; Chorophobia; Ergophobia; Bibliophobia; Papyrophobia; Koumpounophobia; Lachanophobia;
      Phobophobia; Ablutophobia; Alektorophobia; Mageirocophobia; Nephophobia; Siderodromophobia;
      Ombrophobia; Chionophobia; Spectrophobia; Catoptrophobia; Ergasiophobia; Pediophobia; Automatonophobia`,
    traps: {
      'Fear|Phobia|Fear of spiders|Fear of heights|Fear of the dark': 'Give us the "-phobia" word itself!',
    },
  },
]);
