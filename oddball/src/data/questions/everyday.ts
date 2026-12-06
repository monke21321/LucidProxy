import { defineQuestions } from '@/lib/game/define';

export const everyday = defineQuestions('everyday', [
  {
    id: 'ev-tools',
    prompt: 'Name a hand or power tool',
    obvious: `Hammer; Screwdriver; Wrench|Spanner; Pliers; Saw; Drill|Power drill; Tape measure|Measuring tape`,
    offbeat: `Level|Spirit level; Utility knife|Box cutter|Stanley knife; Chisel; Allen key|Hex key|Allen wrench;
      File; Clamp; Mallet; Socket set|Socket wrench|Ratchet; Crowbar; Stud finder; Sander; Circular saw;
      Jigsaw; Hacksaw; Nail gun; Staple gun; Glue gun|Hot glue gun; Shovel|Spade; Rake; Axe; Sledgehammer;
      Wire cutters; Pipe wrench; Adjustable wrench|Monkey wrench; Vice|Vise; Handsaw|Hand saw`,
    obscure: `Awl; Plane|Hand plane; Square|Try square|Speed square|Set square; Multimeter; Wire stripper|Wire strippers;
      Putty knife; Pry bar; Nail set; Soldering iron; Caulking gun|Caulk gun; Torque wrench; Sandpaper; Rasp;
      Tin snips; Bolt cutters; Locking pliers|Vice grips|Vise grips; Needle-nose pliers|Needle nose pliers;
      Heat gun; Trowel; Angle grinder|Grinder; Router; Table saw; Band saw; Mitre saw|Miter saw; Reciprocating saw;
      Impact driver; Chainsaw; Lathe; Drill press; Belt sander; Orbital sander; Pickaxe|Pick; Hoe; Pruners|Secateurs;
      Plumb bob; Chalk line; Center punch|Centre punch; Hole saw; Countersink; Tap and die; Feeler gauge;
      Calipers|Caliper; Micrometer`,
    oddball: `Spokeshave; Bradawl; Drawknife|Draw knife; Adze; Froe; Scorp; Gouge; Burnisher; Card scraper;
      Marking gauge; Mortise gauge; Bevel gauge|Sliding bevel; Dovetail saw; Coping saw; Fret saw; Bow saw;
      Ryoba; Dozuki; Kanna; Pin vise; Nibbler; Flaring tool; Crimper|Crimping tool; Punch down tool;
      Fish tape; Conduit bender; Pipe reamer; Basin wrench; Strap wrench; Spanner wrench; Cold chisel;
      Bolster chisel; Brick hammer; Lump hammer|Club hammer; Dead blow hammer; Ball-peen hammer|Ball peen hammer;
      Cross-peen hammer; Tack hammer; Planishing hammer; Swage; Fuller; Hardy; Anvil; Hacking knife; Oscillating tool|Multi-tool;
      Biscuit joiner; Domino joiner; Thickness planer|Planer; Jointer; Scroll saw; Spindle moulder; Edge bander;
      Kreg jig|Pocket hole jig; Story stick; Laser level; Moisture meter; Borescope; Endoscope`,
    traps: {
      'Tape|Duct tape|Glue|Nail|Nails|Screw|Screws|Bolt': "That's a fastener or supply, not a tool.",
    },
  },
  {
    id: 'ev-gemstones',
    prompt: 'Name a gemstone',
    obvious: `Diamond; Ruby; Sapphire; Emerald; Amethyst; Pearl; Opal`,
    offbeat: `Topaz; Garnet; Aquamarine; Jade; Peridot; Turquoise; Onyx; Tourmaline; Citrine; Tanzanite; Moonstone;
      Lapis lazuli|Lapis; Amber; Quartz; Rose quartz; Jasper; Agate; Obsidian; Tiger's eye|Tigers eye`,
    obscure: `Alexandrite; Spinel; Zircon; Morganite; Kunzite; Iolite; Chrysoberyl; Beryl; Malachite; Carnelian;
      Smoky quartz; Bloodstone; Sunstone; Labradorite; Larimar; Rhodochrosite; Chrysoprase; Coral; Jet;
      Hematite; Fluorite; Apatite; Kyanite; Sodalite; Ametrine; Chalcedony; Ammolite; Heliodor; Pyrite; Howlite;
      Aventurine; Rhodonite; Amazonite`,
    oddball: `Benitoite; Painite; Taaffeite; Grandidierite; Musgravite; Red beryl|Bixbite; Demantoid; Tsavorite;
      Sphene|Titanite; Andalusite; Prehnite; Sugilite; Charoite; Seraphinite; Goshenite; Jeremejevite; Poudretteite;
      Serendibite; Hibonite; Pezzottaite; Euclase; Kornerupine; Sinhalite; Danburite; Hauyne|Haüyne; Zultanite|Diaspore;
      Padparadscha; Paraiba|Paraiba tourmaline; Spessartite; Rhodolite; Hiddenite; Moldavite; Variscite;
      Chrysocolla; Smithsonite; Cuprite; Scapolite; Petalite; Phenakite`,
    traps: {
      'Gold|Silver|Platinum|Copper': "Precious, but that's a metal.",
      'Cubic zirconia|CZ|Moissanite|Rhinestone|Glass': 'A lab-made or imitation stone — not on our list.',
    },
  },
  {
    id: 'ev-shapes',
    prompt: 'Name a two-dimensional shape',
    obvious: `Circle; Square; Triangle; Rectangle; Star; Heart; Oval`,
    offbeat: `Pentagon; Hexagon; Octagon; Diamond|Rhombus; Trapezoid|Trapezium; Parallelogram; Ellipse;
      Semicircle|Half circle; Crescent; Kite; Arrow; Cross`,
    obscure: `Heptagon|Septagon; Nonagon|Enneagon; Decagon; Dodecagon; Hendecagon|Undecagon; Polygon; Quadrilateral;
      Sector; Segment; Annulus|Ring; Isosceles triangle; Equilateral triangle; Scalene triangle;
      Right triangle|Right-angled triangle; Rhomboid; Teardrop; Spiral; Chevron`,
    oddball: `Deltoid; Trefoil; Quatrefoil; Reuleaux triangle; Lune; Icosagon; Arbelos; Superellipse; Squircle;
      Astroid; Cardioid; Lemniscate|Figure eight; Vesica piscis; Salinon; Tomahawk; Hypocycloid; Epicycloid;
      Pentagram; Hexagram; Octagram; Myriagon; Chiliagon; Megagon; Stadium|Discorectangle;
      Annular sector; Circular segment; Lens; Tangram; Gnomon; Bicorn; Cassini oval; Limacon`,
    traps: {
      'Cube|Sphere|Pyramid|Cylinder|Cone|Prism|Cuboid|Tetrahedron|Torus|Octahedron':
        "That's a 3D solid!",
      'Line|Point|Dot': "Too thin to count as a shape.",
    },
  },
  {
    id: 'ev-currencies',
    prompt: 'Name a currency used somewhere in the world today',
    obvious: `Dollar|US dollar; Euro; Pound|Pound sterling|Sterling|British pound; Yen; Peso`,
    offbeat: `Yuan|Renminbi|RMB; Rupee; Franc|Swiss franc|CFA franc; Ruble|Rouble; Won; Real; Rand; Krona; Krone;
      Lira; Dirham; Shekel; Baht; Dinar; Riyal|Rial`,
    obscure: `Zloty; Forint; Koruna; Rupiah; Ringgit; Dong; Shilling; Naira; Cedi; Birr; Kwacha; Hryvnia; Leu; Lari;
      Sol; Bolivar; Boliviano; Quetzal; Colon; Taka; Kyat; Tenge; Afghani; Dram; Manat; Som; Kip; Riel; Kwanza;
      Pula; Guarani; Lempira; Cordoba; Balboa; Gourde`,
    oddball: `Ngultrum; Pa'anga|Paanga; Ouguiya; Dobra; Tugrik|Togrog; Lilangeni; Loti; Ariary; Somoni; Vatu; Tala;
      Kina; Nakfa; Dalasi; Leone; Rufiyaa; Guilder|Florin; Denar; Convertible mark; Lek; Pataca; Escudo`,
    traps: {
      Kuna: 'Retired in 2023 when Croatia switched to the euro.',
      'Deutsche Mark|Deutschmark|Mark|Drachma|Peseta|Schilling|Markka|Punt|Tolar|Lats|Litas|Kroon':
        'Retired when its country adopted the euro.',
      'Bitcoin|Ethereum|Dogecoin': "We're sticking to national currencies.",
      'Doubloon|Ducat|Denarius|Sestertius|Groat': 'A historic coin — long out of circulation.',
    },
  },
  {
    id: 'ev-knots',
    prompt: 'Name a type of knot',
    obvious: `Square knot|Reef knot|Reef|Square; Bowline; Slip knot|Slipknot; Overhand knot|Overhand;
      Figure eight|Figure of eight|Figure-eight knot; Granny knot|Granny`,
    offbeat: `Clove hitch; Half hitch|Two half hitches; Sheet bend; Windsor|Windsor knot; Half Windsor;
      Four-in-hand|Four in hand; Hangman's knot|Noose; Fisherman's knot; Taut-line hitch|Tautline hitch;
      Trucker's hitch; Cleat hitch; Bow|Shoelace knot|Bow knot`,
    obscure: `Sheepshank; Timber hitch; Monkey's fist|Monkeys fist; Constrictor knot; Prusik|Prusik knot;
      Alpine butterfly|Butterfly knot; Double fisherman's; Improved clinch knot|Clinch knot; Palomar knot|Palomar;
      Surgeon's knot; Rolling hitch; Carrick bend; Highwayman's hitch; Munter hitch|Italian hitch;
      Girth hitch|Cow hitch|Lark's head; Anchor bend|Fisherman's bend; Blood knot|Barrel knot; Uni knot;
      Bowline on a bight; Running bowline; Turk's head; Zeppelin bend; Klemheist`,
    oddball: `Ashley stopper knot|Ashley stopper; Marlinspike hitch; Halyard hitch; Buntline hitch; Icicle hitch;
      Farrimond friction hitch; Distel hitch; Autoblock|French prusik; Bachmann hitch; Garda hitch;
      Water knot|Tape knot; Hunter's bend|Rigger's bend; Ashley bend; Racking bend; Heaving line bend;
      Diamond knot; Matthew Walker knot|Matthew Walker; Wall knot; Crown knot; Manrope knot; Footrope knot;
      Celtic button knot; Chinese button knot; Pratt knot|Shelby knot; Eldredge knot; Trinity knot;
      Balthus knot; Kelvin knot; Nicky knot; Dropper loop; Arbor knot; Snell knot; Albright knot;
      Bimini twist; Spider hitch; Surgeon's loop; Perfection loop; Cat's paw; Pile hitch; Rat-tail stopper`,
    stripWords: ['knot'],
    traps: {
      'Pretzel|Bun|Braid|Plait|Dreadlock': 'Knotty, but not a knot.',
    },
  },
  {
    id: 'ev-car-parts',
    prompt: 'Name a part of a car',
    obvious: `Engine|Motor; Wheel|Wheels; Tire|Tyre|Tires|Tyres; Steering wheel; Brakes|Brake; Battery; Seat|Seats;
      Door|Doors; Windshield|Windscreen; Headlight|Headlights; Mirror|Rearview mirror|Wing mirror|Side mirror;
      Horn; Trunk|Boot; Hood|Bonnet`,
    offbeat: `Transmission|Gearbox; Exhaust|Exhaust pipe|Tailpipe; Muffler|Silencer; Radiator; Alternator;
      Spark plug|Spark plugs; Bumper; Clutch; Axle; Accelerator|Gas pedal|Throttle; Brake pedal;
      Gear stick|Gearstick|Gear shift|Shifter|Gear lever; Dashboard|Dash; Speedometer; Seat belt|Seatbelt;
      Airbag|Air bag; Windshield wipers|Wipers|Windscreen wipers; Fuel tank|Gas tank|Petrol tank;
      Taillight|Tail lights|Brake lights; Turn signal|Indicator|Blinker; Suspension; Shock absorber|Shocks|Dampers;
      Fender|Wing; Hubcap|Hub cap|Wheel trim; Glove box|Glovebox|Glove compartment; Ignition; Odometer;
      Sunroof|Moonroof; Grille|Grill; License plate|Number plate|Registration plate; Spare tire|Spare wheel|Spare;
      Handbrake|Parking brake|Emergency brake; Window|Windows; Roof; Cup holder; Radio|Stereo`,
    obscure: `Starter motor|Starter; Fan belt|Serpentine belt|Drive belt; Timing belt|Cambelt|Timing chain; Oil filter;
      Air filter; Fuel pump; Water pump; Catalytic converter; Driveshaft|Drive shaft|Propshaft; Differential;
      Piston|Pistons; Crankshaft; Camshaft; Cylinder|Cylinders; Cylinder head; Head gasket;
      Carburetor|Carburettor; Fuel injector|Injectors; Turbocharger|Turbo; Supercharger; Brake pads;
      Brake disc|Brake rotor|Rotors; Brake caliper|Calipers; Master cylinder; Tie rod; Ball joint;
      Control arm|Wishbone; CV joint; Wheel bearing; Strut|Struts; Sway bar|Anti-roll bar; Leaf spring;
      Coil spring; Thermostat; Dipstick; Oil pan|Sump; Intake manifold; Exhaust manifold; Steering column;
      Steering rack|Rack and pinion; Fuse box; ECU|Engine control unit; Distributor; Flywheel; Valve|Valves`,
    oddball: `Torque converter; Solenoid; Rocker arm; Lifters|Tappets; Glow plug; EGR valve; Mass airflow sensor|MAF sensor;
      Oxygen sensor|O2 sensor|Lambda sensor; Throttle body; PCV valve; Harmonic balancer; Idler pulley;
      Belt tensioner|Tensioner; Wheel arch; Mud flap|Mudflap; Rocker panel|Sill; A-pillar|B-pillar|C-pillar|Pillar;
      Fuel rail; Intercooler; Panhard rod; Watts linkage; Drag link; Pitman arm; Kingpin; Slave cylinder;
      Clutch plate; Pressure plate; Throw-out bearing|Release bearing; Universal joint|U-joint; Transfer case;
      Limited-slip differential|LSD; Crumple zone; Firewall|Bulkhead; Cowl; Headliner; Parcel shelf; Tailgate;
      Running board; Roof rack; Tow bar|Tow hitch|Hitch; Lug nut|Wheel nut; Valve stem; Bead; Sidewall;
      Blower motor; Heater core; Evaporator; Condenser; Compressor; Expansion valve; Resonator; Downpipe;
      Knock sensor; Crank sensor|Crankshaft position sensor; Idle air control valve; Vacuum hose; Wiring harness`,
    traps: {
      'Petrol|Gas|Gasoline|Diesel|Oil|Coolant': 'A fluid it runs on — not a part.',
      'Driver|Passenger': "That's a person!",
    },
  },
]);
