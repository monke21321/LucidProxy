import { defineQuestions } from '@/lib/game/define';

export const food = defineQuestions('food', [
  {
    id: 'food-pasta',
    prompt: 'Name a shape or type of Italian pasta',
    obvious: `Spaghetti; Penne; Macaroni|Elbow macaroni|Elbows; Lasagna|Lasagne; Fettuccine|Fettucine|Fettuccini;
      Ravioli`,
    offbeat: `Linguine|Linguini; Rigatoni; Fusilli; Farfalle|Bow tie|Bowtie|Bow ties; Tortellini; Rotini; Ziti; Orzo;
      Gnocchi; Capellini|Angel hair; Tagliatelle; Conchiglie|Shells; Cannelloni; Manicotti; Vermicelli`,
    obscure: `Pappardelle; Orecchiette; Bucatini; Ditalini; Cavatappi; Gemelli; Radiatori;
      Rotelle|Ruote|Wagon wheels; Tortelloni; Agnolotti; Paccheri; Campanelle; Cavatelli; Stelline|Stars;
      Anelli|Anelletti; Acini di pepe; Spaghettini; Mafaldine|Mafalde|Reginette; Cappelletti`,
    oddball: `Strozzapreti; Casarecce; Trofie; Calamarata; Garganelli; Pici; Bigoli; Fregola|Fregula;
      Maltagliati; Sedanini; Malloreddus; Corzetti; Testaroli; Lumache|Lumaconi; Mezzelune; Fileja; Busiate;
      Lorighittas; Scialatielli; Candele; Mostaccioli; Perciatelli; Bavette; Trenette; Gramigna; Passatelli;
      Culurgiones; Cappellacci; Sorpresine; Lanterne; Creste di gallo; Pizzoccheri; Stringozzi; Umbricelli;
      Chitarra|Spaghetti alla chitarra; Tagliolini; Tortiglioni; Mezze maniche`,
    stripWords: ['pasta'],
    traps: {
      'Ramen|Udon|Soba|Lo mein|Rice noodles|Pho|Glass noodles|Egg noodles':
        "A noodle, but not Italian-style pasta.",
      Couscous: 'A North African staple — not Italian pasta.',
    },
  },
  {
    id: 'food-cheese',
    prompt: 'Name a cheese',
    obvious: `Cheddar; Mozzarella; Parmesan|Parmigiano|Parmigiano Reggiano; Swiss; Brie; American; Feta; Gouda`,
    offbeat: `Camembert; Blue|Bleu; Provolone; Ricotta; Monterey Jack|Jack; Pepper Jack; Colby; Cottage;
      Cream; Goat|Chevre; Gorgonzola; Stilton; Havarti; Gruyere; Mascarpone; Halloumi; Manchego;
      Muenster|Munster; Edam; Emmental|Emmentaler; Pecorino|Pecorino Romano; Romano; Asiago; Burrata;
      Paneer; String; Roquefort; Queso fresco`,
    obscure: `Fontina; Taleggio; Limburger; Raclette; Comte; Reblochon; Wensleydale; Red Leicester|Leicester;
      Double Gloucester; Jarlsberg; Brunost|Gjetost|Brown cheese; Cotija; Oaxaca|Quesillo; Port Salut;
      Cambozola; Scamorza; Caciocavallo; Stracchino; Labneh; Quark; Cheshire; Lancashire; Caerphilly;
      Neufchatel; Farmer|Farmers; Kasseri; Kashkaval; Bel Paese; Queso blanco; Leerdammer`,
    oddball: `Pule; Casu marzu; Stinking Bishop; Cornish Yarg|Yarg; Shropshire Blue; Epoisses; Mimolette;
      Ossau-Iraty; Idiazabal; Mahon; Cabrales; Torta del Casar; Morbier; Saint-Nectaire; Vacherin; Butterkase;
      Bergkase; Maasdam; Provola; Manouri; Graviera; Kefalotyri; Mizithra; Danish Blue|Danablu; Tomme;
      Beaufort; Tilsit; Appenzeller; Sirene; Bryndza; Oscypek; Tvorog; Suluguni; Chhena; Robiola;
      Castelmagno; Montasio; Ricotta salata; Chihuahua; Queso de bola; Kesong puti; Wagasi; Chhurpi`,
    stripWords: ['cheese'],
    traps: {
      'Tofu': "Sometimes called 'bean curd', but not a cheese.",
      'Butter|Yogurt|Yoghurt|Milk': 'Dairy, but not cheese.',
    },
  },
  {
    id: 'food-citrus',
    prompt: 'Name a citrus fruit',
    obvious: `Orange; Lemon; Lime; Grapefruit`,
    offbeat: `Tangerine; Clementine; Mandarin|Mandarin orange; Blood orange; Satsuma; Kumquat; Pomelo|Pummelo;
      Key lime`,
    obscure: `Yuzu; Bergamot; Citron; Meyer lemon; Tangelo; Ugli fruit|Ugli|Uniq fruit; Makrut lime|Kaffir lime;
      Finger lime; Calamansi|Calamondin; Buddha's hand|Fingered citron;
      Seville orange|Bitter orange|Sour orange; Navel orange; Valencia orange; Cara cara; Sumo|Dekopon|Shiranui`,
    oddball: `Sudachi; Kabosu; Minneola; Rangpur|Rangpur lime; Limequat; Mandarinquat; Etrog; Chinotto; Jabara;
      Hassaku; Iyokan; Amanatsu; Kinnow; Desert lime; Blood lime; Ponkan; Oroblanco; Sweet lime|Mosambi|Limetta;
      Persian lime|Tahiti lime; Citrange; Trifoliate orange`,
    traps: {
      'Pineapple|Kiwi|Mango|Passion fruit|Tamarind': 'Tangy, but not a citrus.',
    },
  },
  {
    id: 'food-bread',
    prompt: 'Name a type of bread',
    obvious: `White; Whole wheat|Wholemeal|Brown; Sourdough; Rye; Baguette|French; Bagel; Pita|Pitta;
      Naan|Nan; Tortilla; Cornbread|Corn`,
    offbeat: `Ciabatta; Focaccia; Brioche; Challah; Pumpernickel; Multigrain|Granary|Seeded; Banana;
      English muffin; Croissant; Roti; Chapati|Chapatti; Flatbread; Garlic; Matzo|Matzah|Matzoh;
      Soda|Irish soda; Pretzel|Soft pretzel; Roll|Bread roll|Bun; Crumpet; Biscuit; Hawaiian; Monkey;
      Zucchini; Texas toast`,
    obscure: `Paratha; Lavash; Injera; Panettone; Stollen; Babka; Bao|Bao bun; Pandesal|Pan de sal;
      Milk|Shokupan|Hokkaido milk; Damper; Arepa; Concha|Pan dulce; Tiger|Dutch crunch; Fougasse; Khachapuri;
      Bannock; Puri|Poori; Bhatura; Kulcha; Grissini|Breadstick|Breadsticks; Pain de mie; Ezekiel; Spelt;
      Potato; Pan de muerto; Hot cross bun; Lefse; Simit; Bialy; Piadina; Sangak; Barbari`,
    oddball: `Zopf; Pane di Altamura; Kalach; Borodinsky; Barmbrack; Bara brith; Stottie|Stottie cake; Cob;
      Bloomer; Farl; Frybread|Fry bread; Johnnycake; Roti canai; Appam; Kisra; Markook|Saj; Taftan; Langos;
      Pogacsa; Vanocka; Kifli; Rugbrod; Knackebrod|Crispbread; Limpa; Pao de queijo; Chipa; Cozonac;
      Tsoureki; Mantou; Youtiao; Shaobing; Melonpan|Melon pan; Anpan; Sheermal; Bammy; Hardo; Coco;
      Paska; Korovai; Pane pugliese; Michetta|Rosetta; Pan cubano|Cuban; Pan de agua; Pane carasau`,
    stripWords: ['bread', 'loaf'],
    traps: {
      Toast: "That's bread that has had a little too much fun.",
      'Cake|Muffin|Doughnut|Donut': 'Baked, yes. Bread, no.',
    },
  },
  {
    id: 'food-cocktails',
    prompt: 'Name a classic cocktail',
    obvious: `Margarita; Martini; Mojito; Cosmopolitan|Cosmo; Old fashioned; Pina colada; Bloody Mary`,
    offbeat: `Manhattan; Daiquiri; Negroni; Whiskey sour|Whisky sour; Moscow mule; Mai tai; Gin and tonic|G&T;
      Long Island iced tea; Mimosa; Aperol spritz|Spritz; Espresso martini; Tequila sunrise; Sex on the beach;
      White Russian; Screwdriver; Cuba libre|Rum and coke; Paloma; Mint julep; Bellini; Tom Collins;
      Caipirinha`,
    obscure: `Sidecar; Sazerac; Gimlet; French 75; Black Russian; Dark n Stormy|Dark and stormy; Pisco sour;
      Hurricane; Zombie; Singapore sling; Kir royale|Kir; Irish coffee; Hot toddy; Grasshopper;
      Brandy Alexander|Alexander; Sea breeze; Harvey Wallbanger; Rob Roy; Rusty nail; Mudslide; B-52;
      Painkiller; Bee's knees; Americano; Boulevardier; Vesper; Aviation; Michelada; Sangria; Gin fizz`,
    oddball: `Last word; Corpse reviver; Bramble; Penicillin; Paper plane; Jungle bird; Clover club;
      Ramos gin fizz; Sbagliato|Negroni sbagliato; Gibson; Southside; El diablo; Vieux carre; Bijou;
      Hanky panky; Martinez; Brooklyn; Bobby Burns; Blood and sand; Monkey gland; Mary Pickford;
      Hemingway daiquiri; Naked and famous; Trinidad sour; Gold rush; Caesar|Bloody Caesar; Pink lady;
      Stinger; Godfather; French connection; Fog cutter; Scorpion; Navy grog; Three dots and a dash;
      Queen's Park swizzle; Ti punch; Tuxedo; Twentieth century; Jack Rose; Ward eight; Algonquin; Bronx`,
    traps: {
      'Beer|Wine|Champagne|Prosecco|Sake|Whiskey|Whisky|Vodka|Gin|Rum|Tequila':
        "That's a drink on its own — we need a mixed cocktail.",
    },
  },
  {
    id: 'food-nuts',
    prompt: 'Name a nut',
    hint: 'The culinary sense is fine.',
    obvious: `Peanut; Almond; Cashew; Walnut; Pecan; Pistachio`,
    offbeat: `Hazelnut|Filbert|Cobnut; Macadamia; Brazil nut|Brazil; Pine nut|Pignoli|Pinon; Chestnut; Coconut`,
    obscure: `Acorn; Hickory nut|Hickory; Beechnut; Butternut|White walnut; Kola nut|Cola nut;
      Tiger nut|Chufa; Candlenut|Kukui nut; Betel nut|Areca nut; Ginkgo nut|Ginkgo; Black walnut;
      Pili nut|Pili`,
    oddball: `Baru nut|Baru; Sacha inchi; Mongongo; Bunya nut|Bunya; Marula; Shea nut|Shea; Breadnut;
      Sapucaia|Paradise nut; Yellowhorn; Heartnut; Malabar chestnut; Monkey puzzle nut`,
    stripWords: ['nut'],
    traps: {
      Nutmeg: 'A seed used as a spice — not a nut.',
      'Doughnut|Donut': 'Sweet, but no.',
      'Sunflower seed|Pumpkin seed|Sesame': "That's a seed.",
    },
  },
  {
    id: 'food-root-veg',
    prompt: 'Name a root, tuber or bulb vegetable',
    obvious: `Carrot; Potato; Beetroot|Beet; Radish; Onion; Garlic; Sweet potato`,
    offbeat: `Turnip; Parsnip; Ginger; Yam; Cassava|Yuca|Manioc; Rutabaga|Swede; Celeriac|Celery root; Horseradish;
      Daikon|Mooli; Taro; Jicama; Shallot`,
    obscure: `Jerusalem artichoke|Sunchoke; Burdock|Gobo; Salsify; Turmeric; Galangal; Lotus root;
      Water chestnut; Parsley root|Hamburg parsley; Yacon; Konjac; Arrowroot; Malanga|Yautia;
      Black salsify|Scorzonera; Wasabi; Fennel; Ube|Purple yam`,
    oddball: `Oca; Ulluco; Skirret; Arracacha; Mashua; Crosne|Chinese artichoke; Chervil root|Tuberous chervil;
      Maca; Pignut|Earthnut; Tiger nut; Ensete; Dasheen; Eddoe|Eddo; Ahipa; Achira; Hopniss|Groundnut; Camas;
      Bitterroot; Yampah; Prairie turnip|Timpsila; Kudzu root; Nagaimo|Chinese yam`,
    traps: {
      Kohlrabi: 'A swollen stem that grows above ground — not a root.',
      'Leek|Celery|Asparagus|Rhubarb': "That's a stem vegetable.",
      'Peanut': 'A legume pod that grows underground — clever, but not a root.',
    },
  },
  {
    id: 'food-herbs-spices',
    prompt: 'Name a herb or spice',
    obvious: `Basil; Oregano; Cinnamon; Pepper|Black pepper; Parsley; Mint; Thyme; Rosemary; Paprika; Cumin`,
    offbeat: `Ginger; Turmeric; Nutmeg; Cilantro|Coriander; Dill; Sage; Chili|Chilli|Chili powder|Cayenne;
      Clove|Cloves; Bay leaf|Bay leaves|Bay; Vanilla; Saffron; Curry powder|Curry; Chives; Garlic; Cardamom;
      Allspice; Star anise; Anise|Aniseed; Fennel seed|Fennel; Mustard seed|Mustard; Tarragon; Lemongrass;
      Sesame`,
    obscure: `Marjoram; Sumac; Fenugreek; Caraway; Mace; Juniper|Juniper berries; Lavender; Lovage; Chervil;
      Sorrel; Savory; Asafoetida|Hing; Galangal; Za'atar|Zaatar; Garam masala; Five spice|Chinese five spice;
      Ras el hanout; Herbes de Provence; Sichuan pepper|Szechuan pepper; Pink peppercorn; White pepper;
      Celery seed; Poppy seed; Nigella|Kalonji|Black seed; Ajwain|Carom; Annatto|Achiote; Horseradish;
      Makrut lime leaf|Kaffir lime leaf; Curry leaf|Curry leaves; Epazote; File|Sassafras;
      Liquorice root|Licorice root`,
    oddball: `Grains of paradise; Long pepper; Cubeb; Mahleb|Mahlab; Amchur|Amchoor|Mango powder; Anardana;
      Kokum; Black cardamom; Shiso|Perilla; Hyssop; Rue; Borage; Lemon verbena; Lemon balm; Angelica;
      Culantro; Wattleseed; Pepperberry|Tasmanian pepper; Lemon myrtle; Sansho; Shichimi|Shichimi togarashi;
      Berbere; Baharat; Dukkah; Advieh; Panch phoron; Mitmita; Urfa biber|Isot; Aleppo pepper|Pul biber;
      Tonka bean; Fingerroot; Mugwort; Vietnamese coriander|Rau ram; Thai basil; Holy basil|Tulsi`,
    traps: {
      Salt: 'A mineral — the one seasoning that is neither herb nor spice.',
      'Sugar|MSG|Msg': 'A seasoning, but not a herb or spice.',
    },
  },
  {
    id: 'food-berries',
    prompt: 'Name a berry',
    hint: 'Culinary or botanical — both count.',
    note: 'Botanically, grapes, bananas, tomatoes and even aubergines are berries.',
    obvious: `Strawberry; Blueberry; Raspberry; Blackberry; Cranberry`,
    offbeat: `Gooseberry; Elderberry; Boysenberry; Mulberry; Goji berry|Goji|Wolfberry; Acai|Acai berry;
      Huckleberry; Blackcurrant|Black currant; Redcurrant|Red currant; Loganberry; Lingonberry; Cloudberry;
      Bilberry|Whortleberry`,
    obscure: `Salmonberry; Thimbleberry; Dewberry; Marionberry; Tayberry; Serviceberry|Saskatoon|Juneberry;
      Chokeberry|Aronia; Barberry; Sea buckthorn; Rowanberry|Rowan berry; Haw|Hawthorn berry; Sloe;
      Bearberry; Crowberry; Wineberry; Goldenberry|Cape gooseberry|Physalis; Haskap|Honeyberry; Jostaberry;
      Whitecurrant|White currant; Partridgeberry`,
    oddball: `Grape; Banana; Tomato; Eggplant|Aubergine; Avocado; Kiwifruit|Kiwi; Persimmon; Chili pepper|Chilli;
      Miracle berry|Miracle fruit; Maqui; Calafate; Salal; Jabuticaba; Pitanga|Surinam cherry; Cucumber`,
    traps: {
      'Cherry|Olive|Plum|Peach': 'A drupe (stone fruit) — not a berry, in any sense.',
    },
  },
]);
