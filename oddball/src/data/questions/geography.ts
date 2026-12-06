import { defineQuestions } from '@/lib/game/define';

export const geography = defineQuestions('geography', [
  {
    id: 'geo-south-america',
    prompt: 'Name a country in South America',
    obvious: `Brazil; Argentina`,
    offbeat: `Colombia; Peru; Chile; Venezuela`,
    obscure: `Ecuador; Bolivia; Uruguay; Paraguay`,
    oddball: `Guyana; Suriname`,
    traps: {
      'French Guiana': 'So close — French Guiana is an overseas region of France, not a country.',
      'Falkland Islands|Falklands': 'A British Overseas Territory, not a country.',
      'Mexico|Panama|Costa Rica': 'That one is in North or Central America.',
    },
  },
  {
    id: 'geo-africa',
    prompt: 'Name a country in Africa',
    obvious: `Egypt; South Africa; Nigeria; Kenya; Morocco`,
    offbeat: `Ethiopia; Ghana; Algeria; Tanzania; Uganda; Somalia; Sudan; Zimbabwe; Libya; Tunisia;
      Madagascar; Senegal; Rwanda;
      Democratic Republic of the Congo|DRC|DR Congo|Congo-Kinshasa|Democratic Republic of Congo|Zaire`,
    obscure: `Cameroon; Angola; Mozambique; Namibia; Botswana; Zambia; Mali; Niger; Chad;
      Ivory Coast|Côte d'Ivoire|Cote d Ivoire; Republic of the Congo|Congo|Congo-Brazzaville|Republic of Congo;
      Malawi; Sierra Leone; Liberia; Gambia|The Gambia; Burkina Faso; Eritrea; South Sudan; Mauritius;
      Guinea; Benin; Togo; Gabon; Mauritania; Lesotho; Burundi`,
    oddball: `Djibouti; Eswatini|Swaziland; Equatorial Guinea; Guinea-Bissau; Central African Republic|CAR;
      Comoros; Seychelles; Cape Verde|Cabo Verde; São Tomé and Príncipe|Sao Tome`,
    traps: {
      'Western Sahara': 'A disputed territory rather than a widely recognised country.',
      Somaliland: 'Self-declared, but not widely recognised as a country.',
      'Africa': 'That is the whole continent!',
    },
  },
  {
    id: 'geo-us-canada-border',
    prompt: 'Name a US state that shares a border with Canada',
    hint: 'Land or water borders both count.',
    note: 'Ohio and Pennsylvania meet Canada in the middle of Lake Erie.',
    obvious: `Alaska; Washington|Washington State; Montana; Michigan; New York|New York State`,
    offbeat: `Maine; Minnesota; North Dakota; Vermont`,
    obscure: `Idaho; New Hampshire`,
    oddball: `Ohio; Pennsylvania`,
    traps: {
      Wisconsin: "So close — Wisconsin doesn't quite reach the Canadian border.",
      'South Dakota': 'North Dakota sits in between.',
      Oregon: 'Washington sits in between.',
    },
  },
  {
    id: 'geo-germany-neighbours',
    prompt: 'Name a country that borders Germany',
    obvious: `France; Austria; Poland; Switzerland`,
    offbeat: `Netherlands|Holland; Belgium; Czech Republic|Czechia`,
    obscure: `Denmark`,
    oddball: `Luxembourg`,
    traps: {
      Liechtenstein: 'Liechtenstein borders Austria and Switzerland, but not Germany.',
      Italy: 'Austria and Switzerland sit in between.',
      Hungary: 'Austria sits in between.',
    },
  },
  {
    id: 'geo-eu-capitals',
    prompt: 'Name the capital city of a European Union member country',
    obvious: `Paris; Berlin; Rome; Madrid`,
    offbeat: `Amsterdam; Brussels; Vienna; Lisbon; Athens; Dublin; Stockholm; Copenhagen; Prague`,
    obscure: `Warsaw; Budapest; Helsinki; Bucharest; Sofia; Luxembourg|Luxembourg City`,
    oddball: `Zagreb; Bratislava; Ljubljana; Tallinn; Riga; Vilnius; Valletta; Nicosia`,
    traps: {
      London: 'The United Kingdom left the EU in 2020.',
      Oslo: "Norway isn't an EU member.",
      'Bern|Berne': "Switzerland isn't an EU member.",
      Reykjavik: "Iceland isn't an EU member.",
      'Geneva|Zurich|Milan|Barcelona|Munich|Frankfurt|Hamburg|Rotterdam|Porto|Krakow|Lyon|Marseille':
        'A great city, but not the capital.',
    },
  },
  {
    id: 'geo-mediterranean',
    prompt: 'Name a UN member country with a Mediterranean coastline',
    obvious: `Italy; Greece; Spain; France`,
    offbeat: `Turkey|Türkiye; Egypt; Croatia; Cyprus; Malta; Israel; Morocco; Tunisia`,
    obscure: `Lebanon; Libya; Algeria; Syria; Albania; Montenegro`,
    oddball: `Monaco; Slovenia; Bosnia and Herzegovina|Bosnia`,
    traps: {
      Portugal: 'Portugal faces the Atlantic only.',
      Jordan: "Jordan's only coast is on the Red Sea.",
      Gibraltar: 'A British Overseas Territory, not a country.',
      'Palestine|Gaza': 'This list counts UN member states; Palestine is a UN observer state.',
    },
  },
  {
    id: 'geo-stan',
    prompt: 'Name a country whose name ends in "-stan"',
    obvious: `Pakistan; Afghanistan`,
    offbeat: `Kazakhstan; Uzbekistan`,
    obscure: `Turkmenistan; Tajikistan`,
    oddball: `Kyrgyzstan|Kyrgyz Republic`,
    traps: {
      'Kurdistan|Tatarstan|Dagestan|Bashkortostan|Balochistan|Baluchistan|Karakalpakstan':
        'A region, not a sovereign country.',
    },
  },
  {
    id: 'geo-central-america',
    prompt: 'Name a country in Central America',
    obvious: `Panama; Costa Rica`,
    offbeat: `Guatemala; Honduras`,
    obscure: `Nicaragua; El Salvador`,
    oddball: `Belize`,
    traps: {
      Mexico: 'Usually counted as North America rather than Central America.',
      'Cuba|Jamaica|Haiti|Dominican Republic|Puerto Rico': "That's in the Caribbean.",
    },
  },
  {
    id: 'geo-canada-provinces',
    prompt: 'Name a Canadian province or territory',
    obvious: `Ontario; Quebec; British Columbia|BC`,
    offbeat: `Alberta; Nova Scotia; Manitoba`,
    obscure: `Saskatchewan; New Brunswick; Newfoundland and Labrador|Newfoundland|Labrador;
      Prince Edward Island|PEI; Yukon`,
    oddball: `Northwest Territories|NWT; Nunavut`,
    traps: {
      'Toronto|Montreal|Vancouver|Ottawa|Calgary': "That's a city, not a province.",
    },
  },
  {
    id: 'geo-australia',
    prompt: 'Name an Australian state or territory',
    hint: 'External territories count too.',
    obvious: `New South Wales|NSW; Victoria; Queensland`,
    offbeat: `Western Australia|WA; Tasmania`,
    obscure: `South Australia|SA; Northern Territory|NT; Australian Capital Territory|ACT`,
    oddball: `Jervis Bay Territory|Jervis Bay; Christmas Island; Norfolk Island;
      Cocos Islands|Cocos (Keeling) Islands|Keeling Islands; Ashmore and Cartier Islands;
      Coral Sea Islands; Heard Island and McDonald Islands|Heard Island;
      Australian Antarctic Territory`,
    traps: {
      'Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra|Darwin|Hobart': "That's a city.",
    },
  },
  {
    id: 'geo-us-m',
    prompt: 'Name a US state that starts with the letter M',
    obvious: `Michigan; Massachusetts; Maine`,
    offbeat: `Minnesota; Missouri; Maryland`,
    obscure: `Mississippi`,
    oddball: `Montana`,
  },
  {
    id: 'geo-us-vowel',
    prompt: 'Name a US state that starts with a vowel',
    obvious: `Alabama; Alaska; Arizona; Ohio`,
    offbeat: `Oregon; Iowa; Utah; Illinois`,
    obscure: `Indiana; Oklahoma; Arkansas`,
    oddball: `Idaho`,
  },
  {
    id: 'geo-oceans',
    prompt: "Name one of the world's five oceans",
    obvious: `Pacific; Atlantic`,
    offbeat: `Indian`,
    obscure: `Arctic`,
    oddball: `Southern|Antarctic`,
    stripWords: ['ocean'],
    traps: {
      'Mediterranean|Caribbean|Baltic|Red|North|Black|Dead': "That's a sea, not an ocean.",
    },
  },
  {
    id: 'geo-equator',
    prompt: 'Name a country the Equator passes through',
    hint: 'Land or territorial waters.',
    obvious: `Ecuador; Brazil; Kenya`,
    offbeat: `Indonesia; Colombia; Uganda;
      Democratic Republic of the Congo|DRC|DR Congo|Congo-Kinshasa|Democratic Republic of Congo`,
    obscure: `Somalia; Gabon; Republic of the Congo|Congo|Congo-Brazzaville|Republic of Congo; Maldives`,
    oddball: `Kiribati; São Tomé and Príncipe|Sao Tome`,
    traps: {
      Peru: 'Close! The Equator passes just north of Peru.',
      Tanzania: 'Close! The Equator passes just north of Tanzania.',
      Singapore: 'Singapore sits about one degree north of the Equator.',
    },
  },
  {
    id: 'geo-hawaii',
    prompt: 'Name one of the eight main Hawaiian Islands',
    obvious: `Maui; Oahu; Hawaii|Big Island|Hawaii Island`,
    offbeat: `Kauai`,
    obscure: `Molokai; Lanai`,
    oddball: `Niihau; Kahoolawe`,
    stripWords: ['island'],
    traps: {
      'Honolulu|Waikiki|Hilo': "That's a place on one of the islands.",
    },
  },
  {
    id: 'geo-us-capitals',
    prompt: 'Name a US state capital',
    obvious: `Sacramento; Austin; Boston; Atlanta; Denver; Honolulu; Phoenix; Nashville`,
    offbeat: `Albany; Tallahassee; Salt Lake City; Columbus; Indianapolis; Richmond; Raleigh;
      Oklahoma City; Saint Paul; Springfield; Baton Rouge; Boise; Santa Fe; Little Rock; Providence;
      Harrisburg; Olympia; Juneau; Carson City; Lansing; Madison; Hartford`,
    obscure: `Annapolis; Trenton; Montgomery; Columbia; Charleston; Jackson; Jefferson City; Des Moines;
      Topeka; Lincoln; Concord; Frankfort; Helena; Salem; Dover`,
    oddball: `Pierre; Montpelier; Augusta; Bismarck; Cheyenne`,
    traps: {
      'Los Angeles|San Francisco|New York City|NYC|Chicago|Houston|Seattle|Miami|Philadelphia|Las Vegas|Dallas|Detroit|Portland|Anchorage|New Orleans|San Diego|Kansas City|Milwaukee|Louisville|Charlotte':
        'A big city, but not the state capital.',
      'Washington DC|District of Columbia': "That's the nation's capital, not a state capital.",
    },
  },
]);
