import { defineQuestions } from '@/lib/game/define';

export const science = defineQuestions('science', [
  {
    id: 'sci-planets',
    prompt: 'Name a planet in our solar system',
    obvious: `Earth; Mars; Jupiter`,
    offbeat: `Saturn; Venus`,
    obscure: `Mercury; Neptune`,
    oddball: `Uranus`,
    traps: {
      Pluto: 'Reclassified as a dwarf planet in 2006. Sorry, Pluto.',
      'Sun|Moon': "Not a planet — but it's up there.",
      'Ceres|Eris|Haumea|Makemake': "That's a dwarf planet.",
    },
  },
  {
    id: 'sci-dwarf-planets',
    prompt: 'Name one of the five dwarf planets recognised by the IAU',
    obvious: `Pluto`,
    offbeat: `Ceres`,
    obscure: `Eris`,
    oddball: `Haumea; Makemake`,
    traps: {
      'Sedna|Quaoar|Gonggong|Orcus': 'A dwarf-planet candidate, not yet officially recognised.',
      'Mercury|Venus|Earth|Mars|Jupiter|Saturn|Uranus|Neptune': "That's a full-size planet.",
    },
  },
  {
    id: 'sci-elements',
    prompt: 'Name a chemical element',
    hint: 'Full names only — no symbols.',
    obvious: `Oxygen; Hydrogen; Carbon; Gold; Iron; Nitrogen; Helium; Silver`,
    offbeat: `Copper; Sodium; Calcium; Lead; Neon; Zinc; Aluminium|Aluminum; Uranium; Chlorine; Potassium;
      Lithium; Platinum; Mercury; Magnesium; Sulfur|Sulphur; Tin; Silicon; Phosphorus; Plutonium; Nickel;
      Titanium; Argon; Radon; Fluorine; Iodine; Cobalt; Chromium`,
    obscure: `Krypton; Xenon; Tungsten|Wolfram; Manganese; Boron; Beryllium; Bromine; Arsenic; Radium;
      Caesium|Cesium; Barium; Strontium; Palladium; Bismuth; Cadmium; Gallium; Germanium; Selenium;
      Vanadium; Thorium; Polonium; Antimony; Iridium; Osmium; Rhodium; Molybdenum; Zirconium; Indium;
      Tellurium; Francium; Rubidium; Scandium; Americium; Einsteinium; Neodymium; Tantalum`,
    oddball: `Ruthenium; Technetium; Niobium; Yttrium; Hafnium; Rhenium; Thallium; Astatine; Actinium;
      Protactinium; Neptunium; Curium; Berkelium; Californium; Fermium; Mendelevium; Nobelium; Lawrencium;
      Rutherfordium; Dubnium; Seaborgium; Bohrium; Hassium; Meitnerium; Darmstadtium; Roentgenium;
      Copernicium; Nihonium; Flerovium; Moscovium; Livermorium; Tennessine; Oganesson; Lanthanum; Cerium;
      Praseodymium; Promethium; Samarium; Europium; Gadolinium; Terbium; Dysprosium; Holmium; Erbium;
      Thulium; Ytterbium; Lutetium`,
    traps: {
      Water: 'A compound (H₂O), not an element.',
      'Steel|Brass|Bronze|Pewter|Solder': 'An alloy — a mix of elements.',
      'Kryptonite|Vibranium|Adamantium|Unobtainium|Mithril': 'Fictional, sadly.',
      'Air|Fire|Earth': 'Classical element, yes. Chemical element, no.',
    },
  },
  {
    id: 'sci-noble-gases',
    prompt: 'Name a noble gas',
    obvious: `Helium; Neon`,
    offbeat: `Argon`,
    obscure: `Krypton; Xenon; Radon`,
    oddball: `Oganesson`,
    traps: {
      'Hydrogen|Oxygen|Nitrogen|Chlorine|Fluorine': 'A gas, but not a noble one.',
    },
  },
  {
    id: 'sci-bones',
    prompt: 'Name a bone in the human body',
    obvious: `Femur|Thigh bone; Skull|Cranium; Rib|Ribs|Rib cage; Tibia|Shin bone|Shinbone; Humerus;
      Clavicle|Collarbone|Collar bone; Pelvis|Hip bone|Hip`,
    offbeat: `Fibula; Radius; Ulna; Patella|Kneecap|Knee cap; Scapula|Shoulder blade;
      Sternum|Breastbone|Breast bone; Mandible|Jaw|Jawbone|Jaw bone;
      Vertebra|Vertebrae|Spine|Backbone|Spinal column; Coccyx|Tailbone|Tail bone;
      Phalanges|Phalanx|Finger bone|Toe bone`,
    obscure: `Sacrum; Maxilla; Carpals|Carpal|Wrist bone; Metacarpals|Metacarpal; Tarsals|Tarsal;
      Metatarsals|Metatarsal; Stapes|Stirrup; Incus|Anvil; Malleus|Hammer; Hyoid; Calcaneus|Heel bone;
      Talus|Ankle bone; Ilium; Ischium; Pubis|Pubic bone; Atlas; Axis; Zygomatic|Cheekbone|Cheek bone;
      Temporal bone|Temporal; Parietal bone|Parietal; Frontal bone|Frontal; Occipital bone|Occipital;
      Nasal bone|Nasal`,
    oddball: `Sphenoid; Ethmoid; Lacrimal; Palatine; Vomer; Scaphoid; Lunate; Triquetrum; Pisiform;
      Trapezium; Trapezoid; Capitate; Hamate; Cuboid; Navicular; Cuneiform; Sesamoid;
      Inferior nasal concha|Turbinate`,
    stripWords: ['bone'],
    traps: {
      'Funny bone': "That tingle is the ulnar nerve — the funny bone isn't a bone!",
      'Cartilage|Tendon|Ligament': 'Connective tissue, not bone.',
    },
  },
  {
    id: 'sci-organs',
    prompt: 'Name an organ in the human body',
    obvious: `Heart; Brain; Lungs|Lung; Liver; Kidney|Kidneys; Stomach`,
    offbeat: `Skin; Intestines|Intestine|Bowel|Bowels|Gut; Small intestine; Large intestine|Colon;
      Pancreas; Spleen; Bladder|Urinary bladder; Gallbladder|Gall bladder; Appendix; Eye|Eyes`,
    obscure: `Thyroid|Thyroid gland; Esophagus|Oesophagus|Gullet; Uterus|Womb; Ovary|Ovaries;
      Testes|Testicle|Testicles|Testis; Prostate; Tongue; Adrenal gland|Adrenal glands|Adrenals;
      Pituitary gland|Pituitary; Tonsils|Tonsil; Larynx|Voice box; Trachea|Windpipe; Ear|Ears; Nose; Rectum`,
    oddball: `Thymus; Pineal gland|Pineal; Parathyroid|Parathyroid glands|Parathyroid gland; Duodenum;
      Placenta; Mesentery; Interstitium; Spinal cord; Salivary glands|Salivary gland;
      Lymph nodes|Lymph node; Pharynx; Cecum|Caecum; Ureter|Ureters; Urethra`,
    traps: {
      'Blood|Bone|Muscle|Hair|Nails': 'Vital, but not usually counted as an organ.',
    },
  },
  {
    id: 'sci-rainbow',
    prompt: 'Name a colour of the rainbow',
    obvious: `Red; Blue; Green`,
    offbeat: `Yellow; Orange`,
    obscure: `Violet|Purple`,
    oddball: `Indigo`,
    traps: {
      'Pink|White|Black|Brown|Grey|Gray|Cyan|Magenta|Turquoise': 'Not one of the classic seven.',
    },
  },
  {
    id: 'sci-clouds',
    prompt: 'Name one of the ten main cloud types (genera)',
    obvious: `Cumulus; Cirrus; Stratus`,
    offbeat: `Cumulonimbus; Nimbostratus`,
    obscure: `Stratocumulus; Altocumulus; Altostratus`,
    oddball: `Cirrocumulus; Cirrostratus`,
    stripWords: ['cloud'],
    traps: {
      Nimbus: 'Not a genus on its own — think cumulonimbus or nimbostratus.',
      'Mammatus|Lenticular|Fog|Mist|Contrail|Contrails|Noctilucent|Shelf|Wall|Funnel':
        'Real, but not one of the ten main genera.',
    },
  },
  {
    id: 'sci-si-units',
    prompt: 'Name one of the seven SI base units',
    obvious: `Metre|Meter; Kilogram|Kilogramme; Second`,
    offbeat: `Kelvin; Ampere|Amp`,
    obscure: `Mole`,
    oddball: `Candela`,
    traps: {
      Gram: 'Oddly, the base unit of mass is the kilogram, not the gram.',
      'Newton|Joule|Watt|Volt|Hertz|Pascal|Coulomb|Ohm|Litre|Liter|Celsius|Tesla|Farad|Lumen|Lux|Becquerel':
        'A real unit, but not one of the seven base units.',
    },
  },
  {
    id: 'sci-flower-parts',
    prompt: 'Name a part of a flowering plant',
    obvious: `Petal; Stem; Leaf; Pollen; Root`,
    offbeat: `Stamen; Pistil; Sepal; Stigma; Seed; Bud; Thorn`,
    obscure: `Anther; Filament; Ovary; Style; Carpel; Ovule; Receptacle; Nectary|Nectaries`,
    oddball: `Pedicel; Peduncle; Tepal; Bract; Corolla; Calyx; Androecium; Gynoecium; Perianth;
      Stomata|Stoma; Xylem; Phloem; Cotyledon; Node; Rhizome`,
    traps: {
      'Bee|Honey|Nectar': "Lovely, but that's not a part of the plant.",
    },
  },
  {
    id: 'sci-states-of-matter',
    prompt: 'Name a state (phase) of matter',
    obvious: `Solid; Liquid; Gas`,
    offbeat: `Plasma`,
    obscure: `Bose-Einstein condensate|BEC|Bose Einstein condensate; Supercritical fluid; Superfluid`,
    oddball: `Fermionic condensate; Quark-gluon plasma; Liquid crystal; Time crystal; Degenerate matter;
      Supersolid; Glass|Amorphous solid`,
    traps: {
      'Steam|Ice|Water|Vapour|Vapor': "That's water in a particular state — name the state itself.",
    },
  },
]);
