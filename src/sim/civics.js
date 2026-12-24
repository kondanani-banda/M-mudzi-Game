// Short lessons on how Malawi is run and how its economy works.
// Facts were checked in December 2026; figures change, so each card links its source.

const WB = ['World Bank, Malawi Economic Monitor (2026)', 'https://www.worldbank.org/en/brief/2026/09/23/malawi-economic-monitor-building-stability-to-unlock-growth'];
const BUDGET = ['Ministry of Finance, 2026/27 Budget Statement', 'https://www.finance.gov.mw/documents/uploads/2026-03/Doc%201_2026-27%20Budget%20Policy%20Statement_0.pdf'];

export const LESSONS = [
  { id: 'arms', topic: 'Government', title: 'Who runs the country?',
    text: 'Power is split three ways. The President and Cabinet (the Executive) run government. The National Assembly, with a Member of Parliament for each constituency (229 in the 2026/27 budget), makes laws and passes the budget. The courts (Judiciary) decide what the law means, and can overrule the others. Elections are held every five years; the President needs more than half of the votes.',
    question: 'Who passes the national budget?', options: ['The National Assembly', 'The village head', 'The courts'], answer: 0,
    source: ['Nation Online: 2025 election and budget', 'https://mwnation.com/apm-assesses-his-first-year-in-office-brands-it-success/'] },
  { id: 'local', topic: 'Government', title: 'From your village to the Boma',
    text: 'Traditional leaders run from Village Head to Group Village Head to Traditional Authority. Alongside them, the Village Development Committee (VDC) lists what the village needs, the Area Development Committee (ADC) ranks needs across the T/A, and the District or City Council decides and manages spending. Ward councillors sit on the council. A 2025 court ruling removed MPs’ votes in councils.',
    question: 'Where does a village project idea go first?', options: ['Parliament', 'The Village Development Committee', 'State House'], answer: 1,
    source: ['Nation Online: MPs hands off the CDF', 'https://mwnation.com/mps-hands-off-the-cdf/'] },
  { id: 'cdf', topic: 'Government', title: 'The Constituency Development Fund',
    text: 'From the 2026/27 financial year the CDF rose from K220 million to K5 billion per constituency. Committees identify and rank projects, and councils procure and manage them. Citizens can ask to see what was approved, who the contractor is and whether the work is finished. Delays and misuse are real risks to watch.',
    question: 'Who should choose CDF projects?', options: ['The contractor', 'Communities through their committees', 'The biggest shop owner'], answer: 1,
    source: ['Malawi24: no politics in the new CDF', 'https://malawi24.com/2026/07/08/government-says-no-to-politics-in-new-cdf/'] },
  { id: 'budget', topic: 'Money', title: 'Where the national money goes',
    text: 'The financial year runs April to March. The 2026/27 budget planned about K10.9 trillion of spending but only about K8.1 trillion of income, and borrows the rest. Interest on debt (about K2.8 trillion) is more than education (K1.3 trillion) or health (K1.0 trillion). Public debt was about 91% of GDP at the end of 2025.',
    question: 'Which costs more in 2026/27?', options: ['Health', 'Education', 'Interest on debt'], answer: 2,
    source: ['Centre for Investigative Journalism Malawi', 'https://www.investigative-malawi.org/2979/malawi-budget-2026-2027/'] },
  { id: 'tax', topic: 'Money', title: 'Where the money comes from',
    text: 'The Malawi Revenue Authority collects taxes such as income tax, VAT and duty on imports. Councils collect market fees and rates. Donors give grants. When all of that is not enough, government borrows, and tomorrow’s taxes pay it back with interest.',
    question: 'What happens when spending is more than income?', options: ['Government borrows', 'Spending is free', 'Prices fall'], answer: 0,
    source: BUDGET },
  { id: 'inflation', topic: 'Money', title: 'Why prices keep rising',
    text: 'The Reserve Bank of Malawi looks after the kwacha and interest rates. When money grows much faster than goods, and imports get dearer, prices rise. Inflation fell from about 29% in October 2025 to under 19% in October 2026: prices were still rising, only more slowly.',
    question: 'If inflation falls from 29% to 19%, prices are…', options: ['Falling', 'Still rising, more slowly', 'Not changing'], answer: 1,
    source: ['Pan African Visions: Mutharika’s first year', 'https://panafricanvisions.com/2026/11/mutharikas-first-year-malawi-has-the-kwacha-but-not-the-dollars/'] },
  { id: 'forex', topic: 'Economy', title: 'Why there are not enough dollars',
    text: 'Fuel, fertiliser and medicine are bought abroad in foreign currency. Exports earn too little, so there is a shortage. The official rate (about K1,750 per US dollar in late 2026) differed hugely from street rates of K4,000 or more. Devaluing can help exporters and ease shortages but raises prices; economists and government disagree on what to do.',
    question: 'What helps the country earn foreign currency?', options: ['Printing more kwacha', 'Exporting more', 'Importing more'], answer: 1,
    source: WB },
  { id: 'trade', topic: 'Economy', title: 'Exports and value addition',
    text: 'Malawi mainly sells raw farm produce, led by tobacco, whose 2026 prices were weak. Selling more kinds of goods, and processing them at home (cooking oil from soya, peanut butter from groundnuts), keeps more of the value and the jobs here.',
    question: 'What is value addition?', options: ['Raising the price only', 'Processing goods before selling them', 'Selling raw crops early'], answer: 1,
    source: WB },
  { id: 'fisp', topic: 'Farming', title: 'The fertiliser subsidy (FISP)',
    text: 'For 2026/27, about 611,000 farmers receive coupons: two 50 kg bags of fertiliser at K20,000 each and 5 kg of maize seed at K10,000, through farmer organisations. Participants must also make Mbeya organic manure. Subsidies raise harvests but cost a great deal; people debate how much should go to them and how much to irrigation, research and roads.',
    question: 'What must FISP participants also make?', options: ['Mbeya organic manure', 'Bricks', 'Charcoal'], answer: 0,
    source: ['Nation Online: FISP reforms', 'https://mwnation.com/govt-unveils-fisp-reforms/'] },
  { id: 'food', topic: 'Farming', title: 'The lean season',
    text: 'Most farming depends on rain. A poor season in 2024/25 left millions short of food; the 2026 harvest was better, about 3.3 million tonnes of maize, yet crisis-level hunger was still forecast for many in early 2027. Irrigation, soil care, storage and more than one crop spread the risk.',
    question: 'When is the lean season?', options: ['January to March', 'June to August', 'September to October'], answer: 0,
    source: ['FEWS NET food security outlook', 'https://fews.net/southern-africa/malawi/food-security-outlook/june-2026'] },
  { id: 'soil', topic: 'Solutions', title: 'Trees and legumes feed the soil',
    text: 'Field research in southern Africa found that nitrogen-fixing trees and legumes can raise maize harvests substantially where no fertiliser is used, and work well together with smaller amounts of fertiliser. They take labour and patience.',
    question: 'What do legumes add to soil?', options: ['Salt', 'Nitrogen', 'Sand'], answer: 1,
    source: ['FAO: agroforestry and conservation agriculture review', 'https://www.fao.org/4/ar715e/ar715e.pdf'] },
  { id: 'markets', topic: 'Solutions', title: 'Money plus know-how',
    text: 'A four-year trial with soya and groundnut farmers in Malawi found that cash or inputs together with intensive advice did more than either alone, and the gains lasted. Separately, evaluations of the Social Cash Transfer Programme found poorer households ate better and bought tools and animals.',
    question: 'What worked best in the trial?', options: ['Advice alone', 'Money and advice together', 'Neither'], answer: 1,
    source: ['IFPRI: tackling multiple constraints', 'https://www.ifpri.org/blog/the-case-for-tackling-multiple-constraints-for-smallholder-farmers-evidence-from-malawi/'] },
  { id: 'forest', topic: 'Solutions', title: 'Saving the trees',
    text: 'Most households cook with firewood or charcoal. Losing forest dries up streams and washes away soil, which also silts the rivers that power hydro-electricity. Woodlots, efficient stoves and wider access to electricity all reduce the pressure.',
    question: 'Which saves firewood?', options: ['Three-stone fire', 'Clay cookstove', 'Burning bricks'], answer: 1,
    source: ['FAO: agroforestry and conservation agriculture review', 'https://www.fao.org/4/ar715e/ar715e.pdf'] },
  { id: 'services', topic: 'Government', title: 'Your voice',
    text: 'You can attend VDC meetings, speak to your village head, ward councillor or MP, vote at 18, and ask your council how money was spent. Public services work better when people keep asking questions.',
    question: 'What can a citizen do about a stalled project?', options: ['Nothing', 'Ask the VDC and council about it', 'Take the materials home'], answer: 1,
    source: ['Africa Brief: CDF rollout and delays', 'https://africabrief.substack.com/p/malawi-government-defends-reformed'] },
];

export function answerLesson(state, id, choice, log) {
  const lesson = LESSONS.find((l) => l.id === id);
  if (!lesson) return { ok: false, reason: 'Unknown lesson' };
  if (choice !== lesson.answer) return { ok: false, reason: 'Not quite. Read the card again and retry' };
  if (!state.lessons.includes(id)) {
    state.lessons.push(id);
    state.money += 100000;
    log(state, `Lesson learned: ${lesson.title} (+MK 100,000)`, 'good', 'star');
  }
  return { ok: true };
}
