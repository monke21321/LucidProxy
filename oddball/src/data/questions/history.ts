import { defineQuestions } from '@/lib/game/define';

export const history = defineQuestions('history', [
  {
    id: 'hist-us-presidents',
    prompt: 'Name a president of the United States',
    hint: 'Surnames work — unless two presidents share one.',
    obvious: `George Washington|Washington; Abraham Lincoln|Lincoln|Abe Lincoln; Barack Obama|Obama;
      Donald Trump|Trump; Joe Biden|Biden; John F. Kennedy|JFK|Kennedy|John Kennedy; Ronald Reagan|Reagan`,
    offbeat: `Thomas Jefferson|Jefferson; Franklin D. Roosevelt|FDR|Franklin Roosevelt|Roosevelt;
      Theodore Roosevelt|Teddy Roosevelt|Teddy|Roosevelt; Bill Clinton|Clinton;
      George W. Bush|George Bush|Bush|Dubya; George H. W. Bush|George HW Bush|Bush senior|Bush Sr|Bush;
      Jimmy Carter|Carter; Richard Nixon|Nixon; Dwight D. Eisenhower|Eisenhower|Ike; Harry S. Truman|Truman;
      John Adams|Adams; Andrew Jackson|Jackson; Ulysses S. Grant|Grant; Gerald Ford|Ford;
      Lyndon B. Johnson|LBJ|Lyndon Johnson|Johnson; Woodrow Wilson|Wilson; James Madison|Madison`,
    obscure: `James Monroe|Monroe; John Quincy Adams|JQA|Adams; Herbert Hoover|Hoover; Calvin Coolidge|Coolidge;
      William Howard Taft|Taft; William McKinley|McKinley; Andrew Johnson|Johnson; Grover Cleveland|Cleveland;
      Warren G. Harding|Harding; James K. Polk|Polk; Martin Van Buren|Van Buren`,
    oddball: `William Henry Harrison|Harrison; Benjamin Harrison|Harrison; John Tyler|Tyler;
      Zachary Taylor|Taylor; Millard Fillmore|Fillmore; Franklin Pierce|Pierce; James Buchanan|Buchanan;
      Rutherford B. Hayes|Hayes; James A. Garfield|Garfield; Chester A. Arthur|Chester Arthur|Arthur`,
    traps: {
      'Benjamin Franklin|Ben Franklin|Franklin|Alexander Hamilton|Hamilton|John Hancock':
        'A Founding Father, but never president.',
    },
  },
  {
    id: 'hist-ancient-wonders',
    prompt: 'Name one of the Seven Wonders of the Ancient World',
    obvious: `Great Pyramid of Giza|Great Pyramid|Pyramids|Pyramid of Giza|Pyramids of Giza|Pyramids of Egypt;
      Hanging Gardens of Babylon|Hanging Gardens; Colossus of Rhodes|Colossus`,
    offbeat: `Lighthouse of Alexandria|Pharos|Pharos of Alexandria; Statue of Zeus|Statue of Zeus at Olympia`,
    obscure: `Temple of Artemis|Temple of Artemis at Ephesus`,
    oddball: `Mausoleum at Halicarnassus|Mausoleum of Halicarnassus|Mausoleum`,
    traps: {
      'Great Wall|Great Wall of China|Colosseum|Machu Picchu|Petra|Taj Mahal|Christ the Redeemer|Chichen Itza':
        'One of the New Seven Wonders (2007) — not the ancient list.',
      'Stonehenge|Parthenon|Sphinx|Great Sphinx': 'Ancient and impressive, but not on the list.',
    },
  },
  {
    id: 'hist-greek-gods',
    prompt: 'Name a god, goddess or Titan from Greek mythology',
    obvious: `Zeus; Poseidon; Hades; Athena|Athene; Aphrodite; Apollo; Hera; Ares; Hermes`,
    offbeat: `Artemis; Dionysus|Dionysos; Hephaestus|Hephaistos; Demeter; Persephone|Kore; Eros; Nike; Pan;
      Gaia|Gaea; Cronus|Kronos; Hestia; Helios; Hecate|Hekate; Nemesis; Hypnos; Morpheus; Prometheus; Atlas`,
    obscure: `Selene; Eos; Nyx; Thanatos; Uranus|Ouranos; Rhea; Iris; Hebe; Asclepius|Asklepios; Tyche; Eris;
      Triton; Aeolus; Themis; Mnemosyne; Leto; Oceanus; Hyperion; Chaos; Boreas; Zephyrus|Zephyr;
      Heracles|Herakles|Hercules; Harmonia; Priapus; Tartarus; Erebus; Psyche`,
    oddball: `Tethys; Notus; Eurus; Phoebe; Coeus; Crius; Iapetus; Theia; Metis; Styx; Hemera; Aether; Phanes;
      Ananke; Chronos; Pontus; Nereus; Proteus; Thetis; Amphitrite; Hymen|Hymenaios; Momus; Plutus; Despoina;
      Enyo; Phobos; Deimos; Eileithyia; Peitho; Hesperus; Astraea; Dike; Eirene; Hygieia|Hygeia; Panacea;
      Achelous; Alpheus; Zelus; Kratos; Bia; Epimetheus; Menoetius`,
    traps: {
      'Jupiter|Juno|Neptune|Mars|Venus|Mercury|Minerva|Vulcan|Diana|Pluto|Bacchus|Cupid|Ceres|Vesta|Saturn|Janus':
        "That's the Roman name — try the Greek one!",
      'Medusa|Cyclops|Minotaur|Pegasus|Hydra': 'A monster or creature, not a god.',
      'Achilles|Perseus|Odysseus|Jason|Theseus': 'A mortal hero, not a god.',
    },
  },
  {
    id: 'hist-norse-gods',
    prompt: 'Name a god or goddess from Norse mythology',
    obvious: `Odin; Thor; Loki`,
    offbeat: `Freya|Freyja; Frigg|Frigga; Baldur|Balder|Baldr; Tyr; Heimdall|Heimdallr; Hel|Hela`,
    obscure: `Freyr|Frey; Njord|Njordr; Bragi; Idun|Idunn|Iduna; Vidar; Vali; Ullr|Uller; Forseti; Sif;
      Hodr|Hoder|Hod; Skadi; Mimir`,
    oddball: `Hoenir; Nanna; Eir; Sol|Sunna; Mani; Gefjon|Gefion; Saga; Var; Kvasir; Lofn; Sjofn; Snotra; Fulla;
      Gna; Hlin; Syn; Vor; Ran; Aegir; Jord|Jorth; Nott; Dagr; Delling; Hermod|Hermodr; Magni; Modi; Thrud`,
    traps: {
      Ymir: 'A primordial giant, not a god.',
      'Fenrir|Jormungandr|Sleipnir|Ratatoskr|Nidhogg': 'A creature of the myths, not a god.',
      'Valhalla|Asgard|Yggdrasil|Midgard|Bifrost': "That's a place (or tree), not a god.",
    },
  },
  {
    id: 'hist-roman-emperors',
    prompt: 'Name a Roman emperor',
    hint: 'Western or Eastern empire.',
    obvious: `Augustus|Octavian|Caesar Augustus; Nero; Caligula; Marcus Aurelius; Constantine|Constantine the Great`,
    offbeat: `Hadrian; Claudius; Tiberius; Commodus; Trajan; Vespasian; Titus; Diocletian`,
    obscure: `Domitian; Nerva; Antoninus Pius; Septimius Severus; Caracalla; Elagabalus|Heliogabalus; Justinian;
      Theodosius|Theodosius the Great; Valerian; Aurelian; Galba; Otho; Vitellius; Lucius Verus;
      Julian|Julian the Apostate; Romulus Augustulus; Severus Alexander|Alexander Severus;
      Philip the Arab; Maximinus Thrax`,
    oddball: `Pertinax; Didius Julianus; Geta; Macrinus; Gordian|Gordian I|Gordian II|Gordian III;
      Decius|Trajan Decius; Gallienus; Claudius Gothicus|Claudius II; Tacitus; Probus; Carus; Maximian;
      Constantius|Constantius Chlorus|Constantius II; Galerius; Licinius; Valens; Valentinian; Honorius;
      Arcadius; Gratian; Jovian; Majorian; Zeno; Anastasius; Pupienus; Balbinus; Aemilian; Florian; Numerian;
      Carinus; Hostilian; Trebonianus Gallus; Maxentius; Leo; Marcian; Avitus; Anthemius; Olybrius;
      Glycerius; Julius Nepos; Petronius Maximus; Heraclius; Basil II; Constantine XI`,
    traps: {
      'Julius Caesar|Caesar|Gaius Julius Caesar': 'Never emperor — he was dictator, until the Ides of March.',
      'Mark Antony|Marc Antony|Pompey|Cicero|Spartacus|Brutus|Romulus|Remus|Sulla':
        'A famous Roman, but never emperor.',
    },
  },
  {
    id: 'hist-ussr',
    prompt: 'Name a country that was once a Soviet republic',
    obvious: `Russia; Ukraine`,
    offbeat: `Belarus; Kazakhstan; Georgia; Lithuania; Latvia; Estonia`,
    obscure: `Uzbekistan; Armenia; Azerbaijan; Moldova`,
    oddball: `Turkmenistan; Kyrgyzstan; Tajikistan`,
    traps: {
      'Poland|East Germany|Czechoslovakia|Hungary|Romania|Bulgaria|Albania|Mongolia|Yugoslavia|Cuba|Finland':
        'A Soviet ally or neighbour, but never one of the 15 Soviet republics.',
    },
  },
  {
    id: 'hist-ancient-civilisations',
    prompt: 'Name an ancient civilisation',
    obvious: `Ancient Egypt|Egypt|Egyptians|Egyptian; Ancient Rome|Rome|Romans|Roman; Ancient Greece|Greece|Greeks|Greek;
      Maya|Mayans|Mayan; Aztecs|Aztec; Inca|Incas|Incan`,
    offbeat: `Mesopotamia|Mesopotamians; Sumer|Sumerians|Sumerian; Babylon|Babylonians|Babylonian;
      Persia|Persians|Persian Empire|Achaemenid; Ancient China|China|Shang|Zhou|Han;
      Indus Valley|Harappan|Indus Valley civilisation|Indus Valley civilization; Phoenicians|Phoenicia;
      Assyrians|Assyria`,
    obscure: `Hittites; Minoans|Minoan; Mycenaeans|Mycenaean; Etruscans|Etruscan; Olmecs|Olmec;
      Carthage|Carthaginians; Celts|Celtic; Akkad|Akkadians; Kush|Kushites|Nubia|Nubians;
      Aksum|Axum|Aksumites; Israelites|Hebrews; Scythians; Parthians|Parthia; Nabataeans|Nabateans;
      Moche; Nazca|Nasca; Zapotecs|Zapotec; Teotihuacan; Toltecs`,
    oddball: `Elamites|Elam; Chavin; Norte Chico|Caral; Jomon; Gojoseon; Urartu; Lydians|Lydia; Thracians;
      Dacians; Mitanni; Hurrians; Amorites; Kassites; Philistines; Sabaeans|Saba|Sheba; Dilmun; Bactria;
      Sogdians|Sogdiana; Xiongnu; Garamantes; Nok; Tiwanaku|Tiahuanaco; Wari|Huari; Paracas; Mississippians|Cahokia;
      Ancestral Puebloans|Anasazi; Hohokam; Sanxingdui; Liangzhu; Yamnaya; Cucuteni-Trypillia`,
    traps: {
      'Vikings|Viking|Normans|Mongols|Ottomans': 'Medieval — a bit late to count as ancient.',
      'Atlantis|Lemuria|Mu': 'Legendary, sadly.',
    },
  },
]);
