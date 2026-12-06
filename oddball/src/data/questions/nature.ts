import { defineQuestions } from '@/lib/game/define';

export const nature = defineQuestions('nature', [
  {
    id: 'nat-dinosaurs',
    prompt: 'Name a dinosaur',
    obvious: `Tyrannosaurus|T rex|T-Rex|Tyrannosaurus rex|Trex; Triceratops; Velociraptor|Raptor; Stegosaurus;
      Brachiosaurus`,
    offbeat: `Diplodocus; Spinosaurus; Ankylosaurus; Brontosaurus; Apatosaurus; Allosaurus; Iguanodon;
      Parasaurolophus; Pachycephalosaurus; Dilophosaurus; Archaeopteryx`,
    obscure: `Gallimimus; Carnotaurus; Giganotosaurus; Compsognathus; Deinonychus; Oviraptor;
      Therizinosaurus; Utahraptor; Argentinosaurus; Baryonyx; Microraptor; Maiasaura; Edmontosaurus;
      Coelophysis; Protoceratops; Psittacosaurus; Styracosaurus; Megalosaurus; Ceratosaurus; Albertosaurus;
      Troodon; Corythosaurus; Mamenchisaurus; Kentrosaurus; Suchomimus`,
    oddball: `Herrerasaurus; Plateosaurus; Amargasaurus; Lambeosaurus; Sinosauropteryx; Yutyrannus;
      Daspletosaurus; Gorgosaurus; Tarbosaurus; Majungasaurus; Acrocanthosaurus; Carcharodontosaurus;
      Nodosaurus; Euoplocephalus; Minmi; Leaellynasaura; Muttaburrasaurus; Saltasaurus; Camarasaurus;
      Dreadnoughtus; Patagotitan; Hadrosaurus; Shunosaurus; Dracorex; Stygimoloch; Pachyrhinosaurus;
      Centrosaurus; Chasmosaurus; Torosaurus; Einiosaurus; Kosmoceratops; Nasutoceratops; Zuniceratops;
      Eoraptor; Mapusaurus; Austroraptor; Dakotaraptor; Halszkaraptor; Nothronychus; Concavenator;
      Irritator; Sauropelta; Gastonia; Scelidosaurus; Heterodontosaurus; Tenontosaurus; Ouranosaurus;
      Shantungosaurus; Titanosaurus; Sauroposeidon; Supersaurus; Barosaurus; Cetiosaurus; Nigersaurus;
      Europasaurus; Masiakasaurus; Ornithomimus; Struthiomimus; Deinocheirus; Citipati;
      Bird|Birds|Chicken|Pigeon`,
    note: 'Birds are living dinosaurs, so we accept them — as an oddball.',
    traps: {
      'Pterodactyl|Pteranodon|Pterosaur|Quetzalcoatlus|Pterodactylus':
        'A flying reptile (pterosaur) — a close cousin, not a dinosaur.',
      'Mosasaurus|Mosasaur|Plesiosaurus|Plesiosaur|Ichthyosaur|Ichthyosaurus|Liopleurodon|Elasmosaurus':
        'A marine reptile — not a dinosaur.',
      Dimetrodon: 'Older than the dinosaurs, and closer to mammals.',
      'Mammoth|Woolly mammoth|Sabre-toothed tiger|Saber-toothed tiger|Smilodon|Mastodon':
        'An Ice Age mammal, not a dinosaur.',
    },
  },
  {
    id: 'nat-flightless-birds',
    prompt: 'Name a bird that cannot fly',
    obvious: `Penguin; Ostrich; Emu; Kiwi`,
    offbeat: `Dodo; Cassowary`,
    obscure: `Rhea; Kakapo; Takahe; Moa; Great auk; Weka`,
    oddball: `Elephant bird; Steamer duck; Flightless cormorant|Galapagos cormorant;
      Inaccessible Island rail; Kagu`,
    traps: {
      Chicken: 'Chickens can manage short, flappy flights!',
      Turkey: 'Wild turkeys can fly — and roost in trees.',
      'Puffin|Albatross|Pelican|Flamingo|Peacock': 'That one can fly.',
    },
  },
  {
    id: 'nat-marsupials',
    prompt: 'Name a marsupial',
    obvious: `Kangaroo; Koala|Koala bear; Opossum|Possum`,
    offbeat: `Wallaby; Wombat; Tasmanian devil; Sugar glider`,
    obscure: `Quokka; Bandicoot; Bilby; Numbat; Quoll; Wallaroo; Thylacine|Tasmanian tiger`,
    oddball: `Pademelon; Cuscus; Tree kangaroo; Dunnart; Potoroo; Bettong; Marsupial mole; Antechinus;
      Monito del monte; Kowari; Phascogale; Squirrel glider; Feathertail glider; Planigale; Ningaui;
      Mulgara; Kultarr`,
    traps: {
      'Platypus|Echidna': 'An egg-laying monotreme, not a marsupial.',
      'Sloth|Panda|Raccoon|Lemur': 'A placental mammal, not a marsupial.',
    },
  },
  {
    id: 'nat-cats',
    prompt: 'Name a member of the cat family',
    hint: 'Wild or domestic.',
    obvious: `Lion; Tiger; Cheetah; Leopard; Jaguar; Cat|House cat|Domestic cat`,
    offbeat: `Cougar|Puma|Mountain lion; Lynx; Snow leopard; Bobcat; Ocelot`,
    obscure: `Clouded leopard; Serval; Caracal; Jaguarundi; Margay; Sand cat; Fishing cat; Black-footed cat;
      Pallas's cat|Manul|Pallas cat; Wildcat|Wild cat`,
    oddball: `Oncilla; Kodkod|Guigna; Rusty-spotted cat; Flat-headed cat; Marbled cat; Leopard cat;
      Andean mountain cat; Pampas cat|Colocolo; Geoffroy's cat; African golden cat; Asian golden cat;
      Bay cat|Bornean bay cat; Jungle cat; Canada lynx; Iberian lynx; Sunda clouded leopard`,
    traps: {
      'Panther|Black panther': "Not a species — 'panthers' are usually black leopards or jaguars.",
      Hyena: 'Looks feline-ish, but hyenas have their own family.',
      'Civet|Genet|Fossa|Binturong': 'Cat-like, but not a true cat.',
      'Liger|Tigon': 'A hybrid, not a species.',
    },
  },
  {
    id: 'nat-trees',
    prompt: 'Name a type of tree',
    obvious: `Oak; Pine; Maple; Birch; Palm; Willow; Apple`,
    offbeat: `Elm; Ash; Cedar; Redwood; Sequoia|Giant sequoia; Spruce; Fir; Cherry; Beech; Poplar; Cypress;
      Eucalyptus|Gum; Sycamore; Chestnut; Walnut; Magnolia; Dogwood; Christmas tree`,
    obscure: `Hickory; Larch; Hemlock; Yew; Juniper; Alder; Aspen; Hawthorn; Hazel; Holly;
      Linden|Lime tree|Basswood; Mahogany; Teak; Banyan; Baobab; Acacia; Olive; Fig; Lemon; Orange; Pear;
      Plum; Peach; Rowan|Mountain ash; Cottonwood; Sweetgum; Tulip tree|Tulip poplar; Mango;
      Coconut|Coconut palm`,
    oddball: `Ginkgo; Jacaranda; Ebony; Balsa; Hornbeam; Sassafras; Tamarack; Catalpa;
      Horse chestnut|Buckeye|Conker; Ironwood; Monkey puzzle; Dragon tree|Dragon blood tree; Joshua tree;
      Kapok; Rubber tree; Neem; Sandalwood; Rosewood; Wollemi pine; Bristlecone pine; Mangrove; Paulownia;
      Cork oak; Persimmon; Mulberry; Hackberry; Locust|Black locust|Honey locust; Osage orange; Pawpaw;
      Bodhi tree|Bo tree|Sacred fig; Kauri; Totara; Rimu; Pohutukawa; Boab; Dawn redwood; Hemlock spruce`,
    stripWords: ['tree'],
    traps: {
      Bamboo: 'Technically a giant grass!',
      'Banana|Banana tree': "Banana 'trees' are actually giant herbs.",
      'Cactus|Fern': 'A plant, but not a tree.',
    },
  },
  {
    id: 'nat-flowers',
    prompt: 'Name a flower',
    obvious: `Rose; Tulip; Daisy; Sunflower; Lily`,
    offbeat: `Orchid; Daffodil; Lavender; Carnation; Poppy; Dandelion; Marigold; Lotus; Peony; Iris; Violet;
      Hibiscus; Chrysanthemum|Mum; Jasmine`,
    obscure: `Hydrangea; Lilac; Gardenia; Petunia; Geranium; Begonia; Azalea; Camellia; Zinnia; Dahlia;
      Gerbera; Pansy; Snapdragon; Foxglove; Bluebell; Buttercup; Crocus; Hyacinth; Freesia; Gladiolus;
      Cosmos; Aster; Morning glory; Honeysuckle; Forget-me-not; Primrose; Snowdrop; Sweet pea;
      Lupin|Lupine; Anemone; Ranunculus; Bougainvillea; Edelweiss; Cherry blossom|Sakura;
      Plumeria|Frangipani; Bird of paradise|Strelitzia; Magnolia; Water lily`,
    oddball: `Protea; Hellebore; Columbine; Delphinium|Larkspur; Amaryllis; Clematis; Verbena; Salvia; Lantana;
      Wisteria; Hollyhock; Nasturtium; Calendula; Alstroemeria; Anthurium; Heliconia; Gazania;
      Echinacea|Coneflower; Black-eyed Susan|Rudbeckia; Yarrow; Statice; Rafflesia; Titan arum|Corpse flower;
      Waratah; Kangaroo paw; Bleeding heart; Love-in-a-mist|Nigella; Scabiosa; Cyclamen; Fuchsia; Agapanthus;
      Allium; Gentian; Saxifrage; Passionflower|Passion flower; Bird's-foot trefoil; Cornflower`,
    stripWords: ['flower'],
  },
  {
    id: 'nat-dog-breeds',
    prompt: 'Name a dog breed',
    obvious: `Labrador|Labrador retriever|Lab; Golden retriever; German shepherd|Alsatian; Poodle; Bulldog;
      Beagle; Chihuahua; Husky|Siberian husky`,
    offbeat: `Dachshund|Sausage dog|Wiener dog; Rottweiler; Pug; Boxer; Corgi|Welsh corgi|Pembroke Welsh corgi;
      Shih Tzu; Border collie; Great Dane; Dalmatian; Doberman|Doberman pinscher|Dobermann;
      Pit bull|American pit bull terrier; Yorkshire terrier|Yorkie; French bulldog|Frenchie; Pomeranian;
      Maltese; Cocker spaniel; Greyhound; Saint Bernard; Collie|Rough collie; Australian shepherd|Aussie;
      Bernese mountain dog; Jack Russell terrier|Jack Russell`,
    obscure: `Akita; Shiba Inu|Shiba; Samoyed; Alaskan malamute|Malamute; Basset hound|Basset; Bloodhound;
      Whippet; Schnauzer|Miniature schnauzer; Boston terrier; Cavalier King Charles spaniel|Cavalier;
      Bichon frise|Bichon; Weimaraner; Vizsla; Newfoundland; Mastiff; Bull terrier;
      Staffordshire bull terrier|Staffy|Staffie; Shar Pei; Chow chow; Papillon; Pekingese; Lhasa apso;
      Havanese; Irish setter|Red setter; English setter; Springer spaniel|English springer spaniel;
      Afghan hound; Irish wolfhound; Great Pyrenees|Pyrenean mountain dog; Rhodesian ridgeback;
      Shetland sheepdog|Sheltie; West Highland terrier|Westie|West Highland white terrier;
      Scottish terrier|Scottie; Airedale terrier|Airedale; Basenji; Cane Corso; Belgian Malinois|Malinois;
      Dogo Argentino; Pointer|English pointer; German shorthaired pointer; Old English sheepdog;
      Bullmastiff; Saluki; Borzoi; Australian cattle dog|Blue heeler|Heeler; Kelpie|Australian kelpie;
      Brittany|Brittany spaniel; Portuguese water dog; Leonberger; Tibetan mastiff`,
    oddball: `Xoloitzcuintli|Xolo|Mexican hairless; Puli; Komondor; Bergamasco; Lagotto Romagnolo; Otterhound;
      Azawakh; Mudi; Catahoula leopard dog|Catahoula; Norwegian lundehund|Lundehund; Thai ridgeback;
      Peruvian Inca orchid|Peruvian hairless; Chinook; Sloughi; Kooikerhondje; Dandie Dinmont terrier;
      Skye terrier; Sealyham terrier; Bedlington terrier; Affenpinscher; Brussels griffon; Schipperke;
      Keeshond; Finnish spitz; Norwegian elkhound|Elkhound; Pharaoh hound; Ibizan hound; Cesky terrier;
      Glen of Imaal terrier; Spinone Italiano|Italian spinone; Bracco Italiano; Plott hound|Plott;
      Redbone coonhound; Treeing Walker coonhound; Bluetick coonhound; American foxhound; English foxhound;
      Harrier; Kerry blue terrier; Lakeland terrier; Manchester terrier; Toy fox terrier; Chinese crested;
      Coton de Tulear; Lowchen; Pumi; Kuvasz; Anatolian shepherd; Kangal; Caucasian shepherd;
      Shikoku; Kai Ken; Kishu Ken; Jindo|Korean Jindo; Tosa|Tosa Inu; Volpino Italiano; Bolognese;
      Spanish water dog; Nova Scotia duck tolling retriever|Toller; Chesapeake Bay retriever;
      Flat-coated retriever; Curly-coated retriever; Boykin spaniel; Clumber spaniel; Sussex spaniel;
      Field spaniel; Welsh springer spaniel; Wirehaired pointing griffon; Black Russian terrier; Beauceron;
      Briard; Bouvier des Flandres; Entlebucher mountain dog|Entlebucher; Appenzeller sennenhund;
      Greater Swiss mountain dog; Dogue de Bordeaux|French mastiff; Neapolitan mastiff; Boerboel;
      Presa Canario; Stabyhoun; Carolina dog; Alaskan Klee Kai`,
    stripWords: ['dog'],
    traps: {
      'Labradoodle|Goldendoodle|Cockapoo|Puggle|Cavapoo|Maltipoo|Schnoodle|Bernedoodle':
        'A popular crossbreed, but not a recognised breed.',
      'Wolf|Dingo|Fox|Coyote|Jackal': 'A wild canid, not a domestic breed.',
      Mutt: 'The best kind of dog — but not a breed.',
    },
  },
  {
    id: 'nat-insects',
    prompt: 'Name an insect',
    obvious: `Ant; Bee|Honeybee|Honey bee; Fly|Housefly|House fly; Butterfly; Mosquito; Beetle; Grasshopper;
      Ladybug|Ladybird`,
    offbeat: `Wasp; Moth; Dragonfly; Cockroach|Roach; Cricket; Termite; Flea; Firefly|Lightning bug;
      Praying mantis|Mantis; Stick insect|Walking stick|Stick bug; Hornet; Bumblebee|Bumble bee; Louse|Lice;
      Locust; Cicada; Aphid; Caterpillar`,
    obscure: `Earwig; Weevil; Silverfish; Damselfly; Mayfly; Gnat; Midge; Horsefly|Horse fly; Dung beetle;
      Stag beetle; Leaf insect; Katydid; Scarab; Water strider|Pond skater; Lacewing; Thrips;
      Stink bug|Shield bug; Firebrat; Tsetse fly; Bed bug|Bedbug; Fruit fly; Hoverfly;
      Crane fly|Daddy longlegs|Daddy long legs; Botfly; Lanternfly|Spotted lanternfly`,
    oddball: `Caddisfly; Stonefly; Scorpionfly; Snakefly; Dobsonfly|Hellgrammite; Webspinner;
      Rock crawler|Ice crawler; Gladiator bug|Heelwalker; Angel insect; Booklouse|Barklouse; Antlion; Owlfly;
      Treehopper; Leafhopper; Planthopper; Spittlebug|Froghopper; Whitefly; Scale insect; Mealybug;
      Twisted-wing parasite; Bristletail; Hercules beetle; Goliath beetle; Atlas moth; Luna moth;
      Assassin bug; Water boatman; Backswimmer; Giant water bug; Cochineal; Ichneumon wasp; Sawfly;
      Velvet ant; Tarantula hawk`,
    traps: {
      'Spider|Tarantula|Scorpion|Tick|Mite|Harvestman': 'An arachnid — eight legs, so not an insect.',
      'Centipede|Millipede': 'A myriapod — far too many legs to be an insect.',
      'Woodlouse|Pill bug|Roly poly|Slater': 'A crustacean, believe it or not.',
      'Worm|Earthworm|Slug|Snail': 'A creepy-crawly, but not an insect.',
    },
  },
  {
    id: 'nat-sharks',
    prompt: 'Name a kind of shark',
    hint: 'Living or extinct.',
    obvious: `Great white|White; Hammerhead; Tiger; Whale; Bull; Megalodon`,
    offbeat: `Mako|Shortfin mako; Nurse; Blue; Basking; Lemon; Blacktip|Blacktip reef; Reef; Thresher; Goblin`,
    obscure: `Greenland; Wobbegong; Sand tiger|Grey nurse; Leopard; Angel|Angelshark; Sixgill|Bluntnose sixgill;
      Frilled; Oceanic whitetip|Whitetip; Cookiecutter; Dogfish|Spiny dogfish; Horn; Zebra; Porbeagle; Silky;
      Bonnethead; Sevengill|Broadnose sevengill; Bamboo; Carpet; Lantern|Lanternshark; Saw|Sawshark;
      Megamouth`,
    oddball: `Epaulette|Walking shark; Pocket; Helicoprion; Port Jackson; Gulper; Kitefin; Velvet belly; Swell;
      Catshark; Houndshark; Tope|School shark; Copper|Bronze whaler; Dusky; Sandbar; Spinner; Galapagos;
      Caribbean reef; Daggernose; Pyjama; Crocodile; Bigeye thresher; Pelagic thresher; Sleeper; Bramble;
      Prickly; Dwarf lanternshark; Angular roughshark; Speartooth; Ganges`,
    stripWords: ['shark'],
    traps: {
      'Ghost shark|Chimaera|Ratfish': 'A chimaera — a shark cousin, but not a true shark.',
      'Killer whale|Orca|Dolphin': "That's a mammal.",
      'Stingray|Manta ray|Ray|Sawfish': 'A ray — closely related, but not a shark.',
    },
  },
]);
