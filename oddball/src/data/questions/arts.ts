import { defineQuestions } from '@/lib/game/define';

export const arts = defineQuestions('arts', [
  {
    id: 'arts-instruments',
    prompt: 'Name a musical instrument',
    obvious: `Piano; Guitar; Drums|Drum|Drum kit; Violin|Fiddle; Flute; Trumpet; Saxophone|Sax`,
    offbeat: `Cello; Clarinet; Trombone; Harp; Bass|Bass guitar|Double bass|Upright bass; Ukulele|Uke; Harmonica;
      Tuba; Banjo; Oboe; Accordion; Keyboard; Synthesizer|Synth; Viola; Xylophone; Tambourine; Triangle; Organ;
      Recorder; French horn|Horn; Bagpipes|Bagpipe; Cymbals|Cymbal; Mandolin; Bassoon; Piccolo`,
    obscure: `Sitar; Didgeridoo; Harpsichord; Marimba; Glockenspiel; Cornet; Euphonium; Timpani|Kettledrum;
      Bongos|Bongo; Congas|Conga; Djembe; Steelpan|Steel drum|Steel pan; Theremin; Lute; Lyre; Zither;
      Dulcimer|Hammered dulcimer; Kazoo; Castanets; Maracas; Cowbell; Vibraphone|Vibes; Celesta; Bugle;
      Sousaphone; Flugelhorn; Pan flute|Panpipes|Pan pipes; Ocarina; Tabla; Koto; Shamisen; Erhu; Bouzouki;
      Balalaika; Cajon; Melodica; Tin whistle|Penny whistle; Handbells|Bells; Gong; Spoons; Washboard;
      Jaw harp|Jew's harp|Mouth harp; Hurdy-gurdy|Hurdy gurdy; Kalimba|Mbira|Thumb piano`,
    oddball: `Nyckelharpa; Handpan|Hang; Ondes Martenot; Glass harmonica|Armonica; Serpent; Ophicleide; Sackbut;
      Crumhorn; Shawm; Theorbo; Viola da gamba|Gamba; Rebec; Psaltery; Cimbalom; Kora; Oud; Duduk; Zurna;
      Guzheng; Pipa; Sheng; Shakuhachi; Biwa; Gayageum; Sarangi; Sarod; Veena; Santoor; Shehnai; Bansuri;
      Mridangam; Ghatam; Tanpura|Tambura; Talking drum; Udu; Berimbau; Charango; Quena; Cuatro;
      Bandoneon; Concertina; Hardanger fiddle; Kantele; Bodhran; Uilleann pipes; Crwth; Contrabassoon;
      Heckelphone; Sarrusophone; Octobass; Stylophone; Mellotron; Keytar; Tromba marina; Waterphone;
      Daxophone; Musical saw|Saw; Vuvuzela; Alphorn|Alpenhorn; Lur; Carnyx; Rainstick; Guiro; Cabasa;
      Claves; Agogo; Slapstick|Whip; Flexatone; Vibraslap`,
    traps: {
      'Voice|Singing|Microphone|Mic': "Hard to argue — but we're after a made instrument.",
      'Amp|Amplifier|Speaker|Turntable|Record player': 'Gear, not an instrument.',
    },
  },
  {
    id: 'arts-painters',
    prompt: 'Name a famous painter',
    obvious: `Leonardo da Vinci|Da Vinci|Leonardo; Pablo Picasso|Picasso; Vincent van Gogh|Van Gogh;
      Claude Monet|Monet; Michelangelo; Rembrandt|Rembrandt van Rijn`,
    offbeat: `Salvador Dali|Dali; Frida Kahlo|Kahlo|Frida; Andy Warhol|Warhol; Henri Matisse|Matisse;
      Johannes Vermeer|Vermeer; Edvard Munch|Munch; Pierre-Auguste Renoir|Renoir; Edgar Degas|Degas; Raphael;
      Jackson Pollock|Pollock; Gustav Klimt|Klimt; Paul Cezanne|Cezanne; Georgia O'Keeffe|O'Keeffe;
      Sandro Botticelli|Botticelli; Caravaggio; Bob Ross; Banksy`,
    obscure: `Edouard Manet|Manet; Paul Gauguin|Gauguin; Wassily Kandinsky|Kandinsky; Piet Mondrian|Mondrian;
      Rene Magritte|Magritte; Francisco Goya|Goya; Diego Velazquez|Velazquez; J. M. W. Turner|Turner|William Turner;
      John Constable|Constable; Hieronymus Bosch|Bosch; Jan van Eyck|Van Eyck; Peter Paul Rubens|Rubens; Titian;
      Edward Hopper|Hopper; Mark Rothko|Rothko; Roy Lichtenstein|Lichtenstein; Jean-Michel Basquiat|Basquiat;
      Georges Seurat|Seurat; Henri de Toulouse-Lautrec|Toulouse-Lautrec; Marc Chagall|Chagall; Paul Klee|Klee;
      Joan Miro|Miro; Keith Haring|Haring; Norman Rockwell|Rockwell; Grant Wood;
      James McNeill Whistler|Whistler; Katsushika Hokusai|Hokusai; David Hockney|Hockney; Francis Bacon;
      Lucian Freud; Pieter Bruegel|Bruegel|Brueghel; Albrecht Durer|Durer; El Greco; Giotto;
      Artemisia Gentileschi|Gentileschi; Camille Pissarro|Pissarro; Mary Cassatt|Cassatt; Winslow Homer;
      John Singer Sargent|Sargent; Egon Schiele|Schiele; Amedeo Modigliani|Modigliani;
      Tamara de Lempicka|Lempicka; Diego Rivera|Rivera; Yayoi Kusama|Kusama`,
    oddball: `Hilma af Klint; Caspar David Friedrich; Kazimir Malevich|Malevich; Jacques-Louis David;
      Eugene Delacroix|Delacroix; Jean-Auguste-Dominique Ingres|Ingres; Theodore Gericault|Gericault;
      Fra Angelico; Piero della Francesca; Paolo Uccello|Uccello; Andrea Mantegna|Mantegna; Tintoretto;
      Paolo Veronese|Veronese; Canaletto; Giovanni Bellini; Pontormo; Parmigianino; Giuseppe Arcimboldo|Arcimboldo;
      Frans Hals; Jan Steen; Pieter de Hooch; Rogier van der Weyden; Hans Holbein|Holbein; Lucas Cranach|Cranach;
      Matthias Grunewald|Grunewald; William Blake; Thomas Gainsborough|Gainsborough; Joshua Reynolds;
      George Stubbs|Stubbs; Dante Gabriel Rossetti|Rossetti; John Everett Millais|Millais; Ilya Repin|Repin;
      Ivan Aivazovsky|Aivazovsky; Utagawa Hiroshige|Hiroshige; Kitagawa Utamaro|Utamaro; Leonora Carrington;
      Remedios Varo; Agnes Martin; Lee Krasner; Helen Frankenthaler; Joan Mitchell; Cy Twombly|Twombly;
      Gerhard Richter|Richter; Anselm Kiefer|Kiefer; Paula Rego; Bridget Riley; Sonia Delaunay;
      Robert Delaunay; Fernand Leger|Leger; Georges Braque|Braque; Juan Gris; Henri Rousseau|Rousseau;
      Odilon Redon|Redon; Pierre Bonnard|Bonnard; Edouard Vuillard|Vuillard; Berthe Morisot|Morisot;
      Gustave Courbet|Courbet; Jean-Francois Millet|Millet; Camille Corot|Corot; Albert Bierstadt|Bierstadt;
      Thomas Cole; Frederic Edwin Church; Andrew Wyeth|Wyeth; Jacob Lawrence; Kehinde Wiley; Amy Sherald;
      Jose Clemente Orozco|Orozco; David Alfaro Siqueiros|Siqueiros; Fernando Botero|Botero;
      Rufino Tamayo|Tamayo; Wifredo Lam; Tarsila do Amaral; Raja Ravi Varma|Ravi Varma; Amrita Sher-Gil;
      M. F. Husain|Husain; Qi Baishi; Zhang Daqian; Albert Namatjira|Namatjira; Emily Kame Kngwarreye;
      Sidney Nolan; Tom Roberts; Akseli Gallen-Kallela; Vilhelm Hammershoi|Hammershoi; Anders Zorn|Zorn`,
    traps: {
      'Auguste Rodin|Rodin|Donatello|Bernini|Gian Lorenzo Bernini|Canova|Brancusi':
        'Best known as a sculptor!',
      'Ansel Adams|Annie Leibovitz|Dorothea Lange|Cindy Sherman': 'A photographer, not a painter.',
    },
  },
  {
    id: 'arts-composers',
    prompt: 'Name a classical composer',
    obvious: `Wolfgang Amadeus Mozart|Mozart; Ludwig van Beethoven|Beethoven; Johann Sebastian Bach|Bach|JS Bach;
      Frederic Chopin|Chopin; Pyotr Ilyich Tchaikovsky|Tchaikovsky; Antonio Vivaldi|Vivaldi`,
    offbeat: `George Frideric Handel|Handel; Joseph Haydn|Haydn; Johannes Brahms|Brahms; Franz Schubert|Schubert;
      Claude Debussy|Debussy; Richard Wagner|Wagner; Giuseppe Verdi|Verdi; Giacomo Puccini|Puccini;
      Franz Liszt|Liszt; Felix Mendelssohn|Mendelssohn; Robert Schumann|Schumann; Antonin Dvorak|Dvorak;
      Igor Stravinsky|Stravinsky; Sergei Rachmaninoff|Rachmaninoff|Rachmaninov; Gustav Mahler|Mahler;
      Strauss|Johann Strauss|Richard Strauss|Johann Strauss II; Maurice Ravel|Ravel; Edvard Grieg|Grieg;
      George Gershwin|Gershwin; Johann Pachelbel|Pachelbel; Gustav Holst|Holst; Edward Elgar|Elgar;
      Gioachino Rossini|Rossini; Georges Bizet|Bizet`,
    obscure: `Sergei Prokofiev|Prokofiev; Dmitri Shostakovich|Shostakovich; Erik Satie|Satie; Jean Sibelius|Sibelius;
      Modest Mussorgsky|Mussorgsky; Nikolai Rimsky-Korsakov|Rimsky-Korsakov; Henry Purcell|Purcell;
      Claudio Monteverdi|Monteverdi; Georg Philipp Telemann|Telemann; Domenico Scarlatti|Scarlatti;
      Hector Berlioz|Berlioz; Camille Saint-Saens|Saint-Saens; Gabriel Faure|Faure; Anton Bruckner|Bruckner;
      Bedrich Smetana|Smetana; Alexander Borodin|Borodin; Bela Bartok|Bartok; Aaron Copland|Copland;
      Samuel Barber|Barber; Leonard Bernstein|Bernstein; Benjamin Britten|Britten;
      Ralph Vaughan Williams|Vaughan Williams; Philip Glass; Steve Reich; Arvo Part; John Cage;
      Arnold Schoenberg|Schoenberg; Niccolo Paganini|Paganini; Antonio Salieri|Salieri; Clara Schumann;
      Jacques Offenbach|Offenbach; Leo Delibes|Delibes; Charles Gounod|Gounod; Jules Massenet|Massenet;
      Gaetano Donizetti|Donizetti; Vincenzo Bellini|Bellini; Carl Maria von Weber|Weber;
      Tomaso Albinoni|Albinoni; Arcangelo Corelli|Corelli; Luigi Boccherini|Boccherini; Mikhail Glinka|Glinka;
      Alexander Scriabin|Scriabin; Leos Janacek|Janacek; Hildegard of Bingen|Hildegard; Gyorgy Ligeti|Ligeti;
      Olivier Messiaen|Messiaen; Francis Poulenc|Poulenc; Charles Ives|Ives; Scott Joplin|Joplin`,
    oddball: `Giovanni Pierluigi da Palestrina|Palestrina; Christoph Willibald Gluck|Gluck;
      Jean-Baptiste Lully|Lully; Jean-Philippe Rameau|Rameau; Francois Couperin|Couperin;
      Dieterich Buxtehude|Buxtehude; Giovanni Battista Pergolesi|Pergolesi; Fanny Mendelssohn|Fanny Hensel;
      Henryk Gorecki|Gorecki; Anton Webern|Webern; Alban Berg|Berg; Cesar Franck|Franck;
      Johann Nepomuk Hummel|Hummel; Carl Czerny|Czerny; Muzio Clementi|Clementi; Josquin des Prez|Josquin;
      Thomas Tallis|Tallis; William Byrd|Byrd; John Dowland|Dowland; Carlo Gesualdo|Gesualdo;
      Gregorio Allegri|Allegri; Heinrich Biber|Biber; Jan Dismas Zelenka|Zelenka; Johann Stamitz|Stamitz;
      Louis Spohr|Spohr; Charles-Valentin Alkan|Alkan; Louis Moreau Gottschalk|Gottschalk;
      Mily Balakirev|Balakirev; Cesar Cui|Cui; Alexander Glazunov|Glazunov; Nikolai Medtner|Medtner;
      Karol Szymanowski|Szymanowski; Witold Lutoslawski|Lutoslawski; Krzysztof Penderecki|Penderecki;
      Carl Nielsen|Nielsen; Franz Berwald|Berwald; Ottorino Respighi|Respighi; Ferruccio Busoni|Busoni;
      Bohuslav Martinu|Martinu; Zoltan Kodaly|Kodaly; George Enescu|Enescu; Heitor Villa-Lobos|Villa-Lobos;
      Alberto Ginastera|Ginastera; Astor Piazzolla|Piazzolla; Carlos Chavez|Chavez; Toru Takemitsu|Takemitsu;
      Tan Dun; Iannis Xenakis|Xenakis; Karlheinz Stockhausen|Stockhausen; Pierre Boulez|Boulez;
      Luciano Berio|Berio; Alfred Schnittke|Schnittke; Sofia Gubaidulina|Gubaidulina;
      Galina Ustvolskaya|Ustvolskaya; Kaija Saariaho|Saariaho; Florence Price; William Grant Still;
      Amy Beach; Lili Boulanger; Nadia Boulanger; Cecile Chaminade|Chaminade; Ethel Smyth;
      Rebecca Clarke; Barbara Strozzi|Strozzi; Francesca Caccini; Joseph Bologne|Chevalier de Saint-Georges;
      Samuel Coleridge-Taylor|Coleridge-Taylor`,
    traps: {
      'Elvis|Elvis Presley|John Lennon|Paul McCartney|Freddie Mercury|Michael Jackson|Taylor Swift':
        'A musical legend — but not a classical composer.',
      'John Williams|Hans Zimmer|Ennio Morricone|Howard Shore': 'A film composer — not on our classical list.',
    },
  },
  {
    id: 'arts-shakespeare',
    prompt: 'Name a play by William Shakespeare',
    obvious: `Hamlet; Romeo and Juliet; Macbeth; Othello; King Lear|Lear;
      A Midsummer Night's Dream|Midsummer Night's Dream`,
    offbeat: `The Tempest; Julius Caesar; Much Ado About Nothing|Much Ado; Twelfth Night; The Merchant of Venice;
      The Taming of the Shrew; As You Like It; Richard III|Richard the Third|Richard 3; Henry V|Henry the Fifth|Henry 5;
      Antony and Cleopatra`,
    obscure: `The Winter's Tale; Coriolanus; Titus Andronicus; Measure for Measure;
      All's Well That Ends Well|All's Well; The Comedy of Errors; The Two Gentlemen of Verona;
      Love's Labour's Lost|Loves Labors Lost; The Merry Wives of Windsor|Merry Wives;
      Richard II|Richard the Second|Richard 2; Henry IV|Henry IV Part 1|Henry IV Part 2|Henry the Fourth|Henry 4;
      Timon of Athens; Troilus and Cressida`,
    oddball: `Pericles|Pericles, Prince of Tyre; Cymbeline;
      Henry VI|Henry VI Part 1|Henry VI Part 2|Henry VI Part 3|Henry the Sixth|Henry 6;
      Henry VIII|Henry the Eighth|All Is True|Henry 8; King John; The Two Noble Kinsmen;
      Edward III|Edward the Third|Edward 3`,
    traps: {
      'Doctor Faustus|Dr Faustus|The Jew of Malta|Tamburlaine|Edward II': "That's Christopher Marlowe!",
      'Sonnets|Venus and Adonis|The Rape of Lucrece': 'Shakespeare wrote it — but it is a poem, not a play.',
      'West Side Story|Kiss Me Kate|The Lion King': 'Inspired by Shakespeare, but not by him.',
    },
  },
  {
    id: 'arts-dance-styles',
    prompt: 'Name a style of dance',
    obvious: `Ballet; Salsa; Tango; Waltz; Hip hop; Tap; Jazz; Breakdancing|Breaking|Breakdance`,
    offbeat: `Contemporary; Ballroom; Swing; Foxtrot; Cha-cha|Cha cha cha; Rumba; Samba; Line dancing; Square dance;
      Flamenco; Belly dance|Belly dancing; Bachata; Merengue; Polka; Irish dance|Irish dancing|Step dance;
      Lindy hop; Charleston; Jive; Disco; Twist; Moonwalk`,
    obscure: `Paso doble; Quickstep; Viennese waltz; Mambo; Krumping|Krump; Popping; Locking; Voguing|Vogue;
      Kathak; Bharatanatyam; Bhangra; Hula; Haka; Kizomba; Zouk; Bolero; Can-can|Cancan; Morris dance|Morris;
      Clogging; Ceilidh; Cumbia; Tarantella; Mazurka; Polonaise; Hustle; West Coast swing; East Coast swing;
      Two-step; Contra dance; Reel; Jig; Minuet; Quadrille; Electric slide; Shuffle; Robot; Zumba`,
    oddball: `Odissi; Kuchipudi; Butoh; Krakowiak; Hopak; Sirtaki; Balboa; Shag; Gavotte; Sarabande; Galliard; Pavane;
      Bourree; Allemande; Gigue; Cotillion; Schottische; Tinikling; Dabke; Attan; Gumboot dance|Gumboot;
      Pantsula; Kuduro; Azonto; Soukous; Ndombolo; Kecak; Bon Odori; Sardana; Jota; Sevillanas; Fandango;
      Maypole dance; Sword dance; Highland fling; Strathspey; Lambada; Forro; Frevo; Joropo; Marinera;
      Cueca; Kolo; Hora; Csardas; Kazachok; Lezginka`,
  },
  {
    id: 'arts-movements',
    prompt: 'Name an art movement or period',
    obvious: `Impressionism; Renaissance; Cubism; Surrealism; Pop art; Baroque`,
    offbeat: `Abstract expressionism; Expressionism; Romanticism; Realism; Dada|Dadaism; Art Nouveau; Art Deco;
      Modernism; Minimalism; Post-impressionism; Pointillism; Gothic; Street art|Graffiti; Abstract art|Abstract`,
    obscure: `Fauvism; Futurism; Rococo; Neoclassicism; Mannerism; Bauhaus; De Stijl; Constructivism;
      Suprematism; Op art; Conceptual art; Pre-Raphaelites|Pre-Raphaelite Brotherhood; Hudson River School;
      Symbolism; Harlem Renaissance; Photorealism|Hyperrealism; Arts and Crafts; Neo-expressionism;
      Young British Artists|YBA; Ashcan School; Socialist realism; Land art; Fluxus`,
    oddball: `Vorticism; Orphism; Precisionism; Regionalism; Social realism; Les Nabis|Nabis; Die Brucke|Brucke;
      Der Blaue Reiter|Blue Rider; Arte Povera; Tonalism; Luminism; Synthetism; Cloisonnism; Rayonism; Purism;
      Tachisme; Lyrical abstraction; Color field|Colour field; Kinetic art; Lowbrow|Pop surrealism; Superflat;
      Mono-ha; Gutai; Stuckism; Costumbrismo; Tenebrism; Divisionism; Macchiaioli; Peredvizhniki|The Wanderers;
      Vienna Secession|Secession; Jugendstil; Nihonga; Ukiyo-e`,
  },
]);
