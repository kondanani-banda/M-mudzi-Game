// Villagers with daily routines, livestock and road traffic.
//
// Villagers and animals are drawn as instanced meshes: one draw call (and one
// shadow cast) per appearance variant instead of one per person, so a busy
// village stays cheap to render. Their transforms are written into the instance
// matrices each frame.
import * as THREE from 'three';
import { BUILDINGS, MATERIAL_BUILDINGS, SURNAMES } from '../sim/data.js';
import { MAP_H, MAP_W, ROADS, T, getMapLayout, terrainAtMap } from '../sim/map.js';
import { Kit, MATERIAL, SOLID, reseed, rnd } from './kit.js';

const FIRST = ['Chikondi', 'Thokozani', 'Mphatso', 'Tadala', 'Kondwani', 'Yamikani', 'Chimwemwe', 'Takondwa', 'Limbani', 'Alinafe', 'Dalitso', 'Temwa', 'Pemphero', 'Zikomo', 'Mayamiko', 'Lusayo'];
const LAST = ['Banda', 'Phiri', 'Mwale', 'Chirwa', 'Nyirenda', 'Kalua', 'Gondwe', 'Tembo', 'Mvula', 'Kamanga', 'Zulu', 'Moyo'];
const CLOTH = ['#c0392b', '#2e6fb5', '#e3a21f', '#2f8a4c', '#8e3f8a', '#d96a2b', '#1f8a8a', '#e8dfc8', '#31456e'];

const fpOf = (b) => {
  const d = BUILDINGS[b.type] || MATERIAL_BUILDINGS[b.type];
  if (!d) return { w: 2, h: 2, name: b.type };
  const swap = (b.rot || 0) & 1;
  return { w: swap ? d.h : d.w, h: swap ? d.w : d.h, name: d.name };
};

// Every workplace in the village maps to concrete jobs, tasks, and delivery errands.
const WORK_ROLES = {
  field: { job: 'Farmer', tasks: ['Planting & weeding rows', 'Tending crops', 'Bagging harvest produce'], errand: 'storage' },
  woodlot: { job: 'Forester', tasks: ['Cutting building poles', 'Planting tree seedlings', 'Stacking firewood'], errand: 'build' },
  crib: { job: 'Grain keeper', tasks: ['Drying maize cobs', 'Checking grain stock', 'Sealing storage crib'], errand: 'market' },
  silo: { job: 'Silo operator', tasks: ['Weighing grain bags', 'Checking silo hatches', 'Sorting maize lots'], errand: 'market' },
  kraal: { job: 'Herder', tasks: ['Tending cattle & goats', 'Feeding livestock', 'Checking kraal fence'], errand: 'market' },
  fishery: { job: 'Fisher', tasks: ['Mending fishing nets', 'Smoking chambo catch', 'Packing fish baskets'], errand: 'market' },
  pier: { job: 'Fisher', tasks: ['Mooring lake boats', 'Unloading chambo crates', 'Welcoming waterside visitors'], errand: 'market' },
  chigayo: { job: 'Miller', tasks: ['Milling maize flour', 'Weighing flour sacks', 'Tending the mill engine'], errand: 'market' },
  stalls: { job: 'Market vendor', tasks: ['Selling fresh produce', 'Arranging stall baskets', 'Trading grain & fish'], errand: 'storage' },
  market: { job: 'Market trader', tasks: ['Trading produce', 'Negotiating bulk sales', 'Restocking market table'], errand: 'storage' },
  golosale: { job: 'Shopkeeper', tasks: ['Stocking grocery shelves', 'Serving customers', 'Counting daily sales'], errand: 'market' },
  tailor: { job: 'Tailor', tasks: ['Sewing chitenje clothes', 'Mending garments', 'Measuring cloth orders'], errand: 'market' },
  bikeshop: { job: 'Bike mechanic', tasks: ['Patching bicycle tyres', 'Oiling kabaza chains', 'Tightening spokes'], errand: 'market' },
  depot: { job: 'Depot clerk', tasks: ['Issuing fertiliser bags', 'Checking farm supplies', 'Logging input orders'], errand: 'field' },
  mobilemoney: { job: 'Mobile money agent', tasks: ['Processing transfers', 'Counting cash float', 'Serving account holders'], errand: 'market' },
  auction: { job: 'Auction clerk', tasks: ['Grading export bales', 'Weighing tobacco lots', 'Preparing dispatch notes'], errand: 'storage' },
  kiln: { job: 'Brick maker', tasks: ['Moulding clay bricks', 'Stacking the brick kiln', 'Loading fired bricks'], errand: 'build' },
  cementworks: { job: 'Cement worker', tasks: ['Mixing lime & clinker', 'Bagging cement', 'Checking kiln heat'], errand: 'build' },
  workshop: { job: 'Metalworker', tasks: ['Cutting iron sheets', 'Fitting roof trusses', 'Sharpening tools'], errand: 'build' },
  solargrid: { job: 'Solar technician', tasks: ['Cleaning solar panels', 'Checking inverter lines', 'Testing power feeders'], errand: 'water' },
  factory: { job: 'Factory worker', tasks: ['Running processing line', 'Packing export crates', 'Checking machinery'], errand: 'storage' },
  clinic: { job: 'Nurse', tasks: ['Treating patients', 'Sorting clinic medicines', 'Running health checks'], errand: 'water' },
  hospital: { job: 'Health worker', tasks: ['Caring for patients', 'Checking ward supplies', 'Supporting clinic care'], errand: 'water' },
  school: { job: 'Teacher', tasks: ['Teaching morning lessons', 'Marking exercise books', 'Guiding school pupils'], errand: 'market' },
  brickschool: { job: 'Teacher', tasks: ['Teaching class', 'Preparing lesson notes', 'Helping pupils read'], errand: 'market' },
  secondary: { job: 'Teacher', tasks: ['Teaching science & maths', 'Supervising study hall', 'Grading exams'], errand: 'market' },
  police: { job: 'Police officer', tasks: ['On village patrol', 'Keeping order at market', 'Logging safety reports'], errand: 'market' },
  hall: { job: 'Community clerk', tasks: ['Organising village meeting', 'Updating noticeboard', 'Filing local records'], errand: 'market' },
  garden: { job: 'Groundskeeper', tasks: ['Watering flowerbeds', 'Trimming garden hedges', 'Sweeping pathways'], errand: 'water' },
  plaza: { job: 'Caretaker', tasks: ['Sweeping the shade plaza', 'Tending benches & trees', 'Tidying gathering space'], errand: 'water' },
  pitch: { job: 'Groundskeeper', tasks: ['Marking pitch lines', 'Clearing field grass', 'Mending goal nets'], errand: 'water' },
  arch: { job: 'Groundskeeper', tasks: ['Greeting village visitors', 'Tidying the welcome gate', 'Polishing carved arch beams'], errand: 'market' },
  baobabseat: { job: 'Caretaker', tasks: ['Sweeping fallen blossoms', 'Wiping timber benches', 'Arranging storybooks'], errand: 'water' },
  flowerwalk: { job: 'Groundskeeper', tasks: ['Watering jacaranda beds', 'Sweeping gravel path', 'Lighting walkway lanterns'], errand: 'water' },
  gazebo: { job: 'Community clerk', tasks: ['Setting out meeting stools', 'Checking gazebo thatch', 'Welcoming council guests'], errand: 'market' },
  homestead: { job: 'Caretaker', tasks: ['Sweeping the chief’s courtyard', 'Watering mango & pawpaw trees', 'Tending homestead animals'], errand: 'water' },
  monument: { job: 'Heritage keeper', tasks: ['Maintaining the tower', 'Greeting town visitors', 'Keeping grounds tidy'], errand: 'market' },
  townblock: { job: 'Shopkeeper', tasks: ['Running shopfront', 'Serving town shoppers', 'Balancing daily ledger'], errand: 'market' },
};

// A full day lasts this many seconds at normal speed.
export const DAY_SECONDS = 48;

// Role appearance archetypes (0..11) and job characteristics keyed by job title.
const ARCHETYPE = {
  FARMER: 0,
  PUPIL: 1,
  BUILDER: 2,
  NURSE: 3,
  POLICE: 4,
  CLERK: 5,
  ARTISAN: 6,
  MASON: 7,
  TRADER: 8,
  HERDER: 9,
  GROUNDS: 10,
  CARRIER: 11,
};

export const JOB_PROFILES = {
  Farmer: {
    archetype: ARCHETYPE.FARMER,
    traits: ['Early riser', 'Soil-wise', 'Patient', 'Weather-wise'],
    gear: 'Wide sun hat & iron hoe',
    habits: ['Checks soil moisture before sunrise', 'Inspects leaf health along each ridge', 'Shares seed timing tips with neighbours'],
    levels: ['Apprentice grower', 'Seasoned smallholder', 'Master cultivator'],
    speedMult: 0.98, bobScale: 1.0, shift: 'dawn',
  },
  'Smallholder farmer': {
    archetype: ARCHETYPE.FARMER,
    traits: ['Self-reliant', 'Resourceful', 'Steady', 'Hardworking'],
    gear: 'Wide sun hat & iron hoe',
    habits: ['Works family ridges before midday heat', 'Trades spare crops at the stalls', 'Tends compost heaps behind the hut'],
    levels: ['Young cultivator', 'Family farmer', 'Veteran grower'],
    speedMult: 0.97, bobScale: 1.0, shift: 'dawn',
  },
  Forester: {
    archetype: ARCHETYPE.MASON,
    traits: ['Outdoorsy', 'Conservation-minded', 'Strong-backed', 'Patient'],
    gear: 'Work apron & stacked timber poles',
    habits: ['Marks young saplings for protection', 'Splits seasoned firewood cleanly', 'Checks woodland edges at dawn'],
    levels: ['Nursery hand', 'Woodlot ranger', 'Master forester'],
    speedMult: 0.91, bobScale: 0.85, shift: 'dawn',
  },
  'Grain keeper': {
    archetype: ARCHETYPE.TRADER,
    traits: ['Meticulous', 'Protective', 'Organised', 'Frugal'],
    gear: 'Woven headwrap & grain basket',
    habits: ['Checks crib thatch for rain leaks', 'Airs maize cobs on dry mornings', 'Tallies daily household grain rations'],
    levels: ['Store helper', 'Granary keeper', 'Senior storekeeper'],
    speedMult: 0.96, bobScale: 0.95, shift: 'standard',
  },
  'Silo operator': {
    archetype: ARCHETYPE.TRADER,
    traits: ['Analytical', 'Punctual', 'Methodical', 'Reliable'],
    gear: 'Headwrap & weighed sample sack',
    habits: ['Tests moisture before sealing hatches', 'Keeps clean tally sheets by weight', 'Inspects aeration vents every noon'],
    levels: ['Scale clerk', 'Silo operator', 'Chief grain officer'],
    speedMult: 1.0, bobScale: 0.92, shift: 'standard',
  },
  Herder: {
    archetype: ARCHETYPE.HERDER,
    traits: ['Observant', 'Long-striding', 'Calm', 'Nature-smart'],
    gear: 'Herder tunic & long cattle staff',
    habits: ['Leads herds to fresh pasture early', 'Checks hooves and water troughs', 'Knows every animal by its markings'],
    levels: ['Herd boy', 'Kraal herder', 'Head drover'],
    speedMult: 1.06, bobScale: 1.0, shift: 'dawn',
  },
  Fisher: {
    archetype: ARCHETYPE.HERDER,
    traits: ['River-wise', 'Dawn-active', 'Nimble-handed', 'Patient'],
    gear: 'River tunic & woven chambo net',
    habits: ['Launches before mist lifts off the river', 'Mends torn net twine every afternoon', 'Reads current ripples at a glance'],
    levels: ['Line hand', 'Boat fisher', 'Master net-caster'],
    speedMult: 1.02, bobScale: 1.0, shift: 'dawn',
  },
  Miller: {
    archetype: ARCHETYPE.ARTISAN,
    traits: ['Mechanically minded', 'Punctual', 'Dust-coated', 'Steady'],
    gear: 'Work coveralls & mill spanner',
    habits: ['Listens to engine rhythm while milling', 'Checks diesel & sieve plates hourly', 'Measures flour fineness by touch'],
    levels: ['Mill apprentice', 'Chigayo operator', 'Master miller'],
    speedMult: 1.0, bobScale: 0.9, shift: 'dawn',
  },
  'Market vendor': {
    archetype: ARCHETYPE.TRADER,
    traits: ['Sociable', 'Persuasive', 'Quick with change', 'Energetic'],
    gear: 'Patterned chitenje & produce basket',
    habits: ['Sets out fresh baskets before 06:00', 'Greets regular buyers by family name', 'Keeps clean change ready in a cloth pouch'],
    levels: ['Stall helper', 'Regular vendor', 'Market chair'],
    speedMult: 1.08, bobScale: 1.15, shift: 'standard',
  },
  'Market trader': {
    archetype: ARCHETYPE.TRADER,
    traits: ['Shrewd', 'Outgoing', 'Persuasive', 'Well-connected'],
    gear: 'Bright chitenje & woven trade basket',
    habits: ['Compares crop prices across stalls', 'Negotiates bulk sacks smoothly', 'Tracks auction dates closely'],
    levels: ['Junior trader', 'Bulk merchant', 'Lead trader'],
    speedMult: 1.08, bobScale: 1.12, shift: 'standard',
  },
  Shopkeeper: {
    archetype: ARCHETYPE.TRADER,
    traits: ['Welcoming', 'Trustworthy', 'Thrifty', 'Organised'],
    gear: 'Shop apron & stocked goods basket',
    habits: ['Sweeps the front veranda each morning', 'Logs credit books carefully', 'Reorders soap and salt before running out'],
    levels: ['Counter clerk', 'Golosale keeper', 'Merchant owner'],
    speedMult: 1.02, bobScale: 0.95, shift: 'evening',
  },
  Tailor: {
    archetype: ARCHETYPE.TRADER,
    traits: ['Creative', 'Detail-focused', 'Artistic', 'Patient'],
    gear: 'Draped chitenje & cloth bundle',
    habits: ['Matches bright chitenje patterns', 'Measures hems to the millimetre', 'Repairs school uniforms quickly'],
    levels: ['Stitcher', 'Village tailor', 'Master dressmaker'],
    speedMult: 0.97, bobScale: 0.9, shift: 'standard',
  },
  'Bike mechanic': {
    archetype: ARCHETYPE.ARTISAN,
    traits: ['Hands-on', 'Resourceful', 'Grease-stained', 'Brisk'],
    gear: 'Mechanic coveralls & steel spanner',
    habits: ['Tests kabaza brakes by ear and spin', 'Keeps spare spokes and patches handy', 'Helps riders back on the road fast'],
    levels: ['Tyre fixer', 'Kabaza mechanic', 'Master cycle smith'],
    speedMult: 1.09, bobScale: 1.05, shift: 'standard',
  },
  'Depot clerk': {
    archetype: ARCHETYPE.CLERK,
    traits: ['Orderly', 'Fair-minded', 'Accountable', 'Helpful'],
    gear: 'Collared shirt & inventory ledger',
    habits: ['Verifies FISP voucher counts cleanly', 'Stacks fertiliser bags off damp floors', 'Advises farmers on bag rates'],
    levels: ['Store clerk', 'Depot officer', 'Senior coordinator'],
    speedMult: 1.03, bobScale: 0.9, shift: 'standard',
  },
  'Mobile money agent': {
    archetype: ARCHETYPE.CLERK,
    traits: ['Sharp with numbers', 'Discreet', 'Brisk', 'Tech-literate'],
    gear: 'Smart collared shirt & transaction log',
    habits: ['Balances cash float every two hours', 'Double-checks transfer codes patiently', 'Keeps the booth busy till dusk'],
    levels: ['Kiosk teller', 'Certified agent', 'Lead cash-point agent'],
    speedMult: 1.12, bobScale: 0.95, shift: 'evening',
  },
  'Auction clerk': {
    archetype: ARCHETYPE.CLERK,
    traits: ['Precise', 'Observant', 'Formal', 'Fair'],
    gear: 'Smart jacket & grading clipboard',
    habits: ['Inspects bale leaf quality carefully', 'Calls lot weights loud and clear', 'Keeps dispatch manifests spotless'],
    levels: ['Bale marker', 'Floor grader', 'Chief auction clerk'],
    speedMult: 1.04, bobScale: 0.9, shift: 'standard',
  },
  'Brick maker': {
    archetype: ARCHETYPE.MASON,
    traits: ['Strong-backed', 'Heat-hardened', 'Steady-paced', 'Determined'],
    gear: 'Dusty apron & stacked clay bricks',
    habits: ['Moulds clay before the afternoon sun', 'Watches kiln smoke colour closely', 'Stacks fired bricks neatly by grade'],
    levels: ['Clay mixer', 'Kiln brick maker', 'Master kiln burner'],
    speedMult: 0.88, bobScale: 0.78, shift: 'standard',
  },
  'Cement worker': {
    archetype: ARCHETYPE.MASON,
    traits: ['Enduring', 'Careful', 'Strong', 'Team-minded'],
    gear: 'Work apron & heavy lime sack',
    habits: ['Mixes lime ratios consistently', 'Keeps dust goggles within reach', 'Loads bags cleanly onto carts'],
    levels: ['Bagging hand', 'Kiln operator', 'Senior plant foreman'],
    speedMult: 0.89, bobScale: 0.8, shift: 'standard',
  },
  Metalworker: {
    archetype: ARCHETYPE.ARTISAN,
    traits: ['Skilled', 'Steady-handed', 'Inventive', 'Tough'],
    gear: 'Workshop coveralls & heavy hammer',
    habits: ['Measures roof sheets twice before cutting', 'Sharpens village hoes before rains', 'Checks truss welds carefully'],
    levels: ['Forge apprentice', 'Tinsmith & welder', 'Master metalworker'],
    speedMult: 1.04, bobScale: 0.95, shift: 'standard',
  },
  'Solar technician': {
    archetype: ARCHETYPE.ARTISAN,
    traits: ['Tech-savvy', 'Safety-conscious', 'Methodical', 'Calm'],
    gear: 'High-vis coveralls & voltage tool',
    habits: ['Wipes solar panels clear of dust', 'Monitors battery charge at dusk', 'Checks feeder lines after storms'],
    levels: ['Wireman trainee', 'Solar technician', 'Lead grid engineer'],
    speedMult: 1.09, bobScale: 0.95, shift: 'standard',
  },
  'Factory worker': {
    archetype: ARCHETYPE.ARTISAN,
    traits: ['Disciplined', 'Rhythmic', 'Team-oriented', 'Focused'],
    gear: 'Factory coveralls & utility wrench',
    habits: ['Starts the line cleanly on shift', 'Keeps export crates tightly packed', 'Maintains tidy workbenches'],
    levels: ['Line operator', 'Shift technician', 'Floor supervisor'],
    speedMult: 1.02, bobScale: 0.92, shift: 'standard',
  },
  Nurse: {
    archetype: ARCHETYPE.NURSE,
    traits: ['Compassionate', 'Calm under pressure', 'Attentive', 'Reassuring'],
    gear: 'White clinic tunic & medical satchel',
    habits: ['Arrives early to prepare medicines', 'Visits new mothers & elders first', 'Works steady late clinic rounds'],
    levels: ['Clinic nurse', 'Ward nurse', 'Senior matron'],
    speedMult: 1.06, bobScale: 0.86, shift: 'evening',
  },
  'Health worker': {
    archetype: ARCHETYPE.NURSE,
    traits: ['Empathetic', 'Vigilant', 'Tidy', 'Dependable'],
    gear: 'White medical tunic & red-cross bag',
    habits: ['Checks cold-chain vaccine boxes', 'Teaches clean-water hygiene to homes', 'Covers evening triage shifts'],
    levels: ['Health aide', 'Community health worker', 'Senior clinical officer'],
    speedMult: 1.05, bobScale: 0.88, shift: 'evening',
  },
  Teacher: {
    archetype: ARCHETYPE.CLERK,
    traits: ['Articulate', 'Encouraging', 'Patient', 'Studious'],
    gear: 'Smart shirt & chalk/lesson ledger',
    habits: ['Writes morning sums before pupils arrive', 'Reads aloud clearly to the class', 'Marks exercise books under the shade tree'],
    levels: ['Student teacher', 'Classroom teacher', 'Headteacher'],
    speedMult: 1.01, bobScale: 0.9, shift: 'school',
  },
  'Police officer': {
    archetype: ARCHETYPE.POLICE,
    traits: ['Vigilant', 'Brisk walker', 'Even-tempered', 'Protective'],
    gear: 'Navy-khaki uniform, cap & baton',
    habits: ['Walks a brisk beat around market lanes', 'Patrols housing compounds after dusk', 'Helps settle market disputes fairly'],
    levels: ['Patrol constable', 'Beat officer', 'Station commander'],
    speedMult: 1.18, bobScale: 0.85, shift: 'evening',
  },
  'Community clerk': {
    archetype: ARCHETYPE.CLERK,
    traits: ['Diplomatic', 'Record-keeper', 'Approachable', 'Organised'],
    gear: 'Smart shirt & council minute book',
    habits: ['Posts tax & harvest notices cleanly', 'Takes neat notes at council meetings', 'Knows every household head by name'],
    levels: ['Records assistant', 'Community clerk', 'Council secretary'],
    speedMult: 1.02, bobScale: 0.9, shift: 'standard',
  },
  Groundskeeper: {
    archetype: ARCHETYPE.GROUNDS,
    traits: ['Tidy', 'Green-thumbed', 'Calm', 'Proud of village'],
    gear: 'Green vest & garden rake',
    habits: ['Waters flowerbeds at cool hours', 'Rakes fallen leaves off walkways', 'Keeps pitch chalk lines crisp'],
    levels: ['Yard hand', 'Groundskeeper', 'Head steward'],
    speedMult: 0.97, bobScale: 0.95, shift: 'standard',
  },
  Caretaker: {
    archetype: ARCHETYPE.GROUNDS,
    traits: ['Conscientious', 'Friendly', 'Tidy', 'Steadfast'],
    gear: 'Green vest & sweeping broom',
    habits: ['Sweeps plaza benches each morning', 'Waters shade trees during dry spells', 'Watches over shared spaces'],
    levels: ['Helper', 'Plaza caretaker', 'Head custodian'],
    speedMult: 0.96, bobScale: 0.95, shift: 'standard',
  },
  'Heritage keeper': {
    archetype: ARCHETYPE.GROUNDS,
    traits: ['Proud', 'Storyteller', 'Respectful', 'Observant'],
    gear: 'Ceremonial green vest & staff',
    habits: ['Polishes the tower stonework weekly', 'Recounts village history to newcomers', 'Keeps the landmark grounds spotless'],
    levels: ['Tower guard', 'Heritage keeper', 'Chief curator'],
    speedMult: 0.95, bobScale: 0.88, shift: 'standard',
  },
  Builder: {
    archetype: ARCHETYPE.BUILDER,
    traits: ['Team-oriented', 'Practical', 'Strong-armed', 'Focused'],
    gear: 'Yellow safety helmet & trowel',
    habits: ['Checks wall lines with string taut', 'Hoists roof poles smoothly in pairs', 'Clears rubble before leaving site'],
    levels: ['Site helper', 'Bricklayer & framer', 'Master builder'],
    speedMult: 0.92, bobScale: 0.84, shift: 'standard',
  },
  Pupil: {
    archetype: ARCHETYPE.PUPIL,
    traits: ['Curious', 'Energetic', 'Eager to learn', 'Playful'],
    gear: 'School uniform & book satchel',
    habits: ['Races friends to morning assembly', 'Recites spelling tables walking home', 'Fetches water for home after lessons'],
    levels: ['Standard 2 pupil', 'Standard 5 pupil', 'Senior prefect'],
    speedMult: 1.15, bobScale: 1.22, shift: 'school',
  },
  'Young helper': {
    archetype: ARCHETYPE.CARRIER,
    traits: ['Helpful', 'Quick-footed', 'Observant', 'Cheerful'],
    gear: 'Bright chitenje & yellow jerrycan',
    habits: ['Carries water neatly without spilling', 'Feeds courtyard chickens each morning', 'Runs errands swiftly for elders'],
    levels: ['Family helper', 'Errand runner', 'Youth helper'],
    speedMult: 1.12, bobScale: 1.18, shift: 'standard',
  },
  'Water carrier': {
    archetype: ARCHETYPE.CARRIER,
    traits: ['Balanced', 'Enduring', 'Dependable', 'Community-minded'],
    gear: 'Patterned wrap & yellow jerrycan',
    habits: ['Queues early at the cleanest pump', 'Keeps family water pots topped up', 'Alerts neighbours if a pump squeaks'],
    levels: ['Water helper', 'Daily carrier', 'Compound water lead'],
    speedMult: 0.94, bobScale: 0.82, shift: 'dawn',
  },
};

const VILLAGER_ARCHETYPES = 12;
const MAX_VILLAGERS = 130;
const ANIMAL_COLOURS = 3;
const MAX_ANIMALS = 44;

// Segment lengths of each road, so traffic does not rebuild them every frame.
const ROAD_METRICS = ROADS.map((line) => {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  return { lengths, total: lengths.reduce((a, b) => a + b, 0) };
});

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

// 3D role appearance per job archetype so every NPC wears and carries job-specific gear
// while keeping the whole crowd in 12 instanced draw calls and centered over (0, y, 0).
function personGeometry(archetype) {
  reseed(archetype * 37 + 11);
  const k = new Kit();
  const skin = ['#5a3522', '#6b412a', '#4a2c1d'][archetype % 3];
  const woman = archetype === ARCHETYPE.TRADER || archetype === ARCHETYPE.NURSE || archetype === ARCHETYPE.CARRIER;

  const palette = {
    [ARCHETYPE.FARMER]: ['#8c6239', '#6e4e2e', '#d6b669'],
    [ARCHETYPE.PUPIL]: ['#e8e4d8', '#2b4c7e', '#9b5d2f'],
    [ARCHETYPE.BUILDER]: ['#c96a38', '#4a4a52', '#eab308'],
    [ARCHETYPE.NURSE]: ['#f2f4f7', '#2e6fb5', '#c82333'],
    [ARCHETYPE.POLICE]: ['#263854', '#c2a878', '#1e293b'],
    [ARCHETYPE.CLERK]: ['#f0ece0', '#31456e', '#5a3a22'],
    [ARCHETYPE.ARTISAN]: ['#2c3e50', '#233140', '#f59e0b'],
    [ARCHETYPE.MASON]: ['#946646', '#6b4c35', '#b8532e'],
    [ARCHETYPE.TRADER]: ['#c0392b', '#e3a21f', '#deb887'],
    [ARCHETYPE.HERDER]: ['#3b6978', '#7c5c3e', '#6e4a2c'],
    [ARCHETYPE.GROUNDS]: ['#2f8a4c', '#3d4852', '#d4a359'],
    [ARCHETYPE.CARRIER]: ['#d96a2b', '#1f8a8a', '#eab308'],
  }[archetype] || ['#2e6fb5', '#3a3a48', '#deb887'];

  const [topColor, bottomColor, accentColor] = palette;

  // Lower body (chitenje skirt wrap or trousers)
  if (woman) {
    k.cyl(0, 0.04, 0, 0.075, 0.125, 0.27, bottomColor, 7);
  } else {
    for (const x of [-0.045, 0.045]) k.box(x, 0, 0, 0.06, 0.27, 0.07, bottomColor);
  }
  // Torso
  k.cyl(0, 0.27, 0, 0.088, 0.072, 0.23, topColor, 7);
  // Head & neck centered on X=0, Z=0 for crisp ray picking
  k.ball(0, 0.575, 0, 0.078, skin, 1, 1);
  // Arms
  k.box(-0.105, 0.28, 0, 0.036, 0.2, 0.046, skin);
  k.box(0.105, 0.28, 0.02, 0.036, 0.2, 0.046, skin);

  // Distinct job headwear & tools
  if (archetype === ARCHETYPE.FARMER) {
    k.cyl(0, 0.63, 0, 0.15, 0.12, 0.025, accentColor, 9);
    k.cone(0, 0.65, 0, 0.095, 0.06, accentColor, 9);
    k.rod([0.12, 0.16, 0.08], [0.12, 0.58, 0.14], 0.018, '#6e4a2c');
    k.box(0.12, 0.57, 0.2, 0.065, 0.025, 0.11, '#7c868e');
  } else if (archetype === ARCHETYPE.PUPIL) {
    k.box(-0.125, 0.27, 0.01, 0.035, 0.14, 0.11, accentColor);
    k.box(0, 0.34, -0.095, 0.13, 0.16, 0.05, bottomColor);
  } else if (archetype === ARCHETYPE.BUILDER) {
    k.ball(0, 0.625, 0, 0.086, accentColor, 0.58, 1);
    k.cyl(0, 0.61, 0.02, 0.102, 0.102, 0.018, accentColor, 8);
    k.box(0.12, 0.25, 0.09, 0.07, 0.05, 0.12, '#b8532e');
  } else if (archetype === ARCHETYPE.NURSE) {
    k.cyl(0, 0.62, 0, 0.082, 0.078, 0.05, '#f2f4f7', 8);
    k.box(0, 0.39, 0.082, 0.045, 0.045, 0.014, accentColor);
    k.box(-0.125, 0.25, 0.03, 0.045, 0.12, 0.11, bottomColor);
  } else if (archetype === ARCHETYPE.POLICE) {
    k.cyl(0, 0.625, 0, 0.085, 0.095, 0.055, topColor, 8);
    k.box(0, 0.615, 0.08, 0.11, 0.016, 0.06, '#111827');
    k.box(0, 0.28, 0, 0.18, 0.03, 0.16, '#111827');
    k.rod([0.125, 0.21, 0.02], [0.125, 0.38, 0.12], 0.018, '#3d2817');
  } else if (archetype === ARCHETYPE.CLERK) {
    k.box(0, 0.39, 0.078, 0.032, 0.12, 0.016, bottomColor);
    k.box(0.12, 0.29, 0.08, 0.03, 0.13, 0.11, accentColor);
  } else if (archetype === ARCHETYPE.ARTISAN) {
    k.box(0, 0.28, 0, 0.185, 0.038, 0.165, accentColor);
    k.rod([0.125, 0.23, 0.04], [0.125, 0.42, 0.12], 0.017, '#9aa5b1');
    k.box(0.125, 0.42, 0.12, 0.05, 0.028, 0.05, '#9aa5b1');
  } else if (archetype === ARCHETYPE.MASON) {
    k.box(0, 0.29, 0.078, 0.13, 0.24, 0.02, '#6b4c35');
    k.box(-0.07, 0.5, 0, 0.15, 0.09, 0.15, accentColor);
  } else if (archetype === ARCHETYPE.TRADER) {
    k.ball(0, 0.625, -0.01, 0.08, topColor, 0.65, 1);
    k.cyl(0, 0.655, 0, 0.11, 0.09, 0.11, accentColor, 8);
  } else if (archetype === ARCHETYPE.HERDER) {
    k.cyl(0, 0.62, 0, 0.095, 0.08, 0.035, '#8b6f47', 8);
    k.rod([0.13, 0.02, 0.06], [0.13, 0.68, 0.1], 0.016, accentColor);
  } else if (archetype === ARCHETYPE.GROUNDS) {
    k.cyl(0, 0.62, 0, 0.088, 0.082, 0.04, topColor, 8);
    k.box(0, 0.61, 0.075, 0.1, 0.014, 0.055, topColor);
    k.rod([0.12, 0.04, 0.08], [0.12, 0.62, 0.02], 0.015, '#6e4a2c');
    k.box(0.12, 0.04, 0.08, 0.12, 0.03, 0.04, accentColor);
  } else {
    k.ball(0, 0.625, -0.01, 0.078, topColor, 0.6, 1);
    k.box(0, 0.66, 0, 0.12, 0.14, 0.1, accentColor);
  }

  return k.geometry();
}

function animalGeometry(kind, colour) {
  reseed(colour * 41 + 7);
  const k = new Kit();
  if (kind === 'cow') {
    const c = ['#8a5a32', '#e6dfd0', '#3b2b20'][colour % ANIMAL_COLOURS];
    k.box(0, 0.24, 0, 0.48, 0.26, 0.2, c);
    k.box(0.28, 0.32, 0, 0.15, 0.15, 0.13, c);
    for (const x of [-0.17, 0.17]) for (const z of [-0.07, 0.07]) k.box(x, 0, z, 0.036, 0.14, 0.036, c);
    k.rod([0.34, 0.37, -0.05], [0.4, 0.44, -0.1], 0.018, '#d8cdb4');
    k.rod([0.34, 0.37, 0.05], [0.4, 0.44, 0.1], 0.018, '#d8cdb4');
  } else if (kind === 'goat') {
    const c = ['#d8cbb4', '#4a3222', '#94704e'][colour % ANIMAL_COLOURS];
    k.box(0, 0.12, 0, 0.27, 0.14, 0.12, c);
    k.box(0.16, 0.22, 0, 0.1, 0.11, 0.08, c);
    for (const x of [-0.09, 0.09]) for (const z of [-0.04, 0.04]) k.box(x, 0, z, 0.028, 0.13, 0.028, c);
  } else if (kind === 'egret') {
    k.box(0, 0.16, 0, 0.13, 0.08, 0.09, '#f6f8fa');
    k.rod([0.05, 0.18, 0], [0.1, 0.3, 0], 0.018, '#f6f8fa');
    k.ball(0.11, 0.32, 0, 0.032, '#f6f8fa');
    k.box(0.15, 0.32, 0, 0.06, 0.015, 0.015, '#e8a825');
    for (const z of [-0.025, 0.025]) k.box(0, 0, z, 0.015, 0.14, 0.015, '#3b3a36');
  } else if (kind === 'buck') {
    const c = ['#b87d4b', '#a86e3e', '#c68d59'][colour % ANIMAL_COLOURS];
    k.box(0, 0.22, 0, 0.36, 0.16, 0.14, c);
    k.box(0.14, 0.22, 0, 0.1, 0.15, 0.13, '#efe5d0');
    k.rod([0.16, 0.28, 0], [0.22, 0.42, 0], 0.03, c);
    k.box(0.25, 0.43, 0, 0.11, 0.075, 0.065, c);
    for (const x of [-0.12, 0.12]) for (const z of [-0.045, 0.045]) k.box(x, 0, z, 0.024, 0.2, 0.024, c);
    for (const z of [-0.022, 0.022]) k.rod([0.24, 0.46, z], [0.2, 0.58, z * 1.4], 0.01, '#4d3a28');
  } else {
    const c = ['#f1ead9', '#8a3b1e', '#2d2420'][colour % ANIMAL_COLOURS];
    k.ball(0, 0.09, 0, 0.065, c);
    k.ball(0.055, 0.15, 0, 0.035, c);
    k.box(0.095, 0.14, 0, 0.03, 0.015, 0.015, '#e0a020');
  }
  return k.geometry();
}

function vehicle(kind) {
  reseed(kind.length * 101);
  const k = new Kit();
  const wheel = (x, z, r) => k.add(new THREE.TorusGeometry(r, r * 0.2, 5, 10), '#1d1d1d', x, r, z);
  const rider = (x, color) => {
    k.box(x, 0.3, 0, 0.13, 0.26, 0.14, color);
    k.ball(x + 0.03, 0.65, 0, 0.08, '#5a3522', 1, 1);
  };
  if (kind === 'bicycle' || kind === 'motorbike') {
    const moto = kind === 'motorbike';
    wheel(-0.23, 0, 0.14);
    wheel(0.23, 0, 0.14);
    k.rod([-0.23, 0.14, 0], [0, 0.3, 0], 0.025, moto ? '#b3261e' : '#222');
    k.rod([0.23, 0.14, 0], [0.12, 0.42, 0], 0.025, '#333');
    k.box(0, 0.22, 0, 0.3, moto ? 0.14 : 0.04, 0.09, moto ? '#b3261e' : '#333');
    rider(-0.02, moto ? '#2e6fb5' : '#2f8a4c');
    k.ball(-0.27, 0.42, 0, 0.14, '#ded3b4', 0.8, 1);
  } else if (kind === 'matola') {
    k.box(0, 0.17, 0, 1.3, 0.42, 0.62, '#e9e9e4');
    k.box(-0.08, 0.59, 0, 1.05, 0.22, 0.6, '#e9e9e4');
    k.box(-0.08, 0.6, 0, 0.92, 0.16, 0.63, '#31424f');
    k.box(0.45, 0.6, 0, 0.03, 0.16, 0.52, '#31424f');
    k.box(0, 0.3, 0, 1.32, 0.06, 0.63, '#2e6fb5');
    for (const x of [-0.4, 0.42]) for (const z of [-0.3, 0.3]) wheel(x, z, 0.14);
  } else if (kind === 'truck') {
    k.box(0.75, 0.22, 0, 0.55, 0.7, 0.68, '#b3261e');
    k.box(0.9, 0.62, 0, 0.27, 0.22, 0.69, '#31424f');
    k.box(-0.2, 0.22, 0, 1.3, 0.14, 0.7, '#555');
    for (let i = 0; i < 8; i++) k.box(-0.65 + (i % 4) * 0.3, 0.36 + Math.floor(i / 4) * 0.2, 0, 0.27, 0.19, 0.58, '#a98c4a');
    for (const x of [-0.65, -0.3, 0.75]) for (const z of [-0.33, 0.33]) wheel(x, z, 0.16);
  } else {
    for (const z of [-0.17, 0.17]) {
      k.box(0.55, 0.22, z, 0.48, 0.24, 0.2, z < 0 ? '#7a4a2c' : '#d8cbb4');
      k.box(0.84, 0.36, z, 0.16, 0.18, 0.14, '#5a3a26');
      for (const x of [0.38, 0.72]) k.box(x, 0, z, 0.06, 0.23, 0.06, '#5a3a26');
    }
    k.box(-0.3, 0.26, 0, 0.75, 0.08, 0.55, '#7a5533');
    for (const z of [-0.33, 0.33]) wheel(-0.3, z, 0.19);
    for (let i = 0; i < 5; i++) k.ball(-0.52 + (i % 3) * 0.22, 0.44 + (i > 2 ? 0.15 : 0), 0, 0.15, '#ded3b4', 0.8, 1);
    k.rod([0.05, 0.3, 0], [0.55, 0.35, 0], 0.025, '#6e4a2c');
  }
  const mesh = new THREE.Mesh(k.geometry(), SOLID);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A* over the tile grid; roads are preferred and buildings avoided.
//
// Two things matter here beyond correctness. The frontier is a binary heap held
// in typed arrays: an earlier version pushed a fresh [priority, node] array per
// edge, which at two villager trips a frame was hundreds of thousands of
// throwaway objects an hour and the garbage collector's cue to stall the game.
// And every buffer is reused, so planning allocates nothing at all.
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const PATH_SIZE = MAP_W * MAP_H;
// Each tile can be pushed once per neighbour, so this is a safe ceiling.
const HEAP_SIZE = PATH_SIZE * 8;
const NEXT_X = NEIGHBOURS.map(([dx]) => dx);
const NEXT_Z = NEIGHBOURS.map(([, dz]) => dz);

const costBuf = new Float64Array(PATH_SIZE);
const prevBuf = new Int32Array(PATH_SIZE);
const settledBuf = new Uint8Array(PATH_SIZE);
const heapCost = new Float64Array(HEAP_SIZE);
const heapNode = new Int32Array(HEAP_SIZE);
let heapTop = 0;

// A trip that has to expand the whole map is not worth finishing: the villager
// walks straight instead, which looks the same from the camera.
const MAX_EXPANSIONS = 9000;

export function findPath(blocked, from, to, roads, biome = 'valley', mapSeed = 0) {
  const clampX = (v) => Math.max(0, Math.min(MAP_W - 1, Math.floor(v) || 0));
  const clampZ = (v) => Math.max(0, Math.min(MAP_H - 1, Math.floor(v) || 0));
  const start = clampZ(from[1]) * MAP_W + clampX(from[0]);
  const goal = clampZ(to[1]) * MAP_W + clampX(to[0]);
  const straight = [[to[0], to[1]]];
  if (start === goal) return straight;
  const gx = goal % MAP_W;
  const gz = (goal / MAP_W) | 0;
  const cost = costBuf.fill(Infinity);
  const prev = prevBuf.fill(-1);
  const settled = settledBuf.fill(0);
  heapTop = 0;
  cost[start] = 0;
  heapCost[0] = 0;
  heapNode[0] = start;
  heapTop = 1;
  let expanded = 0;
  while (heapTop > 0 && expanded < MAX_EXPANSIONS) {
    // Pop the cheapest frontier tile: move the last entry to the root and let
    // it fall to its place.
    const cur = heapNode[0];
    const curCost = heapCost[0];
    heapTop -= 1;
    if (heapTop > 0) {
      const lastCost = heapCost[heapTop];
      const lastNode = heapNode[heapTop];
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        if (left >= heapTop) break;
        const right = left + 1;
        const child = right < heapTop && heapCost[right] < heapCost[left] ? right : left;
        if (heapCost[child] >= lastCost) break;
        heapCost[i] = heapCost[child];
        heapNode[i] = heapNode[child];
        i = child;
      }
      heapCost[i] = lastCost;
      heapNode[i] = lastNode;
    }
    if (settled[cur]) continue;
    settled[cur] = 1;
    expanded += 1;
    if (cur === goal) break;
    const cx = cur % MAP_W;
    const cz = (cur / MAP_W) | 0;
    for (let k = 0; k < 8; k++) {
      const x = cx + NEXT_X[k];
      const z = cz + NEXT_Z[k];
      if (x < 0 || z < 0 || x >= MAP_W || z >= MAP_H) continue;
      const n = z * MAP_W + x;
      if (settled[n]) continue;
      const t = terrainAtMap(biome, x, z, mapSeed);
      if (t === T.WATER) continue;
      const step = t === T.ROAD || t === T.BRIDGE || roads?.has(n) ? 0.6 : t === T.HILL ? 3 : 1;
      const next = curCost + (blocked.has(n) && n !== goal ? step + 12 : step) * (NEXT_X[k] && NEXT_Z[k] ? 1.414 : 1);
      if (next < cost[n]) {
        cost[n] = next;
        prev[n] = cur;
        // Push (with the straight-line estimate) into the heap.
        if (heapTop < HEAP_SIZE) {
          const priority = next + Math.hypot(gx - x, gz - z) * 0.6;
          let i = heapTop++;
          heapCost[i] = priority;
          heapNode[i] = n;
          while (i > 0) {
            const parent = (i - 1) >> 1;
            if (heapCost[parent] <= heapCost[i]) break;
            const c = heapCost[parent], nd = heapNode[parent];
            heapCost[parent] = heapCost[i]; heapNode[parent] = heapNode[i];
            heapCost[i] = c; heapNode[i] = nd;
            i = parent;
          }
        }
      }
    }
  }
  const path = [[to[0], to[1]]];
  if (prev[goal] < 0) return straight;
  for (let n = prev[goal]; n >= 0 && n !== start; n = prev[n]) {
    path.unshift([(n % MAP_W) + 0.5, ((n / MAP_W) | 0) + 0.5]);
  }
  return path;
}

// A pool of instanced meshes: one per appearance variant, each holding the
// members assigned to it. Slots are kept dense so `count` can drive rendering.
class InstancePool {
  constructor(group, capacity, geometryFor, getShadow = () => true) {
    this.group = group;
    this.capacity = capacity;
    this.geometryFor = geometryFor;
    this.getShadow = getShadow;
    this.sets = [];
  }

  set(variant) {
    let entry = this.sets[variant];
    if (!entry) {
      const mesh = new THREE.InstancedMesh(this.geometryFor(variant), SOLID, this.capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = Boolean(this.getShadow());
      mesh.receiveShadow = true;
      // Instances move every frame; a cached bounding sphere would cull them.
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.variant = variant;
      this.group.add(mesh);
      entry = { mesh, members: [], dirty: false };
      this.sets[variant] = entry;
    }
    return entry;
  }

  setShadows(on) {
    const cast = Boolean(on);
    for (const entry of this.sets) {
      if (entry?.mesh) entry.mesh.castShadow = cast;
    }
  }

  add(variant, member) {
    const entry = this.set(variant);
    member.variant = variant;
    member.slot = entry.members.length;
    entry.members.push(member);
    entry.mesh.count = entry.members.length;
    return member;
  }

  remove(member) {
    const entry = this.sets[member.variant];
    if (!entry) return;
    const last = entry.members.pop();
    if (last && last !== member) {
      entry.members[member.slot] = last;
      last.slot = member.slot;
    }
    entry.mesh.count = entry.members.length;
  }

  moveVariant(member, targetVariant) {
    if (member.variant === targetVariant) return;
    this.remove(member);
    this.add(targetVariant, member);
  }

  at(mesh, instanceId) {
    const entry = this.sets[mesh.userData.variant];
    return entry ? entry.members[instanceId] ?? null : null;
  }

  meshes(out = []) {
    for (const entry of this.sets) if (entry && entry.mesh.count) out.push(entry.mesh);
    return out;
  }

  dispose() {
    for (const entry of this.sets) {
      if (!entry) continue;
      this.group.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      entry.mesh.dispose();
    }
    this.sets = [];
  }
}

export class Agents {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    world.scene.add(this.group);
    this.villagers = [];
    this.traffic = [];
    this.animals = [];
    this.critters = [];
    this.biome = 'valley';
    this.mapSeed = 0;
    this.geoKey = '';
    this.pitch = null;
    this.matchActive = false;
    this.matchState = { active: false, x: 0, z: 0, bx: 0, bz: 0, passT: 0 };
    this.castShadows = true;
    this._dirtyPose = true;
    this.people = new InstancePool(this.group, MAX_VILLAGERS, (vi) => personGeometry(vi % VILLAGER_ARCHETYPES), () => this.castShadows);
    this.wild = new InstancePool(this.group, MAX_ANIMALS + 14, (vi) => {
      const kind = vi < ANIMAL_COLOURS ? 'goat'
        : vi < ANIMAL_COLOURS * 2 ? 'chicken'
          : vi < ANIMAL_COLOURS * 3 ? 'cow'
            : vi < ANIMAL_COLOURS * 4 ? 'egret' : 'buck';
      return animalGeometry(kind, vi % ANIMAL_COLOURS);
    }, () => this.castShadows);
    this.clock = DAY_SECONDS * 0.3;
    this.keys = { layout: '', fleet: '', pop: -1 };
    this.limits = { villagers: MAX_VILLAGERS, animals: MAX_ANIMALS };
    this.places = null;
    this.blocked = new Set();
    this.roads = new Set();
    this.families = [];
    this.setGeography('valley', 0);
  }

  setShadows(on) {
    this.castShadows = Boolean(on);
    this.people.setShadows(this.castShadows);
    this.wild.setShadows(this.castShadows);
    for (const t of this.traffic) {
      if (t?.mesh) t.mesh.castShadow = this.castShadows;
    }
  }

  get hour() {
    return ((this.clock / DAY_SECONDS) * 24) % 24;
  }

  setGeography(biome = 'valley', mapSeed = 0) {
    const b = biome || 'valley';
    const s = Number(mapSeed) || 0;
    const key = `${b}:${s}`;
    if (key === this.geoKey) return;
    this.geoKey = key;
    this.biome = b;
    this.mapSeed = s;
    this.makeCritters();
  }

  makeCritters() {
    for (const c of this.critters) this.wild.remove(c);
    this.critters = [];
    if (this.limits.animals <= 0) return;
    const layout = getMapLayout(this.biome, this.mapSeed);
    const river = layout.river || [];
    const hills = layout.hills || [{ x: 5, z: 3, r: 10 }];
    for (let i = 0; i < 6 && river.length > 1; i++) {
      const seg = river[Math.min(river.length - 1, Math.floor((i / 6) * river.length))];
      const x = Math.max(2, Math.min(MAP_W - 2, seg[0] - 2.6 + (i % 2 ? 4.8 : -0.8)));
      const z = Math.max(2, Math.min(MAP_H - 2, seg[1] + 1.5));
      const c = {
        variant: ANIMAL_COLOURS * 3 + (i % ANIMAL_COLOURS),
        pos: [x, z],
        home: [x, z],
        to: [x, z],
        wait: 1 + i * 0.6,
        face: i * 1.1,
        roam: 3.4,
      };
      this.critters.push(this.wild.add(c.variant, c));
    }
    for (let i = 0; i < 5; i++) {
      const hl = hills[i % hills.length];
      const ang = 0.5 + i * 1.15;
      const dist = Math.min(hl.r + 3.2, 13);
      const x = Math.max(2, Math.min(MAP_W - 2, hl.x + Math.cos(ang) * dist));
      const z = Math.max(2, Math.min(MAP_H - 2, hl.z + Math.sin(ang) * dist));
      const c = {
        variant: ANIMAL_COLOURS * 4 + (i % ANIMAL_COLOURS),
        pos: [x, z],
        home: [x, z],
        to: [x, z],
        wait: 1.5 + i * 0.7,
        face: ang,
        roam: 4.5,
      };
      this.critters.push(this.wild.add(c.variant, c));
    }
    this._dirtyPose = true;
  }

  reset() {
    this.clearAgents();
    this.villagers = [];
    this.traffic = [];
    this.animals = [];
    this.critters = [];
    this.keys = { layout: '', fleet: '', pop: -1 };
    this.places = null;
    this.blocked = new Set();
    this.roads = new Set();
    this.families = [];
    this.pitch = null;
    this.matchActive = false;
    this.matchState = { active: false, x: 0, z: 0, bx: 0, bz: 0, passT: 0 };
    this.geoKey = '';
    this._dirtyPose = true;
  }

  // Meshes are merged per vehicle, so their geometries must be released by hand.
  discard(mesh) {
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  }

  clearAgents() {
    this.people.dispose();
    this.wild.dispose();
    for (const t of this.traffic) this.discard(t.mesh);
    this.traffic = [];
    this.villagers = [];
    this.animals = [];
    this.critters = [];
    this._dirtyPose = true;
  }

  // Caps how many people and animals are drawn, so a weak device can keep the
  // frame rate up without the village emptying out.
  setLimits({ villagers = MAX_VILLAGERS, animals = MAX_ANIMALS } = {}) {
    this.limits = {
      villagers: Math.max(4, Math.min(MAX_VILLAGERS, Math.round(villagers))),
      animals: Math.max(0, Math.min(MAX_ANIMALS, Math.round(animals))),
    };
    // Force the next sync to re-count the crowd and the livestock.
    this.keys = { layout: '', fleet: this.keys.fleet, pop: -1 };
    this._dirtyPose = true;
  }

  // A spot just outside a building's front, or inside it for open areas.
  spot(b) {
    const d = fpOf(b);
    const open = ['field', 'stalls', 'woodlot', 'kraal', 'market', 'garden', 'plaza', 'pitch'].includes(b.type);
    if (open) return [b.x + 0.6 + Math.random() * Math.max(0.4, d.w - 1.2), b.z + 0.6 + Math.random() * Math.max(0.4, d.h - 1.2)];
    return [b.x + 0.3 + Math.random() * Math.max(0.4, d.w - 0.6), b.z + d.h + 0.1 + Math.random() * 0.6];
  }

  // Assigns every single villager a concrete occupation and active workplace.
  assignJobs(state) {
    const ready = state.buildings.filter((b) => b.progress >= 1 && !b.broken);
    const sites = state.buildings.filter((b) => b.progress < 1);
    const workplaces = ready.filter((b) => WORK_ROLES[b.type] && b.type !== 'townblock');
    const townShops = ready.filter((b) => b.type === 'townblock');
    const schools = this.places.school || [];
    const fallbackPlaces = [
      ...this.places.field,
      ...this.places.market,
      ...this.places.water,
      ...sites,
    ];

    // Build a balanced pool so every standing workplace gets workers before duplicates pile up.
    const slots = [];
    for (const b of workplaces) slots.push({ kind: 'work', b });
    for (const b of sites) {
      slots.push({ kind: 'build', b });
      slots.push({ kind: 'build', b });
    }
    for (const b of workplaces) {
      const extra = ['field', 'market', 'stalls', 'factory', 'kiln', 'chigayo', 'kraal', 'fishery', 'auction'].includes(b.type) ? 3 : 1;
      for (let k = 0; k < extra; k++) slots.push({ kind: 'work', b });
    }
    for (const b of townShops) slots.push({ kind: 'work', b });
    if (!slots.length) {
      for (const b of this.places.water || []) slots.push({ kind: 'water', b });
    }

    let adults = 0;
    let kids = 0;
    const counts = {};
    this.villagers.forEach((v, idx) => {
      if (v.child) {
        const school = schools.length ? schools[kids % schools.length] : null;
        kids += 1;
        v.workplace = school || this.places.water[0] || this.places.field[0] || v.home;
        v.job = school ? 'Pupil' : 'Young helper';
        v.workplaceName = school ? fpOf(school).name : 'Family compound';
        v.workTasks = school
          ? ['Attending lessons', 'Studying at school', 'Reading with classmates']
          : ['Fetching clean water', 'Tending chickens & goats', 'Helping at the garden'];
        v.errandKind = 'water';
      } else {
        const slot = slots.length ? slots[adults % slots.length] : null;
        adults += 1;
        if (slot?.kind === 'build') {
          v.workplace = slot.b;
          v.job = 'Builder';
          v.workplaceName = `${fpOf(slot.b).name} (site)`;
          v.workTasks = ['Laying bricks at site', 'Carrying poles & mortar', 'Raising timber frame'];
          v.errandKind = 'storage';
        } else if (slot?.kind === 'work') {
          const role = WORK_ROLES[slot.b.type];
          v.workplace = slot.b;
          v.job = role.job;
          v.workplaceName = fpOf(slot.b).name;
          v.workTasks = role.tasks;
          v.errandKind = role.errand;
        } else if (slot?.kind === 'water') {
          v.workplace = slot.b;
          v.job = 'Water carrier';
          v.workplaceName = fpOf(slot.b).name;
          v.workTasks = ['Hauling clean water', 'Filling jerrycans', 'Delivering water to homes'];
          v.errandKind = 'market';
        } else {
          const fb = fallbackPlaces.length ? fallbackPlaces[adults % fallbackPlaces.length] : v.home;
          v.workplace = fb;
          v.job = 'Smallholder farmer';
          v.workplaceName = fb ? fpOf(fb).name : 'Village fields';
          v.workTasks = ['Preparing garden beds', 'Hauling supplies', 'Working odd jobs (ganyu)'];
          v.errandKind = 'market';
        }
      }
      const seed = v.idSeed ?? idx;
      const profile = JOB_PROFILES[v.job] || JOB_PROFILES['Smallholder farmer'];
      const t1 = profile.traits[seed % profile.traits.length];
      const t2 = profile.traits[(seed + 1 + (seed % 2)) % profile.traits.length];
      v.traits = t1 === t2 ? [t1] : [t1, t2];
      v.gear = profile.gear;
      v.habit = profile.habits[seed % profile.habits.length];
      v.shift = profile.shift;
      v.speedMult = profile.speedMult;
      v.bobScale = profile.bobScale;
      const tierIdx = v.child ? (v.age <= 9 ? 0 : v.age <= 12 ? 1 : 2) : (v.age < 26 ? 0 : v.age < 44 ? 1 : 2);
      v.experience = profile.levels[tierIdx] || profile.levels[1];
      this.people.moveVariant(v, profile.archetype);
      if (!v.activity || v.activity === 'At home' || v.activity === 'Moving to a new compound') {
        v.activity = v.workTasks?.[0] || 'Working at compound';
      }
      counts[v.job] = (counts[v.job] || 0) + 1;
    });
    this.jobCounts = counts;
  }

  // Reconciles the crowd with the town. Three separate keys so placing a
  // building does not rebuild traffic, and growth does not rebuild the paths.
  sync(state) {
    this.setGeography(state.biome || 'valley', state.mapSeed || 0);
    this.matchActive = (state.matchActive || 0) > 0;
    const layout = state.buildings.map((b) => `${b.id}:${b.rot || 0}${b.progress >= 1 ? '!' : ''}${b.broken ? 'x' : ''}`).join();
    const fleet = `${state.transport}|${state.plough}|${state.tier}`;
    const pop = Math.round(state.pop / 25);
    const h = state.herd || { cattle: 10, goats: 24, chickens: 50 };
    const herd = `${Math.round(h.cattle / 3)}:${Math.round(h.goats / 6)}`;
    const layoutChanged = layout !== this.keys.layout;
    const fleetChanged = fleet !== this.keys.fleet;
    const popChanged = pop !== this.keys.pop;
    const herdChanged = herd !== this.keys.herd;
    if (!layoutChanged && !fleetChanged && !popChanged && !herdChanged) return;
    this.keys = { layout, fleet, pop, herd };
    this.families = state.families || [];
    this.roads = new Set([...(state.roads || []), ...(state.bridges || [])].map(([x, z]) => z * MAP_W + x));
    if (!this.critters.length && this.limits.animals > 0) this.makeCritters();

    const ready = state.buildings.filter((b) => b.progress >= 1);
    const of = (...types) => ready.filter((b) => types.includes(b.type));
    this.pitch = of('pitch')[0] || null;
    if (layoutChanged) {
      this.places = {
        home: of('hut', 'brickhouse', 'townblock'),
        // Nobody queues at a pump that has broken down.
        water: of('borehole', 'well', 'solarpump', 'kiosk').filter((b) => !b.broken),
        field: of('field', 'kraal', 'woodlot'),
        market: of('stalls', 'market', 'golosale', 'tailor', 'bikeshop', 'chigayo', 'depot'),
        storage: of('crib', 'silo', 'auction', 'depot'),
        build: state.buildings.filter((b) => b.progress < 1),
        school: of('school', 'brickschool', 'secondary'),
      };
      const blocked = new Set();
      for (const b of state.buildings) {
        if (['field', 'stalls', 'woodlot', 'market', 'garden', 'plaza', 'pitch'].includes(b.type)) continue;
        const d = fpOf(b);
        for (let z = b.z; z < b.z + d.h; z++) for (let x = b.x; x < b.x + d.w; x++) blocked.add(z * MAP_W + x);
      }
      this.blocked = blocked;
    }

    const target = Math.min(this.limits.villagers, Math.round(20 + state.pop / 16));
    while (this.villagers.length < target) this.spawn(this.villagers.length);
    while (this.villagers.length > target) this.people.remove(this.villagers.pop());

    if (fleetChanged || !this.traffic.length) this.makeFleet(state);

    if (layoutChanged || herdChanged) this.makeAnimals(of('hut', 'kraal', 'crib'), h);

    // Re-home villagers whose compound has been demolished, so nobody keeps
    // walking to a house that no longer exists.
    const homes = this.places.home;
    const homeIds = new Set(homes.map((b) => b.id));
    this.villagers.forEach((v, i) => {
      if (v.home && homeIds.has(v.home.id)) return;
      v.home = homes.length ? homes[i % homes.length] : null;
      v.path = [];
      v.activity = 'Moving to a new compound';
    });

    if (layoutChanged || popChanged) this.assignJobs(state);
    this._dirtyPose = true;
  }

  makeFleet(state) {
    for (const t of this.traffic) this.discard(t.mesh);
    const wanted = ['bicycle', 'bicycle'];
    if (state.transport >= 1) wanted.push('bicycle', 'bicycle');
    if (state.transport >= 2) wanted.push('motorbike', 'motorbike');
    if (state.transport >= 3) wanted.push('matola', 'matola');
    if (state.transport >= 4) wanted.push('truck', 'truck');
    if (state.plough >= 1 || state.tier >= 2) wanted.push('oxcart');
    this.traffic = wanted.map((kind, i) => {
      const mesh = vehicle(kind);
      mesh.castShadow = this.castShadows;
      this.group.add(mesh);
      const speed = { bicycle: 1.5, motorbike: 3, matola: 3.2, truck: 2.4, oxcart: 0.6 }[kind];
      return { mesh, kind, road: i % 2, t: ((i * 0.37) % 1), dir: i % 3 ? 1 : -1, speed };
    });
    this._dirtyPose = true;
  }

  // Keeps the live animals with their own yards; only lost yards lose stock, so
  // placing a hut does not teleport the whole flock.
  makeAnimals(yards, herd = { cattle: 10, goats: 24, chickens: 50 }) {
    const alive = new Set(yards.map((b) => b.id));
    for (let i = this.animals.length - 1; i >= 0; i--) {
      if (alive.has(this.animals[i].yardId)) continue;
      this.wild.remove(this.animals[i]);
      this.animals.splice(i, 1);
    }
    const wanted = Math.min(this.limits.animals, yards.length * 3);
    while (this.animals.length > wanted) this.wild.remove(this.animals.pop());
    while (yards.length && this.animals.length < wanted) {
      const home = yards[this.animals.length % yards.length];
      const a = this.stock(home, this.animals.length, herd);
      a.yardId = home.id;
      this.animals.push(this.wild.add(a.variant, a));
    }
    this._dirtyPose = true;
  }

  stock(home, i, herd) {
    const total = Math.max(1, herd.cattle + herd.goats + herd.chickens);
    const cattle = Math.round(MAX_ANIMALS * herd.cattle / total);
    const goats = Math.round(MAX_ANIMALS * herd.goats / total);
    let kind = 'chicken', base = ANIMAL_COLOURS;
    if (i < cattle) { kind = 'cow'; base = ANIMAL_COLOURS * 2; }
    else if (i < cattle + goats) { kind = 'goat'; base = 0; }
    const a = { variant: base + (i % ANIMAL_COLOURS) };
    this.placeAnimal(a, home);
    return a;
  }

  placeAnimal(a, home) {
    const [x, z] = this.spot(home);
    a.pos = [x, z];
    a.home = [x, z];
    a.to = [x, z];
    a.wait = Math.random() * 3;
    a.face = 0;
  }

  spawn(i) {
    const child = i % 4 === 3;
    const initialVariant = child ? ARCHETYPE.PUPIL : ARCHETYPE.FARMER;
    const homes = this.places.home;
    const home = homes.length ? homes[i % homes.length] : null;
    const pos = home ? this.spot(home) : [28, 28];
    const family = this.families[i % Math.max(1, this.families.length)] || null;
    const v = {
      idSeed: i,
      child, home, pos, path: [], wait: Math.random() * 3, step: 0, face: 0, bob: 0,
      name: `${FIRST[(i * 7) % FIRST.length]} ${family?.surname || LAST[(i * 5) % LAST.length]}`,
      family,
      age: child ? 6 + (i % 9) : 18 + ((i * 13) % 45),
      activity: 'At home', speed: 1.1 + Math.random() * 0.45,
      shift: 'standard', speedMult: 1, bobScale: 1,
    };
    this.villagers.push(this.people.add(initialVariant, v));
  }

  // Daily work schedule: job shifts & patrols reflect what each NPC actually does.
  plan(v, i) {
    if (!this.places) return;
    const h = this.hour;
    const pick = (list) => (list && list.length ? list[Math.floor(Math.random() * list.length)] : null);
    const workPlace = v.workplace || pick(this.places.field) || pick(this.places.market) || v.home;
    const workTasks = v.workTasks?.length ? v.workTasks : ['Working at compound'];
    const pickTask = () => workTasks[(Math.floor(this.clock * 0.2) + i) % workTasks.length];

    const sleepAtNight = v.shift === 'evening' ? (h >= 22.5 || h < 5.5)
      : v.shift === 'dawn' ? (h >= 20 || h < 4.5)
        : (h >= 20.5 || h < 5);

    let place = workPlace;
    let activity = pickTask();

    const matchOn = Boolean(this.pitch) && (this.matchActive || (h >= 15.2 && h <= 18.2));
    if (sleepAtNight) {
      place = v.home;
      activity = 'Resting after work';
    } else if (matchOn && i % 4 === 0 && v.job !== 'Police officer' && v.job !== 'Nurse') {
      place = this.pitch;
      activity = i % 8 === 0 ? 'Playing football match' : 'Cheering at the match';
    } else if (v.job === 'Police officer' && (h >= 19 || (i + Math.floor(h)) % 2 === 0)) {
      const stops = [...(this.places.market || []), ...(this.places.home || [])];
      place = pick(stops) || workPlace;
      activity = h >= 19 ? 'Evening compound patrol' : 'On village patrol';
    } else if ((v.job === 'Nurse' || v.job === 'Health worker') && h >= 19) {
      place = workPlace;
      activity = 'Working evening clinic shift';
    } else if (h >= 4.5 && h < 6.5) {
      if (v.shift === 'dawn') {
        place = workPlace;
        activity = v.job === 'Fisher' ? 'Heading out at dawn' : `Starting early (${v.job})`;
      } else if (i % 3 === 0) {
        place = pick(this.places.water) || workPlace;
        activity = 'Fetching water before work';
      } else {
        place = workPlace;
        activity = v.child ? 'Heading to morning lessons' : `Opening up (${v.job || 'work'})`;
      }
    } else if (h >= 18.5 && h < 21.5) {
      if (v.shift === 'evening') {
        place = workPlace;
        activity = pickTask();
      } else if (i % 2 === 0) {
        place = workPlace;
        activity = v.child ? 'Finishing afternoon chores' : 'Closing up for the day';
      } else {
        place = v.home;
        activity = 'Heading home from work';
      }
    } else if (h >= 14 && h < 18.5) {
      if (v.child) {
        if (i % 2 === 0) {
          place = pick(this.places.water) || workPlace;
          activity = 'Fetching water for family';
        } else {
          place = pick(this.places.market) || pick(this.places.field) || workPlace;
          activity = 'Helping at the family business';
        }
      } else if ((i + Math.floor(h)) % 4 === 0) {
        const errandKey = v.errandKind || 'market';
        const errandPlace = pick(this.places[errandKey]) || pick(this.places.market) || workPlace;
        place = errandPlace;
        activity = errandKey === 'storage' ? 'Delivering goods to storage'
          : errandKey === 'build' ? 'Delivering materials to site'
            : errandKey === 'water' ? 'Collecting water for work'
              : errandKey === 'field' ? 'Bringing supplies to fields'
                : 'Trading & restocking at market';
      } else {
        place = workPlace;
        activity = pickTask();
      }
    } else {
      place = workPlace;
      activity = pickTask();
    }

    if (!place) {
      place = v.home || pick(this.places.market) || pick(this.places.field);
    }
    v.activity = activity;
    const to = place ? this.spot(place) : [24 + Math.random() * 12, 24 + Math.random() * 10];
    v.path = findPath(this.blocked, v.pos, to, this.roads, this.biome, this.mapSeed);
  }

  pick(raycaster) {
    const meshes = this.people.meshes();
    if (!meshes.length) return null;
    // Instances move every frame, so refresh the spheres before testing.
    for (const m of meshes) m.computeBoundingSphere();
    const hit = raycaster.intersectObjects(meshes, false)[0];
    return hit ? this.people.at(hit.object, hit.instanceId) : null;
  }

  update(dt, speedFactor, mud) {
    const move = dt * speedFactor;
    this.clock += move;
    const h = this.hour;

    const matchOn = Boolean(this.pitch) && (this.matchActive || (h >= 15.2 && h <= 18.2));
    if (matchOn && this.pitch) {
      const pd = fpOf(this.pitch);
      const pcx = this.pitch.x + pd.w / 2;
      const pcz = this.pitch.z + pd.h / 2;
      const passT = this.clock * 1.45;
      const bx = pcx + Math.sin(passT) * (pd.w * 0.34);
      const bz = pcz + Math.cos(passT * 1.37) * (pd.h * 0.28);
      this.matchState = { active: true, x: pcx, z: pcz, bx, bz, passT };
    } else {
      this.matchState = { active: false, x: 0, z: 0, bx: 0, bz: 0, passT: 0 };
    }

    if (move === 0 && !this._dirtyPose) return;

    let planned = 0;
    const people = this.people.sets;
    const forcePose = this._dirtyPose;
    for (let i = 0; i < this.villagers.length; i++) {
      const v = this.villagers[i];
      const nightShift = v.shift === 'evening' ? (h >= 22.5 || h < 5.5)
        : v.shift === 'dawn' ? (h >= 20.5 || h < 4.5)
          : (h >= 21 || h < 5);
      const hidden = nightShift && !v.path.length;
      let moved = false;
      if (!v.path.length) {
        if (move > 0) {
          v.wait -= move;
          if (v.wait <= 0 && planned < 3) {
            planned += 1;
            this.plan(v, i);
            v.wait = nightShift ? (4 + Math.random() * 6) : (2.2 + Math.random() * 4.5);
          } else if (!nightShift && v.workplace && Math.random() < move * 0.45) {
            // Keep workers visibly bustling around their workplace yard once on site.
            const wd = fpOf(v.workplace);
            const near = Math.hypot(v.pos[0] - (v.workplace.x + wd.w / 2), v.pos[1] - (v.workplace.z + wd.h / 2)) < Math.max(wd.w, wd.h) + 2.2;
            if (near) v.path = [this.spot(v.workplace)];
          }
        }
      } else if (move > 0) {
        moved = true;
        const [tx, tz] = v.path[0];
        const dx = tx - v.pos[0];
        const dz = tz - v.pos[1];
        const d = Math.hypot(dx, dz);
        const step = v.speed * (v.speedMult || 1) * mud * move;
        if (d <= step) {
          v.pos = v.path.shift();
        } else {
          // Mutated in place: one throwaway array per villager per frame was
          // steady garbage-collector work, and collectors pause the world.
          v.pos[0] += (dx / d) * step;
          v.pos[1] += (dz / d) * step;
          v.face = Math.atan2(dx, dz);
        }
        v.step += step * 9;
        v.bob = Math.abs(Math.sin(v.step)) * 0.04 * (v.bobScale || 1);
      }
      if (!moved && !forcePose && v._hidden === hidden) continue;
      v._hidden = hidden;
      const entry = people[v.variant];
      if (!entry) continue;
      const s = hidden ? 0 : (v.child ? 0.9 : 1.3);
      _quat.setFromAxisAngle(_up, v.face);
      _matrix.compose(_pos.set(v.pos[0], v.bob, v.pos[1]), _quat, _scale.set(s, s, s));
      entry.mesh.setMatrixAt(v.slot, _matrix);
      entry.dirty = true;
    }
    for (const entry of people) {
      if (entry?.dirty) {
        entry.mesh.instanceMatrix.needsUpdate = true;
        entry.dirty = false;
      }
    }

    if (move > 0 || forcePose) {
      for (const t of this.traffic) {
        const line = ROADS[t.road];
        const { lengths, total } = ROAD_METRICS[t.road];
        t.t = (t.t + (t.dir * t.speed * mud * move) / total + 1) % 1;
        let left = t.t * total;
        let s = 0;
        while (left > lengths[s]) left -= lengths[s++];
        const [ax, az] = line[s];
        const [bx, bz] = line[s + 1];
        const f = left / lengths[s];
        const nx = -(bz - az) / lengths[s];
        const nz = (bx - ax) / lengths[s];
        t.mesh.position.set(ax + (bx - ax) * f + nx * 0.4 * t.dir, 0, az + (bz - az) * f + nz * 0.4 * t.dir);
        t.mesh.rotation.y = Math.atan2(-(bz - az) * t.dir, (bx - ax) * t.dir);
      }
    }

    const wild = this.wild.sets;
    const stepAnimal = (a) => {
      let moved = false;
      if (move > 0) {
        a.wait -= move;
        if (a.wait <= 0) {
          a.wait = 1 + Math.random() * 5;
          const r = a.roam || 2;
          a.to = [
            Math.max(1, Math.min(MAP_W - 1, a.home[0] + (Math.random() - 0.5) * r)),
            Math.max(1, Math.min(MAP_H - 1, a.home[1] + (Math.random() - 0.5) * r)),
          ];
        }
        const dx = a.to[0] - a.pos[0];
        const dz = a.to[1] - a.pos[1];
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          const step = Math.min(d, (a.roam ? 0.8 : 0.5) * move);
          a.pos[0] += (dx / d) * step;
          a.pos[1] += (dz / d) * step;
          a.face = Math.atan2(-dz, dx);
          moved = true;
        }
      }
      if (!moved && !forcePose) return;
      const entry = wild[a.variant];
      if (!entry) return;
      _quat.setFromAxisAngle(_up, a.face);
      _matrix.compose(_pos.set(a.pos[0], 0, a.pos[1]), _quat, _scale.set(1, 1, 1));
      entry.mesh.setMatrixAt(a.slot, _matrix);
      entry.dirty = true;
    };
    for (let i = 0; i < this.animals.length; i++) stepAnimal(this.animals[i]);
    for (let i = 0; i < this.critters.length; i++) stepAnimal(this.critters[i]);
    for (const entry of wild) {
      if (entry?.dirty) {
        entry.mesh.instanceMatrix.needsUpdate = true;
        entry.dirty = false;
      }
    }
    this._dirtyPose = false;
  }

  sampleChatter(state) {
    const awake = this.villagers.filter((v) => v.pos && v.activity && v.activity !== 'Resting after work');
    if (!awake.length) return null;
    const v = awake[Math.floor(Math.random() * awake.length)];
    let text = 'Good morning neighbours!';
    if (this.matchState?.active && v.activity.includes('match')) text = 'Goal! What a save at the pitch!';
    else if (this.matchState?.active && v.activity.includes('football')) text = 'Pass it wide down the wing!';
    else if (state.month === 3) text = 'Fresh maize from the harvest!';
    else if (state.month === 6) text = 'Harvest market day is bustling!';
    else if (v.job === 'Fisher') text = 'Fresh chambo straight from the river!';
    else if (v.job === 'Farmer' || v.job === 'Smallholder farmer') text = state.maize > 400 ? 'Maize cobs are filling nicely.' : 'Hope the rains hold steady.';
    else if (v.job === 'Nurse' || v.job === 'Health worker') text = 'Remember clean water keeps the family strong.';
    else if (v.job === 'Teacher' || v.job === 'Pupil') text = 'Morning lessons went smoothly today!';
    else if (v.job === 'Police officer') text = 'All quiet on the market lane.';
    else if (v.job === 'Market vendor' || v.job === 'Market trader') text = 'Come trade — fair weights all day!';
    else if (v.job === 'Brick maker' || v.job === 'Builder') text = 'Good clay bricks build lasting homes.';
    else if (v.family?.surname) text = `${v.family.surname} household is keeping busy.`;
    return { name: v.name, job: v.job || 'Villager', x: v.pos[0], z: v.pos[1], text };
  }

  // Returns a live world position & heading for the street-level Ride Along camera.
  getFollowTarget(index = 0) {
    const vehicles = this.traffic.filter((t) => t?.mesh);
    const walkers = this.villagers.filter((v) => v?.pos && v.path?.length);
    const pool = [...vehicles.map((t) => ({ type: 'vehicle', ref: t })), ...walkers.slice(0, 8).map((v) => ({ type: 'villager', ref: v }))];
    if (!pool.length) return null;
    const pick = pool[((index % pool.length) + pool.length) % pool.length];
    if (pick.type === 'vehicle') {
      const t = pick.ref;
      const line = ROADS[t.road];
      const { lengths, total } = ROAD_METRICS[t.road];
      let left = t.t * total;
      let s = 0;
      while (left > lengths[s] && s < lengths.length - 1) left -= lengths[s++];
      const [ax, az] = line[s];
      const [bx, bz] = line[s + 1];
      const len = Math.max(0.01, lengths[s]);
      const fx = ((bx - ax) / len) * t.dir;
      const fz = ((bz - az) / len) * t.dir;
      const label = { matola: 'Matola minibus', truck: 'Market truck', motorbike: 'Motorbike', bicycle: 'Kabaza bike', oxcart: 'Ox-cart' }[t.kind] || 'Vehicle';
      return { x: t.mesh.position.x, y: 0.7, z: t.mesh.position.z, fx, fz, label, count: pool.length, dist: t.kind === 'oxcart' ? 8.5 : 9 };
    }
    const v = pick.ref;
    const fx = Math.sin(v.face);
    const fz = Math.cos(v.face);
    return { x: v.pos[0], y: 0.65, z: v.pos[1], fx, fz, label: v.name || 'Villager', count: pool.length, dist: 8 };
  }
}
