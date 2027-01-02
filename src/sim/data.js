// Static game data: calendar, crops, buildings, technology and progression.

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

export const SEASON_LABEL = ['Lean Season', 'Lean Season', 'Lean Season', 'Harvest', 'Drying & Storage',
  'Dry Season', 'Auction Season', 'Building Season', 'Dry Season', 'Land Preparation',
  'Planting Season', 'Planting Season'];

export const isRainy = (m) => m >= 10 || m <= 3;
export const isLean = (m) => m <= 2;
export const isAuctionOpen = (m) => m >= 3 && m <= 8;

// yield: kg per field in ideal conditions. price: MK per kg.
export const CROPS = {
  maize:       { name: 'Maize (chimanga)', yield: 10000, price: 700, harvest: 3, store: 'maize', feeds: 1 },
  cassava:     { name: 'Cassava', yield: 9000, price: 300, harvest: 4, store: 'maize', feeds: 0.6, hardy: true },
  sweetpotato: { name: 'Sweet potatoes', yield: 7500, price: 350, harvest: 3, store: 'maize', feeds: 0.6 },
  pigeonpea:   { name: 'Pigeon peas', yield: 2200, price: 900, harvest: 6, store: 'maize', feeds: 1, legume: true, hardy: true },
  groundnuts:  { name: 'Groundnuts (mtedza)', yield: 2600, price: 900, harvest: 3, store: 'groundnuts', legume: true },
  soya:        { name: 'Soya beans', yield: 2400, price: 850, harvest: 3, store: 'soya', legume: true },
  tobacco:     { name: 'Tobacco (fodya)', yield: 1400, price: 2200, harvest: 3, store: 'tobacco', drains: 2 },
  cotton:      { name: 'Cotton', yield: 2000, price: 800, harvest: 4, store: 'cotton', drains: 1.4 },
  sunflower:   { name: 'Sunflower', yield: 2100, price: 700, harvest: 3, store: 'sunflower' },
};

export const GOODS = {
  maize: { name: 'Maize', price: 700 },
  tobacco: { name: 'Tobacco', price: 2200 },
  groundnuts: { name: 'Groundnuts', price: 900 },
  soya: { name: 'Soya', price: 850 },
  cotton: { name: 'Cotton', price: 800 },
  sunflower: { name: 'Sunflower', price: 700 },
  chambo: { name: 'Chambo & usipa', price: 3200 },
};

export const TRANSPORT = [
  { name: 'Footpaths', cost: 0, bonus: 0.75, mud: 0.6, tier: 1 },
  { name: 'Kabaza (bicycle taxis)', cost: 250000, bonus: 0.88, mud: 0.72, tier: 1 },
  { name: 'Boda-boda (motorbikes)', cost: 900000, bonus: 1.0, mud: 0.82, tier: 2 },
  { name: 'Matola (minibuses)', cost: 2200000, bonus: 1.08, mud: 0.88, tier: 2 },
  { name: 'Auction cargo trucks', cost: 5500000, bonus: 1.2, mud: 0.94, tier: 3 },
];

export const PLOUGH = [
  { name: 'Hand hoe', cost: 0, labor: 1, yield: 1, tier: 1 },
  { name: 'Oxen plough', cost: 700000, labor: 0.7, yield: 1.08, tier: 1, needs: 'kraal' },
  { name: 'Small tractor', cost: 4500000, labor: 0.45, yield: 1.18, tier: 2 },
];

export const ENERGY = [
  { name: 'Firewood', cost: 0, wood: 1, tier: 1 },
  { name: 'Charcoal stoves', cost: 400000, wood: 0.7, tier: 2 },
];

export const CATEGORIES = {
  housing: 'Housing',
  farming: 'Farming / Agri',
  water: 'Water & Sanitation',
  commerce: 'Commerce / Mills',
  materials: 'Materials Chain',
  services: 'Services / Clinic',
};

// cost in MK, bricks in units, time in months, workers = jobs.
export const BUILDINGS = {
  hut: { cat: 'housing', name: 'Traditional Compound', w: 3, h: 3, cost: 120000, time: 1, housing: 60, tier: 1,
    desc: 'Wattle-and-daub huts under thatch.' },
  brickhouse: { cat: 'housing', name: 'Burnt-Brick Houses', w: 3, h: 3, cost: 450000, bricks: 8000, time: 2, housing: 110, tier: 2,
    desc: 'Njilika walls with malata roofs.' },
  townblock: { cat: 'housing', name: 'Town Shopfronts', w: 4, h: 3, cost: 1600000, bricks: 18000, time: 3, housing: 180, income: 60000, tier: 3,
    desc: 'Plastered main-street blocks with rooftop solar.' },

  field: { cat: 'farming', name: 'Crop Field', w: 6, h: 5, cost: 80000, time: 1, workers: 25, tier: 1,
    desc: 'Choose a crop. Planted Nov–Dec, harvested from April. Rotate crops or rest fallow to keep soil fertile.' },
  crib: { cat: 'farming', name: 'Grain Crib (Nkhokwe)', w: 2, h: 2, cost: 60000, time: 1, storage: 12000, tier: 1,
    desc: 'Raised store that cuts pest and rot losses.' },
  silo: { cat: 'farming', name: 'Community Silo', w: 3, h: 3, cost: 1800000, bricks: 6000, time: 2, storage: 60000, tier: 2,
    desc: 'Sealed storage with very low losses.' },
  kraal: { cat: 'farming', name: 'Livestock Kraal', w: 4, h: 3, cost: 350000, time: 1, workers: 8, income: 55000, tier: 1,
    desc: 'Chickens, mbuzi and ng’ombe. Enables the oxen plough.' },
  fishery: { cat: 'farming', name: 'Fishing Landing', w: 3, h: 2, cost: 250000, time: 1, workers: 15, nearWater: true, tier: 1,
    desc: 'Catches chambo and usipa. Must be beside the river.' },
  woodlot: { cat: 'farming', name: 'Woodlot', w: 4, h: 4, cost: 90000, time: 1, workers: 4, tier: 1,
    desc: 'Replants miombo to offset firewood cutting.' },

  well: { cat: 'water', name: 'Rope Well', w: 2, h: 2, cost: 70000, time: 1, water: 140, tier: 1,
    desc: 'Cheap, but dries in the late dry season.' },
  borehole: { cat: 'water', name: 'Afridev Borehole', w: 2, h: 2, cost: 850000, time: 1, water: 455, tier: 1,
    desc: 'Hand pump with clean, reliable water.' },
  solarpump: { cat: 'water', name: 'Solar Borehole', w: 2, h: 2, cost: 2400000, time: 2, water: 800, tier: 2,
    desc: 'Solar pump and tank.' },
  kiosk: { cat: 'water', name: 'Piped Water Kiosk', w: 2, h: 2, cost: 1300000, bricks: 2000, time: 2, water: 900, needsPower: true, tier: 3,
    desc: 'Piped supply. Needs the solar mini-grid.' },
  latrine: { cat: 'water', name: 'VIP Latrines', w: 2, h: 2, cost: 110000, time: 1, sanitation: 320, tier: 1,
    desc: 'Ventilated latrines reduce cholera.' },

  chigayo: { cat: 'commerce', name: 'Maize Mill (Chigayo)', w: 3, h: 3, cost: 1100000, time: 2, workers: 3, income: 180000, tier: 1,
    desc: 'Diesel hammer mill, 850 kg/day. Uses 60 L fuel a month.' },
  stalls: { cat: 'commerce', name: 'Market Stalls', w: 5, h: 4, cost: 200000, time: 1, workers: 12, income: 90000, tier: 1,
    desc: 'Open-air vegetable and chitenje stalls.' },
  golosale: { cat: 'commerce', name: 'Grocery (Golosale)', w: 3, h: 3, cost: 500000, bricks: 4000, time: 1, workers: 4, income: 80000, tier: 2,
    desc: 'Dry goods, soap, salt and airtime.' },
  tailor: { cat: 'commerce', name: 'Tailoring Shop', w: 3, h: 3, cost: 420000, bricks: 4000, time: 1, workers: 4, income: 60000, tier: 2,
    desc: 'School uniforms and chitenje.' },
  bikeshop: { cat: 'commerce', name: 'Bicycle Repair', w: 3, h: 3, cost: 380000, bricks: 3000, time: 1, workers: 3, income: 55000, tier: 2,
    desc: 'Keeps the kabaza riders moving.' },
  depot: { cat: 'commerce', name: 'Fertilizer Depot', w: 3, h: 3, cost: 800000, bricks: 5000, time: 2, workers: 4, income: 40000, tier: 2,
    desc: 'Cuts commercial fertilizer prices by 15%.' },
  market: { cat: 'commerce', name: 'Covered Marketplace', w: 6, h: 5, cost: 2600000, bricks: 12000, time: 2, workers: 40, income: 320000, tier: 2,
    desc: 'Permanent shelter. +8% on all crop sales.' },
  pier: { cat: 'commerce', name: 'Lakeside Pier & Boats', w: 3, h: 2, cost: 320000, time: 1, workers: 6, income: 165000, happy: 10, nearWater: true, tier: 2,
    desc: 'Wooden lake jetty with moored boats, harbour shed & colourful shore parasols beside the water.' },
  kiln: { cat: 'commerce', name: 'Brick Kiln', w: 4, h: 3, cost: 180000, time: 1, workers: 20, tier: 1,
    desc: '8,000 bricks per dry-season month. Burns firewood.' },
  solargrid: { cat: 'commerce', name: 'Solar Mini-grid', w: 4, h: 3, cost: 4800000, time: 2, workers: 4, income: 90000, power: true, tier: 2,
    desc: 'Electrifies the mill and enables water kiosks.' },
  mobilemoney: { cat: 'commerce', name: 'Mobile Money Agent', w: 2, h: 2, cost: 300000, bricks: 1500, time: 1, workers: 2, income: 70000, tier: 3,
    desc: 'Airtel Money / TNM Mpamba booth.' },
  auction: { cat: 'commerce', name: 'Auction Warehouse', w: 6, h: 4, cost: 5200000, bricks: 25000, time: 3, workers: 30, income: 200000, tier: 3,
    desc: '+15% on tobacco and cotton.' },
  factory: { cat: 'commerce', name: 'Agro-Processing Factory', w: 6, h: 5, cost: 12000000, bricks: 40000, time: 4, workers: 80, income: 900000, tier: 3,
    desc: 'Turns soya, groundnuts and sunflower into goods.' },

  clinic: { cat: 'services', name: 'Health Clinic (Chipatala)', w: 4, h: 3, cost: 1900000, bricks: 6000, time: 2, workers: 8, upkeep: 60000, health: 1800, tier: 1,
    desc: 'Treats malaria and cares for mothers.' },
  school: { cat: 'services', name: 'Primary School', w: 5, h: 4, cost: 1500000, bricks: 6000, time: 2, workers: 12, upkeep: 50000, tier: 1,
    desc: 'A first school block.' },
  brickschool: { cat: 'services', name: 'Brick School Blocks', w: 5, h: 4, cost: 2800000, bricks: 16000, time: 3, workers: 20, upkeep: 70000, tier: 2,
    desc: 'Permanent classrooms.' },
  police: { cat: 'services', name: 'Police Post', w: 3, h: 3, cost: 900000, bricks: 5000, time: 1, workers: 4, upkeep: 35000, tier: 2,
    desc: 'Keeps stores and markets safe.' },
  hall: { cat: 'services', name: 'Community Hall', w: 4, h: 4, cost: 700000, bricks: 4000, time: 2, workers: 2, upkeep: 10000, tier: 1,
    desc: 'For VSLA meetings and drives.' },
  secondary: { cat: 'services', name: 'Secondary Boarding School', w: 7, h: 5, cost: 6500000, bricks: 30000, time: 4, workers: 35, upkeep: 160000, tier: 2,
    desc: 'Keeps teenagers learning close to home.' },
  hospital: { cat: 'services', name: 'District Hospital', w: 6, h: 5, cost: 14000000, bricks: 45000, time: 4, workers: 60, upkeep: 350000, health: 6000, tier: 3,
    desc: 'Full district health services.' },
  garden: { cat: 'services', name: 'Market Flowerbed', w: 2, h: 2, cost: 65000, time: 1, happy: 10, tier: 1,
    desc: 'Bright marigolds, stone edging and a timber bench. Boosts nearby home happiness.' },
  plaza: { cat: 'services', name: 'Baobab Shade Plaza', w: 3, h: 3, cost: 160000, time: 1, happy: 16, tier: 1,
    desc: 'A cool gathering ring beneath a giant baobab tree. Boosts nearby home happiness.' },
  pitch: { cat: 'services', name: 'Village Football Pitch', w: 5, h: 4, cost: 280000, time: 1, happy: 24, tier: 1,
    desc: 'A dirt pitch with wooden goalposts where the whole village cheers on weekends.' },
  arch: { cat: 'services', name: 'Village Welcome Arch', w: 2, h: 1, cost: 95000, time: 1, happy: 12, tier: 1,
    desc: 'Carved timber gate welcoming visitors along the path. Boosts nearby home happiness.' },
  baobabseat: { cat: 'services', name: 'Baobab Reading Bench', w: 2, h: 2, cost: 80000, time: 1, happy: 12, tier: 1,
    desc: 'A shaded stone-and-timber seat beneath a young baobab where elders tell stories.' },
  flowerwalk: { cat: 'services', name: 'Jacaranda Flower Walk', w: 2, h: 2, cost: 110000, time: 1, happy: 14, tier: 1,
    desc: 'Twin blossom beds flanking a pebble walkway and warm evening lanterns.' },
  gazebo: { cat: 'services', name: 'Chief’s Shade Gazebo', w: 2, h: 2, cost: 240000, time: 1, happy: 18, tier: 2,
    desc: 'Thatched octagonal pavilion with drums for shade, gatherings and peace.' },
  homestead: { cat: 'services', name: 'Chief’s Homestead', w: 3, h: 3, cost: 140000, time: 1, happy: 16, unique: true, tier: 1,
    desc: 'Your shaded courtyard for mango & pawpaw trees and friendly pets. Boosts village warmth and monthly food.' },
  monument: { cat: 'services', name: 'Boma Heritage Tower', w: 5, h: 5, cost: 24000000, bricks: 60000, time: 6,
    workers: 40, upkeep: 250000, unique: true, tier: 3,
    desc: 'A landmark tower for the whole district. Hold it standing for 12 months for a Heritage Victory; +20 happiness and +15% levy income.' },
};

export const TIERS = [
  { name: 'Subsistence Village (M’mudzi)', milestones: [
    { label: 'Construct an Afridev Borehole', need: 'borehole' },
    { label: 'Build a Health Clinic', need: 'clinic' },
    { label: 'Establish a Primary School', need: 'school' },
    { label: 'Reach 350 villagers', pop: 350 },
  ] },
  { name: 'Trading Centre (Malonda)', milestones: [
    { label: 'Upgrade Trading Post to Marketplace', need: 'market' },
    { label: 'Build Secondary School', need: 'secondary' },
    { label: 'Install a Solar Borehole', need: 'solarpump' },
    { label: 'Open a Police Post', need: 'police' },
    { label: 'Build Brick School Blocks', need: 'brickschool' },
    { label: 'Reach 1,700 residents', pop: 1700 },
  ] },
  { name: 'Rural Town / Boma (Tawuni)', milestones: [
    { label: 'Build a District Hospital', need: 'hospital' },
    { label: 'Pave the main road', flag: 'paved' },
    { label: 'Open the Agro-Processing Factory', need: 'factory' },
    { label: 'Reach 2,800 residents', pop: 2800 },
  ] },
];

export const PAVE_COST = 9000000;

// Service radius in map tiles; coverage falls off toward the edge.
export const COVERAGE = {
  well: 11, borehole: 14, solarpump: 18, kiosk: 24,
  latrine: 11,
  clinic: 16, hospital: 26,
  school: 17, brickschool: 20, secondary: 24,
  police: 16, hall: 14,
  stalls: 12, market: 20, pier: 12,
  garden: 9, plaza: 13, pitch: 18,
  arch: 10, baobabseat: 12, flowerwalk: 10, gazebo: 14, homestead: 14,
};

export const SERVICE_GROUPS = {
  water: ['well', 'borehole', 'solarpump', 'kiosk'],
  sanitation: ['latrine'],
  health: ['clinic', 'hospital'],
  education: ['school', 'brickschool', 'secondary'],
  security: ['police', 'hall'],
  commerce: ['stalls', 'market', 'golosale', 'chigayo'],
};

export const SURNAMES = ['Banda', 'Phiri', 'Mwale', 'Chirwa', 'Nyirenda', 'Kalua', 'Gondwe',
  'Tembo', 'Mvula', 'Kamanga', 'Zulu', 'Moyo', 'Chikwawa', 'Nkhoma', 'Soko', 'Mchengautu'];

export const ROAD_DEFS = {
  road: { name: 'Feeder Road', w: 1, h: 1, cost: 45000,
    desc: 'Dirt track linking farms and compounds to the main road. Improves farm-gate prices and travel.' },
  bridge: { name: 'Timber Bridge', w: 1, h: 1, cost: 350000,
    desc: 'Spans a river tile between two banks. Connects fields across the water.' },
};

// Materials chain: local poles/thatch -> kiln bricks -> workshop cement & iron sheets.
export const MATERIALS = {
  poles: { name: 'Poles & Thatch', icon: '🌾', desc: 'Cut from woodlots; used for huts, cribs, fields and schools.' },
  bricks: { name: 'Kiln Bricks', icon: '🧱', desc: 'Fired by a Brick Kiln from forest wood; used for masonry.' },
  cement: { name: 'Cement', icon: '🧱', desc: 'Made at a Cement Works from kiln bricks and cash; needed for clinics and secondary schools.' },
  iron: { name: 'Iron Sheets', icon: '🏭', desc: 'Rolled at a Workshop from cement and cash; used for factories, mills and the boma.' },
};

// Cost in production materials per building type (money is still paid as before).
export const MATERIAL_COST = {
  hut: { poles: 4 }, crib: { poles: 3 }, silo: { poles: 2 },
  field: { poles: 1 }, well: { poles: 3 }, borehole: { poles: 4 },
  solarpump: { poles: 4 }, latrine: { poles: 2 }, school: { poles: 5 },
  woodlot: { poles: 1 }, kraal: { poles: 5 }, brickhouse: { bricks: 120 },
  townblock: { bricks: 220 }, clinic: { bricks: 100, cement: 4 }, hospital: { bricks: 220, cement: 12 },
  brickschool: { bricks: 180 }, secondary: { bricks: 200, cement: 6 }, stalls: { poles: 4 },
  market: { bricks: 180, cement: 5 }, chigayo: { bricks: 100, iron: 5 }, kiln: { bricks: 60 },
  fishery: { poles: 4 }, pier: { poles: 6 }, factory: { bricks: 240, cement: 8, iron: 10 },
  ginnery: { bricks: 160, iron: 6 }, tobaccobarn: { bricks: 90, iron: 4 },
  depot: { bricks: 140, iron: 6 }, solargrid: { bricks: 56, iron: 8 },
  police: { bricks: 120, cement: 4 }, hall: { bricks: 180, iron: 6 },
  golosale: { bricks: 40 }, tailor: { bricks: 40 }, bikeshop: { bricks: 30 },
  mobilemoney: { bricks: 20 }, auction: { bricks: 250 }, kiosk: { bricks: 20, cement: 4 },
  cementworks: { bricks: 80 }, workshop: { bricks: 80, cement: 4 },
  homestead: { poles: 4 },
  monument: { bricks: 400, cement: 30, iron: 40 },
};

export const MATERIAL_BUILDINGS = {
  cementworks: { cat: 'commerce', name: 'Cement Works', w: 4, h: 3, cost: 2400000, time: 2,
    workers: 25, income: 120000, tier: 2, needs: { bricks: 400 },
    makes: { cement: 12 }, upkeep: 40000,
    desc: 'Fires kiln bricks into cement: +12 cement per month.' },
  workshop: { cat: 'commerce', name: 'Iron Sheet Workshop', w: 4, h: 3, cost: 4200000, time: 2,
    workers: 30, income: 180000, tier: 2, needs: { cement: 4 },
    makes: { iron: 8 }, upkeep: 60000,
    desc: 'Rolls iron roofing sheets: +8 sheets per month.' },
};

// Age-of-Empires-style research: prerequisites, research time and mutually exclusive branches.
export const TECH = {
  thatch_craft: { name: 'Improved Thatch', era: 1, cost: 120000, months: 2, branch: 'building',
    desc: '+20 housing in every traditional compound and 20% cheaper huts.' },
  brick_tech: { name: 'Kiln Brickmaking', era: 1, cost: 400000, months: 2, branch: 'building',
    needs: ['kiln'], desc: '+25% bricks from kilns and 15% fewer bricks needed for masonry.' },
  village_granary: { name: 'Raised Granary Craft', era: 1, cost: 180000, months: 1, needs: ['crib'],
    desc: 'Raised nkhokwe design cuts storage losses by 25%.' },
  oxen_tech: { name: 'Oxen Husbandry', era: 1, cost: 250000, months: 2, branch: 'tillage',
    needs: ['kraal'], desc: 'Mare, draft and ridging teams cut field labour by 10%.' },
  literacy: { name: 'Community Literacy', era: 2, cost: 600000, months: 2, needs: ['school'],
    desc: '+10% education and +5 happiness across the village.' },
  coop_tech: { name: 'Village Cooperative', era: 2, cost: 800000, months: 2, needs: ['hall'],
    desc: '+5% on all crop sales and 25% larger VSLA lending pool.' },
  solar_tech: { name: 'Solar Electrification', era: 2, cost: 1200000, months: 2, branch: 'energy',
    needs: ['solargrid'], desc: '+25% solar mini-grid income and 25% less mill diesel.' },
  diesel_tech: { name: 'Diesel Engine Tuning', era: 2, cost: 700000, months: 2, branch: 'energy',
    needs: ['chigayo'], desc: '+15% maize mill income and 40% less diesel burned.' },
  tractor_tech: { name: 'Tractor Mechanics', era: 2, cost: 900000, months: 2, branch: 'tillage',
    needs: ['depot'], desc: 'Small tractor yields a further +10% on every harvest.' },
  irrigation_tech: { name: 'Treadle Irrigation', era: 2, cost: 1400000, months: 3, needs: ['borehole'],
    desc: 'Irrigation costs 25% less and dimba harvests yield +15%.' },
  sanitation_tech: { name: 'Clean Water & Latrines', era: 2, cost: 850000, months: 2, branch: 'health',
    needs: ['latrine'], desc: '+30% sanitation capacity from VIP latrines.' },
  health_tech: { name: 'Community Health Workers', era: 2, cost: 1100000, months: 2, branch: 'health',
    needs: ['clinic'], desc: '+25% care capacity from clinics and hospitals.' },
  processing_tech: { name: 'Agro-Processing Skills', era: 3, cost: 2500000, months: 3, needs: ['market'],
    desc: '+25% factory income and +5% on tobacco and cotton.' },
  civic_tech: { name: 'District Civic Pride', era: 3, cost: 3000000, months: 3, needs: ['secondary'],
    desc: '+8 happiness and +15% market levy income.' },
};

export const TECH_BRANCHES = { building: 'Building', tillage: 'Tillage', energy: 'Power',
  health: 'Health' };

// Functional occupations: households take roles at completed workplaces and provide
// a village-wide bonus scaled by how many people actually do that job.
export const SPECIALTIES = {
  Teacher: { needs: ['school', 'brickschool', 'secondary'], desc: '+education from resident teachers' },
  Nurse: { needs: ['clinic', 'hospital'], desc: '+care capacity from resident nurses' },
  Trader: { needs: ['stalls', 'market', 'golosale'], desc: '+sale prices from local traders' },
  Miller: { needs: ['chigayo'], desc: '+mill income from skilled millers' },
  Fisher: { needs: ['fishery'], desc: '+chambo catch from fishers' },
  Herder: { needs: ['kraal'], desc: '+herd carrying capacity from herders' },
  'Police officer': { needs: ['police'], desc: '+security from resident officers' },
  Artisan: { needs: ['kiln', 'cementworks', 'workshop'], desc: '+construction gang speed' },
  'Factory worker': { needs: ['factory'], desc: '+factory output' },
};

// The Great Boma Campaign: a guided three-act quest with grants at each stage.
export const CAMPAIGN_STAGES = [
  { title: 'Act I — Roots of the Village',
    desc: 'Sink a clean borehole, open a clinic and a primary school, and welcome 350 residents.',
    check: (s) => ['borehole', 'clinic', 'school'].every((t) => s.buildings.some((b) => b.type === t && b.progress >= 1)) && s.pop >= 350,
    reward: 2500000 },
  { title: 'Act II — Trade & Craft',
    desc: 'Build a Covered Marketplace, a Cement Works and an Iron Sheet Workshop to reach tier 3.',
    check: (s) => ['market', 'cementworks', 'workshop'].every((t) => s.buildings.some((b) => b.type === t && b.progress >= 1)) && s.tier >= 3,
    reward: 6000000 },
  { title: 'Act III — The Heritage Boma',
    desc: 'Raise the Boma Heritage Tower and keep it standing for 12 months.',
    check: (s) => s.wonderVictory === true,
    reward: 0 },
];

// Civic campaigns: deliberate, time-limited counterplay against hazards and slumps.
export const CIVIC = {
  cleanup: { name: 'Sanitation Cleanup Drive', cost: 220000, months: 3, cooldown: 9,
    desc: '+12 sanitation coverage and lower cholera risk for 3 months.' },
  literacyDrive: { name: 'Adult Literacy Classes', cost: 300000, months: 3, cooldown: 9,
    desc: '+10 education and +4 happiness while classes run.' },
  marketInspect: { name: 'Market Inspection & Weights', cost: 180000, months: 2, cooldown: 6,
    desc: '+4% on all crop sales and softer price shocks for 2 months.' },
  grainRelease: { name: 'Community Grain Relief', cost: 350000, months: 0, cooldown: 6,
    desc: 'Immediately halve current hunger and lift food happiness.' },
};

export const LEVIES = [
  { name: 'None (0%)', income: 1, happiness: 0 },
  { name: 'Modest (4%)', income: 1.18, happiness: -4 },
  { name: 'High (8%)', income: 1.36, happiness: -8 },
];

export const POLICY_OFFERS = {
  extension: { name: 'Extension Officers', cost: 450000, upkeep: 45000, tier: 1,
    desc: 'Agricultural officers visit fields: +8% yields and better fertiliser use.' },
  grainBank: { name: 'Community Granary', cost: 900000, upkeep: 30000, tier: 1,
    desc: 'Shared storage management halves spoilage and cuts ADMARC maize prices by 10%.' },
  insurance: { name: 'Crop Insurance Scheme', cost: 300000, upkeep: 60000, tier: 1,
    desc: 'Payouts when drought or fall armyworm strikes, to keep families fed.' },
};

// In-place building upgrades; 35% of the old structure's value is salvaged.
export const UPGRADES = {
  hut: 'brickhouse',
  brickhouse: 'townblock',
  well: 'borehole',
  borehole: 'solarpump',
  crib: 'silo',
  stalls: 'market',
  school: 'brickschool',
  clinic: 'hospital',
};

// Across-the-river & regional highway trade routes linking your boma to neighbouring districts.
export const TRADE_ROUTES = {
  lilongwe: {
    name: 'Lilongwe Grain Corridor',
    cost: 400000,
    income: 110000,
    good: 'maize',
    bonus: 0.12,
    tier: 1,
    desc: 'Regional highway grain trucks pay +12% on maize sales and MK 110k/mo contract fees.',
  },
  salima: {
    name: 'Salima Lakeshore Run',
    cost: 320000,
    income: 85000,
    good: 'chambo',
    bonus: 0.15,
    needs: 'fishery',
    tier: 1,
    desc: 'Chilled matolas connect your river landing to lake markets (+15% chambo & MK 85k/mo).',
  },
  kasungu: {
    name: 'Kasungu Estate Exchange',
    cost: 750000,
    income: 165000,
    good: 'tobacco',
    bonus: 0.15,
    tier: 2,
    desc: 'Express highway convoy adds +15% on cash crops and MK 165k/mo contract fees.',
  },
};

export const DAILY_TASKS = [
  {
    id: 'water_bucket',
    title: 'Chief’s Morning Well Inspection',
    desc: 'Organise families to sweep the borehole apron and clear rainwater channels.',
    cta: 'Inspected & swept',
    rewardDesc: '+MK 65,000, +400 kg maize, +3% health',
  },
  {
    id: 'granary_sweep',
    title: 'Sun-Dry the Maize Sacks',
    desc: 'Air out the nkhokwe granaries and gather fresh thatch poles with the youth.',
    cta: 'Dry & restack grain',
    rewardDesc: '+600 kg maize, +5 poles',
  },
  {
    id: 'field_weeding',
    title: 'Community Ridging Morning',
    desc: 'Neighbouring compounds team up to weed ridges and spread compost.',
    cta: 'Join field morning',
    rewardDesc: '+4% soil fertility, +6 bags fertiliser',
  },
  {
    id: 'school_reading',
    title: 'Story Hour Under the Baobab',
    desc: 'Elders read Chichewa fables to pupils while parents bring honey-cakes.',
    cta: 'Host story hour',
    rewardDesc: '+4% education, +MK 55,000 gift',
  },
  {
    id: 'market_sweeping',
    title: 'Market Dawn Market-Fee Round',
    desc: 'Open the stalls early with spotless tables for travelling bicycle traders.',
    cta: 'Open dawn stalls',
    rewardDesc: '+MK 110,000 levy, +300 kg groundnuts',
  },
  {
    id: 'pond_trees',
    title: 'Acacia Sapling Walk',
    desc: 'Plant young indigenous saplings along the riverbank footpaths.',
    cta: 'Plant saplings',
    rewardDesc: '+5% forest cover, +8 poles',
  },
];

export const CARAVAN_DEALS = [
  {
    id: 'salt_spice',
    title: 'Blantyre Solar & Fuel Cart',
    desc: 'A travelling truck offers lamp diesel and sweet dried maize bags at a steep discount.',
    cost: 85000,
    rewardDesc: '+45 L fuel, +1,400 kg maize',
  },
  {
    id: 'fertiliser_wagon',
    title: 'Urea & Hybrid Seed Wagon',
    desc: 'Surplus bags from a cooperative convoy heading north.',
    cost: 110000,
    rewardDesc: '+14 bags fertiliser, +500 kg maize',
  },
  {
    id: 'brick_masons',
    title: 'Mobile Kiln & Pole Delivery',
    desc: 'Artisans haul cured kiln bricks and seasoned bluegum poles right to your yard.',
    cost: 135000,
    rewardDesc: '+4,500 bricks, +18 poles',
  },
  {
    id: 'cement_convoy',
    title: 'Hardware Trader’s Convoy',
    desc: 'Bargain bags of Portland cement and bright malata roofing sheets.',
    cost: 185000,
    rewardDesc: '+9 cement, +5 iron sheets',
  },
  {
    id: 'dairy_goats',
    title: 'Lilongwe Livestock Drovers',
    desc: 'Hardy breeding goats, laying hens and two heifers looking for pasture.',
    cost: 130000,
    rewardDesc: '+6 goats, +12 chickens, +2 cattle',
  },
  {
    id: 'chambo_icebox',
    title: 'Salima Lakeshore Ice-Box',
    desc: 'Fresh Lake Malawi chambo and maize flour bundles straight off the highway.',
    cost: 95000,
    rewardDesc: '+450 kg chambo, +900 kg maize',
  },
];

export const SEASON_FESTIVALS = {
  3: {
    name: 'Kukolola Harvest Thanksgiving',
    cost: 120000,
    desc: 'First-fruits drums, roasted green maize and village dances to thank the land.',
    rewardDesc: '+6 happiness, +500 kg feast maize, bonfire celebration',
  },
  6: {
    name: 'Mwambo Independence & Bonfire Night',
    cost: 150000,
    desc: 'Choir harmonies, village flags, chambo feast and warm fires under the July stars.',
    rewardDesc: '+6 happiness, +300 kg chambo, +2% education',
  },
  10: {
    name: 'Chikondwelero Rain-Calling Gathering',
    cost: 100000,
    desc: 'Elders bless seed baskets with traditional drums as November thunderclouds gather.',
    rewardDesc: '+6 happiness, +4% soil fertility, +600 kg maize',
  },
};

export const FOOTBALL_RIVALS = [
  'Dedza Stars',
  'Salima Eagles',
  'Nsanje Rovers',
  'Zomba Highlanders',
  'Nkhotakota United',
  'Kasungu Flames',
];

export const ORCHARD_TREES = {
  mango: {
    name: 'Mango Tree',
    cost: 45000,
    happy: 2,
    foodKg: 120,
    desc: 'Wide green canopy dropping sweet ripe mangoes (+120 kg maize-equiv/mo, +2 happiness).',
  },
  pawpaw: {
    name: 'Pawpaw Grove',
    cost: 35000,
    happy: 2,
    health: 2,
    desc: 'Vitamin-rich papayas beside the compound (+2% health, +2 happiness).',
  },
  banana: {
    name: 'Banana Clump',
    cost: 40000,
    happy: 2,
    income: 18000,
    desc: 'Plump golden hands sold at morning stalls (+MK 18,000/mo, +2 happiness).',
  },
  avocado: {
    name: 'Avocado Tree',
    cost: 65000,
    happy: 3,
    income: 26000,
    foodKg: 80,
    desc: 'Rich highland pears prized along the boma road (+MK 26,000/mo, +80 kg food, +3 happiness).',
  },
};

export const HOMESTEAD_PETS = {
  dog: {
    name: 'Village Guard Dog',
    cost: 30000,
    happy: 3,
    security: 4,
    desc: 'Friendly ridgeback pup who trots around the gate (+4% security, +3 happiness).',
  },
  pigeons: {
    name: 'White Pigeon Loft',
    cost: 45000,
    happy: 4,
    desc: 'Tame doves circling the rafters bring serenity (+4 happiness).',
  },
  guineafowl: {
    name: 'Spotted Guinea Fowl',
    cost: 35000,
    happy: 3,
    soil: 2,
    desc: 'Speckled flock pecking insects out of your courtyard (+3 happiness, +2% soil care).',
  },
};

export const VILLAGER_FAVORS = [
  {
    id: 'flour_parcel',
    jobs: ['Farmer', 'Ganyu worker', 'Miller'],
    title: 'Share Fresh Maize Flour',
    prompt: 'Could we carry a warm basket of fresh ufa flour to elders by the well?',
    cta: 'Deliver flour basket',
    rewardDesc: '+MK 28,000 gift & +2% warmth',
    money: 28000,
    maize: 150,
  },
  {
    id: 'seedling_water',
    jobs: ['Farmer', 'Fisher', 'Herder'],
    title: 'Water Path Saplings',
    prompt: 'Our young acacia saplings look thirsty in the afternoon sun.',
    cta: 'Water saplings',
    rewardDesc: '+2% forest cover & +MK 22,000 tip',
    money: 22000,
    forest: 2,
  },
  {
    id: 'clinic_errand',
    jobs: ['Nurse', 'Teacher', 'Pupil'],
    title: 'Carry Herbs to Clinic',
    prompt: 'Will you help carry bundled lemongrass and clean cloths to Chipatala?',
    cta: 'Carry bundle',
    rewardDesc: '+2% health & +MK 25,000 thanks',
    money: 25000,
    health: 2,
  },
  {
    id: 'market_tally',
    jobs: ['Trader', 'Artisan', 'Police officer', 'Factory worker'],
    title: 'Help Tidy Morning Stalls',
    prompt: 'A quick sweep before the bicycle traders roll in brings brisk business!',
    cta: 'Tidy & greet traders',
    rewardDesc: '+MK 42,000 market tip & +2% warmth',
    money: 42000,
  },
];

export const SHOW_CATEGORIES = {
  maize: {
    id: 'maize',
    name: 'Giant Golden Maize Cob',
    cost: 40000,
    desc: 'Show off plump sun-dried nkhokwe cobs before the district judges.',
  },
  livestock: {
    id: 'livestock',
    name: 'Prize Ng’ombe & Goats',
    cost: 50000,
    desc: 'Parade healthy cattle and glossy goats along the village green.',
  },
  choir: {
    id: 'choir',
    name: 'Village Choir & Chitenje',
    cost: 35000,
    desc: 'Bright woven banners, mbira harmonies and joyful community dance.',
  },
};

export const GIFT_BASKETS = {
  applause: { kind: 'applause', name: 'Send Applause ❤️', desc: 'Leave friendly applause (+MK 25k welcome cheer).' },
  maize: { kind: 'maize', name: 'Maize Gift Sack', desc: 'Send +600 kg fresh maize to their granary.' },
  seeds: { kind: 'seeds', name: 'Seed & Fertiliser', desc: 'Send +6 bags fertiliser & +3% soil blessing.' },
  chambo: { kind: 'chambo', name: 'Chambo Fish Hamper', desc: 'Send +250 kg smoked Lake Malawi chambo.' },
  kwacha: { kind: 'kwacha', name: 'Friendship Grant', desc: 'Send +MK 75,000 civic goodwill gift.' },
};

export const GREETING_PRESETS = [
  'Beautiful compounds and shady trees!',
  'Zikomo! Warm greetings from our village!',
  'Your marketplace looks lively and welcoming!',
  'May your harvests stay plentiful!',
];



