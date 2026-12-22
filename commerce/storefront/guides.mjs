// Guide text for the shop. build.mjs turns this into pages.
// [n] in the text links to source n of the same guide. Every claim with a number needs a source someone has read.
export const checked = '2026-12-21';

// What each maker says on its own site. Read on the checked date. Never add a line from memory.
export const makers = [
  {name:'4-Legger', makes:'Dog shampoo', guides:['health-wellness'], type:'Made here, ingredients from abroad',
    says:'All of its products are manufactured in the United States, with ingredients sourced from around the world.',
    gap:'Which countries the ingredients come from.', url:'https://www.4-legger.com/pages/frequently-asked-questions-about-organic-dog-shampoo'},
  {name:'Barker Beds', makes:'Dog beds (formerly Big Barker)', guides:['beds-comfort'], type:'Made here, materials not stated',
    says:'Every Barker Bed is made in the USA in its Ohio workshop.',
    gap:'Where the foam and cover fabric come from.', url:'https://bigbarker.com/pages/frequently-asked-questions'},
  {name:'Coastal Pet', makes:'Collars, leashes and harnesses', guides:['collars-harnesses'], type:'Some products only',
    says:'Many of its items are made in America, including Circle T leather and Lazer Brite reflective gear. It makes collars, leashes and harnesses in Alliance, Ohio.',
    gap:'Which other items are imported, and where materials come from. The article is from 2021, so check the exact item.', url:'https://www.coastalpet.com/blog/made-in-america/'},
  {name:'Fromm', makes:'Dry, wet and frozen food, treats', guides:['food-nutrition','healthy-treats-chews'], type:'Made here, ingredients not stated',
    says:'All of its dog and cat food comes from its own Wisconsin plants in Mequon, Columbus and Eden.',
    gap:'Where the ingredients come from.', url:'https://frommfamily.com/faq/where-is-fromm-made'},
  {name:'Full Moon', makes:'Treats and food', guides:['food-nutrition','healthy-treats-chews'], type:'Ingredients from here',
    says:'All ingredients are sourced in the USA, and its dog food and treats are made in USDA-inspected kitchens.',
    gap:'Which city or state the kitchens are in.', url:'https://www.fullmoonpet.com/pages/full-moon-pet-faq'},
  {name:'GUNNER', makes:'Travel kennels', guides:['crates-kennels','travel-safety'], type:'Made here, materials not stated',
    says:'Its G1 kennel is made in America.',
    gap:'Where the parts come from, and whether the claim covers its other products.', url:'https://gunner.com/products/g1-kennel-gunmetal'},
  {name:'LupinePet', makes:'Collars, leashes and harnesses', guides:['collars-harnesses'], type:'Made here, materials not stated',
    says:'Its collars and gear have been made by hand in Conway, New Hampshire since 1991.',
    gap:'Where the webbing and buckles come from.', url:'https://www.lupinepet.com/pages/about'},
  {name:'Ruff Dawg', makes:'Rubber dog toys', guides:['toys-enrichment'], type:'Made here, materials not stated',
    says:'Every toy is designed, made and packaged at its plant in Worcester, Massachusetts.',
    gap:'Where the rubber comes from.', url:'https://ruffdawg.com/did-you-know/dog-toys-made-in-usa/'},
  {name:'Tick Key', makes:'Tick removal tool', guides:['flea-tick','outdoor-adventure'], type:'Made here, materials not stated',
    says:'The Original TickKey is made in Connecticut.',
    gap:'Where the aluminum comes from.', url:'https://tickkey.com/about/'},
  {name:'West Paw', makes:'Zogoflex and Rowdies toys', guides:['toys-enrichment'], type:'Some products only',
    says:'All Zogoflex and Rowdies durable plush dog toys are made in the USA.',
    gap:'Where its other products are made. The statement names only those two lines.', url:'https://www.westpaw.com/pages/international-marketing-tools'},
];

const ftc = ['FTC: Complying with the Made in USA Standard','https://www.ftc.gov/business-guidance/resources/complying-made-usa-standard'];
const akcFit = ['American Kennel Club: Measuring your dog for gear','https://www.akc.org/expert-advice/lifestyle/measure-dog-gear/'];
const akcHarness = ['American Kennel Club: Choosing the right dog harness','https://www.akc.org/expert-advice/training/choosing-the-right-dog-harness/'];
const avmaCar = ['American Veterinary Medical Association: Pet safety in vehicles','https://www.avma.org/resources-tools/pet-owners/petcare/pets-vehicles'];
const avmaAid = ['American Veterinary Medical Association: Pet first aid brochure (PDF)','https://ebusiness.avma.org/files/ProductDownloads/mcm-client-brochures-pet-first-aid-2025.pdf'];
const heat = ['Cornell Riney Canine Health Center: Summer heat safety tips','https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/health-info/summer-heat-safety-tips-dogs'];
const tooth = ['Cornell Riney Canine Health Center: Risks of a fractured tooth','https://www.vet.cornell.edu/departments/riney-canine-health-center/canine-health-information/risks-fractured-tooth'];
const crate = ['Cornell Riney Canine Health Center: Dog crates','https://www.vet.cornell.edu/departments/riney-canine-health-center/canine-health-information/dog-crates-when-use-them-and-how-pick-one'];
const wsavaTreats = ['World Small Animal Veterinary Association: Feeding treats to your dog (PDF)','https://wsava.org/wp-content/uploads/2025/11/WSAVA_GuidetoTreats_Dogs_251107.pdf'];
const vohc = ['Veterinary Oral Health Council','https://www.vohc.org/'];
const label = ['AAFCO: Reading pet food labels','https://www.aafco.org/consumers/understanding-pet-food/reading-labels/'];
const cdcPets = ['CDC: Preventing ticks on pets','https://www.cdc.gov/ticks/prevention/preventing-ticks-on-pets.html'];
const cdcBite = ['CDC: What to do after a tick bite','https://www.cdc.gov/ticks/after-a-tick-bite/index.html'];
const tamu = ['Texas A&M Veterinary Medicine: Pet toy dangers','https://vetmed.tamu.edu/news/pet-talk/pet-toy-dangers/'];
const poison = ['ASPCA Animal Poison Control','https://www.aspca.org/pet-care/animal-poison-control'];
const poison2 = ['Pet Poison Helpline','https://www.petpoisonhelpline.com/'];

// WSAVA treat table: 10% of 1.2 x 70 x kg^0.75. Matches its printed values at 2, 4, 6 and 45 kg.
export const treatLimit = pounds => Math.round(0.1 * 1.2 * 70 * (pounds / 2.20462) ** 0.75);

export const guides = [
{slug:'food-nutrition', name:'Food & Nutrition', title:'How to choose dog food: read the label like a pro',
 desc:'Find the one label line that matters most, compare calories, ask the maker four good questions and switch foods without an upset stomach.',
 quick:['Find the nutritional adequacy statement first. It is small print on the back or side.','Match it to your dog’s life stage: growth, adult maintenance or all life stages.','Switch over 5 to 7 days.'],
 body:`<h2>Start with one sentence on the bag</h2>
<p>Skip the front. Turn the bag over and find the nutritional adequacy statement. “Complete” means the food has every required nutrient. “Balanced” means they are in the right ratios.[1] The same line names the life stage the food is for: growth, maintenance, gestation and lactation, or all life stages.[1]</p>
<p>If the label says the food is for intermittent or supplemental feeding only, it is not a full diet.[2]</p>
<h2>What the other label parts tell you</h2>
<div class="scroll"><table><thead><tr><th>Label part</th><th>What it tells you</th><th>What it does not</th></tr></thead><tbody>
<tr><td>Ingredient list</td><td>Ingredients in order of weight.[1]</td><td>Quality, or where each one came from</td></tr>
<tr><td>Guaranteed analysis</td><td>Minimum protein and fat, maximum fiber and moisture.[1]</td><td>Exact amounts</td></tr>
<tr><td>Calorie content</td><td>Calories per kilogram and per cup or can.[1]</td><td>How much your own dog needs</td></tr>
<tr><td>“Natural”</td><td>A term AAFCO defines by source and processing.[3]</td><td>That the food is healthier</td></tr>
<tr><td>“Premium” or “holistic”</td><td>Very little. Vets’ groups call these unregulated terms.[4]</td><td>Anything about nutrition</td></tr></tbody></table></div>
<h2>Four questions to ask the maker</h2>
<p>The World Small Animal Veterinary Association suggests asking these. If a company cannot or will not answer, be careful.[4]</p>
<ol><li>Do you employ a qualified nutritionist? What is their name and training?</li><li>Who writes the recipe?</li><li>How do you check ingredients and finished food?</li><li>What nutrition research have you done, and is it published?</li></ol>
<h2>Compare cost the fair way</h2>
<p>A cheaper bag can cost more per day if it has fewer calories. Work out the cost for each 1,000 calories:</p>
<p class="formula">Price ÷ (cups in the bag × calories per cup) × 1,000</p>
<h2>Switch slowly</h2>
<p>A sudden change can cause vomiting, diarrhea or a poor appetite.[5] The American Kennel Club suggests this plan:[5]</p>
<div class="scroll"><table><thead><tr><th>Day</th><th>New food</th><th>Old food</th></tr></thead><tbody><tr><td>1</td><td>25%</td><td>75%</td></tr><tr><td>3</td><td>50%</td><td>50%</td></tr><tr><td>5</td><td>75%</td><td>25%</td></tr><tr><td>7</td><td>100%</td><td>None</td></tr></tbody></table></div>
<p>Slow down if your dog’s stomach is upset, and call your vet if it does not settle.</p>
<h2>Keep the bag</h2>
<p>The lot number is on the package. If something seems wrong, you will need it to report the food to the FDA.[6]</p>`,
 faq:[['Is US-made food safer?','Not by itself. Where a food is made is one fact. Nutrition, testing and recall history are separate questions. A US plant can also use ingredients from other countries.'],['How much should I feed?','Start with the feeding directions, then adjust with your vet if your dog gains or loses weight.']],
 sources:[label,['AAFCO: Selecting the right pet food','https://www.aafco.org/consumers/understanding-pet-food/selecting-the-right-pet-food/'],['AAFCO: “Natural” pet food','https://www.aafco.org/consumers/understanding-pet-food/natural/'],['World Small Animal Veterinary Association: Selecting a pet food (PDF)','https://wsava.org/wp-content/uploads/2021/04/Selecting-a-pet-food-for-your-pet-updated-2021_WSAVA-Global-Nutrition-Toolkit.pdf'],['American Kennel Club: How to switch dog foods','https://www.akc.org/expert-advice/nutrition/right-way-switch-dog-foods/'],['FDA: How to report a pet food complaint','https://www.fda.gov/animal-veterinary/report-problem/how-report-pet-food-complaint']]},

{slug:'healthy-treats-chews', name:'Healthy Treats & Chews', title:'Dog treats and chews: how many, how hard, how safe',
 desc:'A treat calorie limit by dog weight, the thumbnail test for hard chews and a list of treats to skip.',
 quick:['Keep treats to 10% of the day’s calories or less.','Press a chew with your thumbnail. No dent means it is too hard.','Stay with your dog while they chew.'],
 body:`<h2>Your dog’s daily treat limit</h2>
<p>Vets’ groups say treats should be no more than 10% of a dog’s daily calories.[1] This table uses the same math as the World Small Animal Veterinary Association’s chart, turned into pounds. It is for a healthy adult dog at a good weight.</p>
<!--treat-table-->
<p>These are estimates. A dog’s real needs can be as much as 50% away from the formula,[2] so ask your vet for your dog’s number.</p>
<h2>How fast it adds up</h2>
<div class="scroll"><table><thead><tr><th>Treat</th><th>Calories[1]</th></tr></thead><tbody><tr><td>Cooked chicken breast, 1 oz</td><td>47</td></tr><tr><td>Peanut butter, 1 tablespoon</td><td>81</td></tr><tr><td>Dried pig’s ear, 2 oz</td><td>242</td></tr></tbody></table></div>
<h2>The thumbnail test</h2>
<p>Press your thumbnail into the chew. It should leave a dent.[3] If it does not, the chew can break a tooth. Cornell’s vets say to avoid antlers, hooves and bones.[3]</p>
<h2>Skip these</h2>
<ul><li>Cooked or raw bones[1]</li><li>Antlers and hooves[1]</li><li>Chocolate, grapes, raisins, onions, garlic and macadamia nuts[1]</li><li>Anything with xylitol. Check peanut butter labels every time.[4]</li></ul>
<p>Xylitol can drop a dog’s blood sugar within 10 to 60 minutes. Call your vet or a poison line right away.[4]</p>
<h2>Picking a dental chew</h2>
<p>Look for the Veterinary Oral Health Council seal. The council does not run the tests. It reviews test data against its own standard for plaque or tartar.[5] Buy the size made for your dog’s weight.[5]</p>`,
 faq:[['Do training treats count?','Yes. Break them into tiny pieces, or use part of your dog’s own kibble.'],['Is rawhide safe?','Cornell says it is safe for some dogs but always needs supervision. Ask your vet about your own dog.']],
 sources:[wsavaTreats,['Pet Nutrition Alliance: Calculating calories (PDF)','https://petnutritionalliance.org/wp-content/uploads/2023/03/MER.RER_.PNA_.pdf'],tooth,['FDA: Xylitol is dangerous for dogs','https://www.fda.gov/consumers/consumer-updates/paws-xylitol-its-dangerous-dogs'],vohc]},

{slug:'toys-enrichment', name:'Toys & Enrichment', title:'Safe dog toys: size, hardness and when to throw one out',
 desc:'Match a toy to how your dog plays, avoid the choking sizes and know which damage means it goes in the trash.',
 quick:['The toy must be too big to swallow or lodge in the throat.','Match it to how your dog plays, not to the breed on the box.','Throw it out when pieces come off.'],
 body:`<h2>Match the toy to the play</h2>
<div class="scroll"><table><thead><tr><th>Your dog likes to</th><th>Look for</th><th>Watch for</th></tr></thead><tbody>
<tr><td>Tear toys apart</td><td>Durable rubber. Skip plush and squeakers.[1]</td><td>Chunks coming loose</td></tr>
<tr><td>Carry and cuddle</td><td>Plush, big enough not to swallow[2]</td><td>Open seams, loose eyes, stuffing</td></tr>
<tr><td>Tug</td><td>A long toy that keeps teeth away from hands</td><td>Shredding rope. Strands can be swallowed.[1]</td></tr>
<tr><td>Solve problems</td><td>Puzzle toys with no parts that break off[1]</td><td>Frustration. Start easy.</td></tr>
<tr><td>Fetch</td><td>Something too large for the back of the mouth</td><td>Balls that fit deep in the throat[3]</td></tr></tbody></table></div>
<h2>Take ball size seriously</h2>
<p>The Center for Pet Safety has had multiple reports of dogs choking on ball toys that owners could not pull out. Most were large dogs. It says solid, heavy, smooth rubber balls carry the most risk, and that the common 2.5 inch size can be a hazard for many dogs.[3]</p>
<p>“Medium” and “XL” are not standard sizes. Go by inches, and compare the toy to your dog’s mouth.</p>
<h2>Too hard is a problem too</h2>
<p>Very hard chews can damage teeth.[1] Try the thumbnail test: you should be able to leave a dent.[4] Softer rubber is often a better pick for puppies, seniors and dogs with dental trouble.[1]</p>
<h2>A two-minute weekly check</h2>
<ul><li>Bend and pull it. Are there cracks or loose bits?</li><li>Look at seams, eyes and squeakers.</li><li>Count the pieces. If one is missing, call your vet.</li><li>Rotate toys each week so old ones feel new.[2]</li></ul>`,
 faq:[['Is any toy indestructible?','No. Treat that word as marketing. Watch your dog with any new toy.'],['Are tennis balls okay?','They do not hold up to chewing. Throw away any ball your dog has chewed through, because the pieces are a choking hazard.']],
 sources:[tamu,['Humane World for Animals: Picking safe dog toys','https://www.humaneworld.org/en/resources/dog-toys-how-pick-best-and-safest'],['Center for Pet Safety: Warning on ball toys','https://centerforpetsafety.org/warning-ball-toys-for-dogs/'],tooth]},

{slug:'collars-harnesses', name:'Collars & Harnesses', title:'Dog collar or harness? How to choose, measure and check the fit',
 desc:'Measure your dog in two minutes, pick the right harness style and run a five-step fit check before the first walk.',
 quick:['Measure neck and chest with your dog standing.','You should be able to slide two fingers under a collar.','Between sizes? Go larger, then adjust.'],
 body:`<h2>Collar or harness?</h2>
<p>Many dogs do well with both: a collar for ID tags and a harness for the leash. A harness spreads pressure over the chest and shoulders instead of the neck.[1]</p>
<div class="scroll"><table><thead><tr><th>Your dog</th><th>Good place to start</th><th>Why</th></tr></thead><tbody>
<tr><td>Walks calmly</td><td>Flat collar or back-clip harness</td><td>Simple. Back clips suit trained dogs.[1]</td></tr>
<tr><td>Pulls</td><td>Front-clip harness, plus training</td><td>The front clip helps turn a pulling dog.[1]</td></tr>
<tr><td>Neck pain, breathing or heart trouble</td><td>Harness. Ask your vet.</td><td>Less pressure on the neck[1]</td></tr>
<tr><td>Pug, bulldog or other thick neck</td><td>Harness</td><td>The neck is nearly as wide as the head, so collars slip off.[1]</td></tr>
<tr><td>Hates things over the head</td><td>Step-in harness</td><td>Nothing goes over the head or ears.[1]</td></tr></tbody></table></div>
<h2>How to measure</h2>
<p>Use a soft tape with your dog standing. No tape? Use a string, mark it, then hold it to a ruler.[2]</p>
<ol><li><strong>Neck:</strong> go around where the collar sits.[2]</li><li><strong>Chest:</strong> go around the widest part of the ribs, just behind the front legs.[2]</li><li>Keep two fingers between the tape and your dog.[2]</li><li>Check the maker’s own size chart. Sizes differ by brand.[2]</li></ol>
<p>Do not buy by weight or breed alone. Two dogs of the same weight can have very different chests.</p>
<h2>The five-step fit check</h2>
<ol><li>Slide two fingers under the straps. It should feel snug, not loose.[1]</li><li>Walk your dog around the room. Look for a short or odd stride.</li><li>Pull gently from a few directions.[1]</li><li>Back your dog up. The harness should not slide over the head.[1]</li><li>Take it off and look for rubbed fur, mostly behind the front legs.</li></ol>
<p>Check again after grooming, a weight change or a growth spurt.[1]</p>
<h2>Materials</h2>
<div class="scroll"><table><thead><tr><th>Material</th><th>Good</th><th>Not so good[1]</th></tr></thead><tbody><tr><td>Nylon</td><td>Tough</td><td>Holds heat</td></tr><tr><td>Leather</td><td>Lasts for years</td><td>Needs care</td></tr><tr><td>Mesh</td><td>Lets air through</td><td>Wears out sooner, can chafe</td></tr><tr><td>Neoprene</td><td>Good for swimmers</td><td>Can hold heat</td></tr></tbody></table></div>
<h2>Two safety notes</h2>
<ul><li>Take the collar off in the crate. It can catch on the bars.[3]</li><li>A walking harness is not a car harness.[4] See our <a href="/guides/travel-safety/">travel safety guide</a>.</li></ul>`,
 faq:[['Will a harness stop pulling?','It can help you manage it. Reward-based training is what changes the habit.'],['When should I replace a collar?','When stitching frays, a buckle cracks or slips, or the leash ring bends.']],
 sources:[akcHarness,akcFit,['American Kennel Club: Crate training step by step','https://www.akc.org/expert-advice/training/crate-training-step-by-step/'],avmaCar]},

{slug:'flea-tick', name:'Flea & Tick', title:'Flea and tick products: read the label, then ask your vet',
 desc:'Tell an EPA product from an FDA one, avoid the mistakes that hurt pets and remove a tick the way the CDC says.',
 quick:['Look for an EPA number or an FDA approval number on the pack.','Match the species and weight exactly. Never put a dog product on a cat.','Check your dog for ticks every day they go outside.'],
 body:`<h2>Find the number on the package</h2>
<p>Real flea and tick products carry one of these. If you see neither, ask your vet before you buy.[1]</p>
<div class="scroll"><table><thead><tr><th>On the label</th><th>Who checks it</th><th>Often used for[2]</th></tr></thead><tbody><tr><td>EPA registration number</td><td>Environmental Protection Agency</td><td>Products that stay on the skin</td></tr><tr><td>NADA or ANADA number</td><td>Food and Drug Administration</td><td>Products absorbed into the blood</td></tr></tbody></table></div>
<h2>Before you use any product</h2>
<ul><li>Read the whole label first.[1]</li><li>Check the weight range. A dose for a bigger dog can hurt a smaller one.[1]</li><li>Do not use it on a puppy unless the label allows that age or size.[3]</li><li>Tell your vet about any medicine your dog takes.[1]</li><li>Never use a dog product on a cat.[1]</li><li>Keep the package in case of a reaction.[3]</li></ul>
<p>“Natural” does not mean safe or that it works. Hold it to the same rules.</p>
<h2>Where ticks hide</h2>
<p>Check in and around the ears, around the eyelids, under the collar, under the front legs, between the toes, between the back legs and around the tail.[4]</p>
<h2>How to remove a tick</h2>
<ol><li>Use fine-tipped tweezers. Hold the tick as close to the skin as you can.[5]</li><li>Pull up with steady, even pressure. Do not twist or jerk.[5]</li><li>Clean the bite and your hands.[5]</li><li>Do not crush the tick with your fingers. Seal it in tape or a container, flush it, or put it in alcohol.[5]</li></ol>
<p>Do not use petroleum jelly, heat or nail polish.[5] The CDC wrote these steps for people. Ask your vet if a tick is hard to reach on your dog.</p>
<p>Signs of illness can take 7 to 21 days or longer to show.[4] Call your vet if your dog’s mood or appetite changes.</p>
<h2>If your dog reacts to a product</h2>
<p>Wash it off with mild soap and lots of water, take off any flea collar, and call your vet. You can also call the National Pesticide Information Center at <a href="tel:+18008587378">1-800-858-7378</a>.[3]</p>`,
 faq:[['Can I use two products at once?','Only if your vet says so. Some preventives and medicines interfere with each other.'],['Does ROVAH recommend a product?','No. The right choice depends on your dog’s age, weight, health and where you live. That is a job for your vet.']],
 sources:[['American Veterinary Medical Association: Safe use of flea and tick products','https://www.avma.org/resources-tools/pet-owners/petcare/safe-use-flea-and-tick-preventive-products'],['EPA: Regulation of flea and tick products','https://www.epa.gov/pets/epas-regulation-flea-and-tick-products'],['EPA: Controlling fleas and ticks on your pet','https://www.epa.gov/pets/controlling-fleas-and-ticks-your-pet'],cdcPets,cdcBite]},

{slug:'beds-comfort', name:'Beds & Comfort', title:'What size dog bed? Measure once, buy once',
 desc:'Measure your dog the easy way, match the bed to how they sleep and ask the right questions about foam and covers.',
 quick:['Measure your dog asleep and stretched out.','Match the shape to how they sleep: curled, sprawled or leaning.','Buy a cover you can take off and wash.'],
 body:`<h2>Measure the sleeping dog</h2>
<ol><li>Wait until your dog is lying stretched out.</li><li>Measure from the nose to the base of the tail. Leave out the tail.</li><li>Measure across, from the back to the tips of the paws.</li><li>Add a few inches to each number. Compare it to the inside sleeping space, not the outside of the bed.</li></ol>
<p>Raised sides take up room. A 40 inch bolster bed has much less than 40 inches to lie on.</p>
<h2>Match the bed to the sleeper</h2>
<div class="scroll"><table><thead><tr><th>How they sleep</th><th>Shape to try</th><th>Check</th></tr></thead><tbody><tr><td>Curled up</td><td>Round or bolster</td><td>Room to turn inside the sides</td></tr><tr><td>Sprawled out</td><td>Flat mat or mattress</td><td>Full body length</td></tr><tr><td>Head on something</td><td>Bed with one raised side</td><td>A side firm enough to hold up</td></tr><tr><td>Runs hot</td><td>Raised cot</td><td>Steady legs that do not slip</td></tr><tr><td>Older or stiff</td><td>Thick, firm foam with a low front</td><td>No step over a tall edge</td></tr></tbody></table></div>
<h2>Test the foam by hand</h2>
<p>Press down hard with your palm where your dog’s hip or elbow would be. If you feel the floor, so will your dog. “Orthopedic” on a tag is not proof of anything, so ask how thick and how firm the foam is.</p>
<p>If your dog is slow to get up, see your vet. A bed can add comfort, but it does not treat pain.</p>
<h2>If your dog chews</h2>
<p>Stuffing can block a dog’s gut, and even a small amount can matter for a small dog.[1] Pick a tough cover with a hidden zipper, and take the bed away if it is torn.</p>
<h2>Ask the maker</h2>
<ul><li>Can the cover be washed, and can I buy a new one?</li><li>How long is the foam covered by the warranty?</li><li>Where are the foam, the fabric and the finished bed made? Those can be three different answers.</li></ul>`,
 faq:[['Can I put a big bed in a crate?','Measure the crate floor first. The mat should lie flat with no bunched edges.'],['How often should I wash it?','Follow the care label, and wash it any time it is dirty or smells.']],
 sources:[tamu]},

{slug:'crates-kennels', name:'Crates & Kennels', title:'What size dog crate? How to measure and choose',
 desc:'The stand, turn and lie down rule, wire vs plastic vs fabric, puppy dividers and a calm way to start crate training.',
 quick:['Your dog should stand without ducking, turn around and lie down.','For a puppy, buy the adult size and use a divider.','Take the collar off before your dog goes in.'],
 body:`<h2>Get the size right</h2>
<p>Your dog should be able to stand without ducking, turn around and lie down in comfort.[1]</p>
<ol><li>Measure from the nose to the base of the tail.</li><li>Measure from the floor to the top of the head, or the ears if they stand up.</li><li>Compare both to the crate’s <em>inside</em> size and add a little room.</li></ol>
<p>For a puppy, buy the crate that will fit the grown dog. Use a divider to make it smaller during house training.[1]</p>
<h2>Which type?</h2>
<div class="scroll"><table><thead><tr><th>Type</th><th>Good for</th><th>Watch for[1]</th></tr></thead><tbody><tr><td>Wire</td><td>Home use. Folds flat.</td><td>Open sides. Cover part of it to make a den.</td></tr><tr><td>Plastic</td><td>Dogs who like solid walls</td><td>Bulky to store</td></tr><tr><td>Fabric or mesh</td><td>Short trips with small dogs</td><td>Chewers and puppies can wreck it</td></tr></tbody></table></div>
<p>A home crate is not a crash-tested crate. For the car, read our <a href="/guides/travel-safety/">travel safety guide</a>.</p>
<h2>Start training slowly</h2>
<ol><li>Leave the door open. Let your dog explore.</li><li>Feed meals near the door, then a little farther in each time.[2]</li><li>Close the door an inch or two, then open it again.[2]</li><li>Build up from a few seconds.[2]</li></ol>
<p>Never force your dog in, and never use the crate to punish.[2] It can take a day or it can take months.[2]</p>
<h2>How long is too long?</h2>
<p>No longer than your dog can hold their bladder, and not all day, every day.[2] Dogs need breaks to go out, play and move.[1]</p>
<h2>When a crate is the wrong tool</h2>
<p>If your dog keeps barking, panting, drooling or trying to get out, stop.[1] That can be separation anxiety. Talk to your vet or a trainer.[2] A pen or a sitter may suit your dog better.[1]</p>`,
 faq:[['Should I leave a collar on in the crate?','No. The American Kennel Club warns that a collar can get stuck in the bars.'],['Is a bigger crate kinder?','Not during house training. Once your dog is trained, extra room is fine.']],
 sources:[crate,['American Kennel Club: Crate training step by step','https://www.akc.org/expert-advice/training/crate-training-step-by-step/']]},

{slug:'vitamins-supplements', name:'Vitamins & Supplements', title:'Does your dog need supplements? What to know first',
 desc:'Why most healthy dogs do not need them, what the quality seal means and does not mean, and what to ask your vet.',
 quick:['A healthy dog on a complete diet usually does not need extras.','A label or a seal is not proof that a product works.','Ask your vet first, every time.'],
 body:`<h2>Most dogs do not need them</h2>
<p>Healthy dogs who eat a complete and balanced food generally do not need supplements.[1] More is not better. Too much vitamin D or selenium can be toxic, and extra fat can add weight.[1]</p>
<h2>Who checks them?</h2>
<p>The 1994 law that covers human supplements does not cover animals. The FDA treats these products as either animal food or animal drugs, based on what they are meant to do.[2] So be wary of a chew that says it treats or cures a disease.</p>
<h2>What the NASC seal means</h2>
<p>The National Animal Supplement Council is an industry group. To show its Quality Seal, a member must pass an outside audit, keep written quality steps, track bad reactions, follow label rules and have products picked at random for lab testing.[3]</p>
<div class="scroll"><table><thead><tr><th>The seal tells you</th><th>The seal does not tell you</th></tr></thead><tbody><tr><td>The maker follows set quality steps</td><td>That the product will help your dog</td></tr><tr><td>Label claims get spot checks</td><td>That the government approved it</td></tr></tbody></table></div>
<h2>Read the label for these</h2>
<ul><li>The exact amount of each active ingredient, per chew or scoop</li><li>A dose by weight</li><li>A lot number and a best-by date</li><li>A phone number for the maker</li></ul>
<p>“Proprietary blend” with no amounts? You cannot compare it, and neither can your vet.</p>
<h2>Take these questions to your vet</h2>
<ol><li>What problem are we trying to fix?</li><li>Is there good evidence for this ingredient in dogs?</li><li>Will it clash with my dog’s food or medicine?</li><li>What should change, and by when? If nothing does, when do we stop?</li></ol>`,
 faq:[['Can I give my own vitamins to my dog?','No, not without your vet. Some human products are unsafe for dogs, and some contain xylitol.'],['Are US-made supplements better?','Where it is made and whether it works are two separate questions. Ask about both.']],
 sources:[['AAFCO: Pet supplements','https://www.aafco.org/consumers/understanding-pet-food/supplements/'],['FDA notice, Federal Register, April 22, 1996','https://www.govinfo.gov/content/pkg/FR-1996-04-22/html/96-9780.htm'],['National Animal Supplement Council: Quality Seal','https://www.nasc.cc/nasc-seal/']]},

{slug:'travel-safety', name:'Travel Safety', title:'Car safety for dogs: what “crash tested” really means',
 desc:'How to check a crash-test claim, where to put the crate and how fast a parked car heats up.',
 quick:['“Crash tested” alone means little. Ask who tested it and if it passed.','Use a harness, crate or carrier on every ride.','Never leave your dog in a parked car.'],
 body:`<h2>“Crash tested” is not “passed”</h2>
<p>A maker can test a product, watch it fail and still print “crash tested” on the box. In a 2015 study, 25 of 29 travel crates failed in some way. The Center for Pet Safety’s head said then that the US had no performance standard for pet crates or carriers.[1]</p>
<p>The Center now runs its own voluntary program. It says it does not take money from pet product makers, and it lists the harnesses, carriers and crates that meet its standard.[2] <a href="https://centerforpetsafety.org/cps-certified/" rel="noopener">See the certified list</a>.</p>
<h2>Three questions for any car product</h2>
<ol><li>Who did the test? An outside lab is better than the maker.</li><li>Was it this exact model, in this size?</li><li>What weight of dog was used, and did it pass?</li></ol>
<h2>Which restraint?</h2>
<div class="scroll"><table><thead><tr><th>Type</th><th>Look for</th></tr></thead><tbody><tr><td>Car harness</td><td>A crash-tested one that works with your seat belt and keeps your dog sitting up. A walking harness is different.[3]</td></tr><tr><td>Crate or carrier</td><td>Room to stand, turn and lie down. Set it near the center of the car and tie it down.[3]</td></tr><tr><td>Truck bed</td><td>Only a secured, ventilated kennel. Never loose or on a tether.[3]</td></tr></tbody></table></div>
<p>Use strength-rated straps to hold a crate, not stretchy bungee cords.[1] A loose dog can be crushed by an airbag or thrown from the car.[3]</p>
<h2>How fast a parked car heats up</h2>
<div class="scroll"><table><thead><tr><th>Time parked</th><th>Hotter than outside by[3]</th><th>On a 70°F day</th></tr></thead><tbody><tr><td>10 minutes</td><td>19°F</td><td>89°F</td></tr><tr><td>20 minutes</td><td>29°F</td><td>99°F</td></tr><tr><td>30 minutes</td><td>34°F</td><td>104°F</td></tr><tr><td>60 minutes</td><td>43°F</td><td>113°F</td></tr></tbody></table></div>
<p>Shade does not fix it, and neither do cracked windows.[3] If you cannot take your dog inside, leave them at home.</p>
<h2>Pack for the ride</h2>
<ul><li>Water and a bowl</li><li>Leash, ID tags and a recent photo</li><li>Vaccine records and any medicine</li><li>Waste bags and a towel</li><li>Your vet’s number and one for a clinic where you are going</li></ul>`,
 faq:[['Can my dog ride up front?','The back is the better choice. Airbags are made for people, and the AVMA warns they can crush a loose pet.'],['Can I use a seat belt clip on a collar?','No. In a hard stop the force would go to the neck. Use a harness made for the car.']],
 sources:[['NBC New York: Pets and car safety (2018, updated 2020)','https://www.nbcnewyork.com/clear-the-shelters/pets-and-car-safety-how-to-choose-the-right-restraints/2069634/'],['Center for Pet Safety: Certified products','https://centerforpetsafety.org/cps-certified/'],avmaCar]},

{slug:'outdoor-adventure', name:'Outdoor & Adventure', title:'Hiking with your dog: gear, heat and paw checks',
 desc:'A packing list, the ten-second pavement test, heatstroke signs and how a dog life jacket should fit.',
 quick:['Stand barefoot on the pavement for ten seconds. Too hot for you is too hot for paws.','Turn back at the first sign of heavy panting that will not settle.','Check for ticks when you get home.'],
 body:`<h2>Before you go</h2>
<ul><li>Check the leash rules and whether dogs are allowed.</li><li>Pick a route shorter than you think you need. Your dog cannot tell you they are tired until they are.</li><li>In summer, go early or late. The hottest part of the day is around 3 to 5 p.m.[1]</li><li>Do the pavement test. If you cannot stand on it barefoot for about ten seconds, wait.[1]</li></ul>
<h2>What to pack</h2>
<div class="scroll"><table><thead><tr><th>Item</th><th>Why</th></tr></thead><tbody><tr><td>Water and a folding bowl</td><td>Offer it often, before your dog looks for it</td></tr><tr><td>Leash, collar and ID tags</td><td>Even for a dog who comes when called</td></tr><tr><td>Fine-tipped tweezers or a tick tool</td><td>Remove ticks right away[2]</td></tr><tr><td>Gauze and self-stick wrap</td><td>For a cut paw on the way back to the car</td></tr><tr><td>Reflective or lit gear</td><td>Walks run late</td></tr><tr><td>Waste bags</td><td>Carry it out</td></tr></tbody></table></div>
<h2>Know heatstroke</h2>
<p>Flat-faced, older, overweight and thick-coated dogs are at higher risk.[1]</p>
<div class="scroll"><table><thead><tr><th>Early signs: stop and cool down[1]</th><th>Emergency: go to a vet now[1]</th></tr></thead><tbody><tr><td>Heavy panting, drooling, looking for shade, not wanting to play</td><td>Trouble breathing, vomiting, bloody diarrhea, weakness, confusion, seizure or collapse</td></tr></tbody></table></div>
<p>Move your dog to shade or air conditioning. Put towels wet with room-temperature water around the neck, armpits and groin, and change them every few minutes. Use a fan if you have one. Do not put your dog in a tub of cold water. Call the vet on the way.[3]</p>
<h2>Near water</h2>
<p>A dog life jacket should be snug, with room for two fingers under the straps. Your dog should still be able to swim, sit and lie down. A handle on the back makes it easier to grab them. Try it in shallow water first.[4]</p>
<h2>When you get home</h2>
<ol><li>Check ears, eyelids, collar line, front legs, toes, back legs and tail for ticks.[2]</li><li>Look between the toes for cuts, burrs and burns.</li><li>Rinse off mud and salt.</li><li>Check the harness for rubbed spots and wear.</li></ol>`,
 faq:[['How far can my dog walk?','It depends on age, fitness, weather and ground. Start short and add a little each week. Ask your vet about puppies and older dogs.'],['Does a life jacket replace watching my dog?','No. Stay close. Cold water, currents and tired legs are still a risk.']],
 sources:[heat,cdcPets,avmaAid,['American Kennel Club: Why your dog needs a life jacket','https://www.akc.org/expert-advice/training/why-your-dog-needs-a-dog-life-jacket/']]},

{slug:'health-wellness', name:'Health & Wellness', title:'Dog first aid kit and daily care checklist',
 desc:'What to put in a dog first aid kit, two poison hotlines to save now and what the dental seal means.',
 quick:['Save both poison hotline numbers in your phone today.','Brush teeth every day if you can.','First aid buys time. It does not replace the vet.'],
 body:`<h2>Save these numbers now</h2>
<div class="scroll"><table><thead><tr><th>Who</th><th>Phone</th><th>Cost</th></tr></thead><tbody><tr><td>ASPCA Animal Poison Control[1]</td><td><a href="tel:+18884264435">(888) 426-4435</a>, 24 hours</td><td>A fee may apply</td></tr><tr><td>Pet Poison Helpline[2]</td><td><a href="tel:+18557647661">(855) 764-7661</a>, 24 hours</td><td>$99 per case when we checked</td></tr></tbody></table></div>
<p>Do not make your dog vomit unless a vet or poison line tells you to.[2] Add your own vet and the closest all-night clinic.</p>
<h2>First aid kit</h2>
<p>This short list comes from California’s animal emergency program and is meant for home and car.[3]</p>
<ul class="check"><li>Vaccine records, medicine list and a photo of your dog</li><li>Sterile gauze pads and rolls</li><li>Self-stick bandage that does not stick to fur</li><li>Digital thermometer</li><li>Gloves and blunt-end scissors</li><li>Fine-point tweezers or a tick tool</li><li>Sterile saline to flush wounds</li><li>Syringe or eye dropper</li><li>Small flashlight and a foil blanket</li><li>Dish soap and towels</li></ul>
<p>Ask your vet before you add any medicine. Check dates twice a year.</p>
<h2>If your dog is bleeding</h2>
<p>Press a clean cloth on the spot. Hold for at least three minutes before you look. If blood soaks through, add another cloth on top and go to a vet.[4]</p>
<h2>Teeth</h2>
<p>The Veterinary Oral Health Council calls daily brushing the gold standard.[5] Use pet toothpaste only, because human toothpaste can contain xylitol.[6] For chews, diets and gels, look for the council’s seal. It means the product met a set standard for plaque or tartar when used as directed.[5]</p>
<h2>A two-minute weekly check</h2>
<ul><li>Eyes and ears: redness, smell or discharge</li><li>Mouth: broken teeth, bad breath, sore gums</li><li>Skin and coat: lumps, hot spots, fleas</li><li>Paws and nails: cracks or long nails</li><li>Weight, appetite and energy: any change</li></ul>
<h2>Go to a vet now</h2>
<p>Trouble breathing, collapse, a seizure, heavy bleeding, or if you think your dog ate something harmful. Call ahead so they are ready for you.[4]</p>`,
 faq:[['Can I give my dog human pain medicine?','No, not unless your vet tells you to. Call your vet or a poison line if your dog has eaten any.'],['How often should my dog see a vet?','Ask your own vet. It depends on age and health.']],
 sources:[poison,poison2,['California Department of Food and Agriculture: Pet first aid kit (PDF)','https://www.cdfa.ca.gov/AHFSS/Animal_Health/eprs/docs/cares_pet_first-aid_kit_checklist.pdf'],avmaAid,vohc,['FDA: Xylitol is dangerous for dogs','https://www.fda.gov/consumers/consumer-updates/paws-xylitol-its-dangerous-dogs']]},
];

export const usa = {slug:'made-in-usa', name:'Made in USA', title:'Made in USA dog products: what brands say and what they leave out',
 desc:'What “Made in USA” legally means, how to spot a weak claim, and ten dog brands compared side by side.',
 quick:['A plain “Made in USA” claim should mean all or virtually all of it is from here.','“Designed in” or “ships from” the USA says nothing about where it is made.','Ask two questions: where is it made, and where do the parts come from?'],
 body:`<h2>Ten dog brands, in their own words</h2>
<p>We read each brand’s own page on December 21, 2026. The last column is what most lists leave out: the part the brand’s page did not answer.</p>
<!--makers-->
<p>We have not visited these factories or checked their records. This is what the brands say, not proof that it is true. A brand being here does not mean we recommend it. No brand paid to be listed, and we have no paid links today. If you make one of these products and something is wrong, <a href="/#contact">tell us</a> and we will fix it.</p>
<h2>What the words mean</h2>
<div class="scroll"><table><thead><tr><th>On the package</th><th>What it should mean</th></tr></thead><tbody>
<tr><td>Made in USA</td><td>All or virtually all of it. Final assembly, all major processing and nearly all parts are from the US.[1]</td></tr>
<tr><td>Made in USA with imported parts</td><td>Real work is done here, but some materials are not from here.[1]</td></tr>
<tr><td>Assembled in USA</td><td>The main assembly is done here and is substantial. Simple screwdriver work on foreign parts usually does not count.[1]</td></tr>
<tr><td>Designed in, based in or ships from the USA</td><td>Nothing about where it was made</td></tr></tbody></table></div>
<p>The Federal Trade Commission sets the standard. It does not approve claims before they are used,[1] so a flag on a label is a promise, not a stamp.</p>
<h2>Check a claim in two minutes</h2>
<ol><li>Find the words on the <strong>exact product</strong> page. A line about the company may not cover every item.</li><li>Look for a <strong>place</strong>. A town and state is stronger than a flag.</li><li>Look for the <strong>materials</strong>. Rubber, webbing, foam, buckles, chicken: where are they from?</li><li>Check the <strong>date</strong>. Factories move.</li><li>Still unsure? Send the note below.</li></ol>
<h2>Copy this note to any brand</h2>
<blockquote>Hi, I am thinking about buying [product and size]. Is this exact item made in the United States? Which city? Where do the main materials come from? Is any part imported? Thank you.</blockquote>
<h2>Think a claim is false?</h2>
<p>You can report it to the Federal Trade Commission at <a href="https://reportfraud.ftc.gov/" rel="noopener">ReportFraud.ftc.gov</a> or write to MUSA@ftc.gov.[1]</p>
<h2>How ROVAH uses this</h2>
<p>We will only list a product for sale after we have proof for that exact item. That is why our shelves are still empty. Read our <a href="/#manufacturer-standard">manufacturing standard</a>.</p>`,
 faq:[['Does US-made mean better?','Not always. It tells you where, not how good. Check safety, fit and ingredients too.'],['Why is my favorite brand missing?','We only list a brand when we could read its own statement ourselves. Some sites did not let us, and some had no clear statement. Send us the link.']],
 sources:[ftc]};
