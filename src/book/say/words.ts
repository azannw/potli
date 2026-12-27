// The words Potli knows when a sentence is typed (say.ts): what people in Pakistan buy and pay
// for, who they pay, and how they write it. English, with the names of things as people say
// them: biryani, sabzi, committee.
//
// All in lower case and singular. A name of two words is also found when it is written as one:
// "ice cream" and "icecream". Spelling mistakes are put right in spell.ts, so they are not
// listed here.

export interface Group {
  /** The category: Potli's own name for it first, then what other apps call it. */
  cats: string[];
  /** These words decide on their own. */
  sure: string;
  /** Where it was, or what it was for. Used only when nothing surer is there: "school" in "careem to school". */
  maybe?: string;
}

export const THINGS: Group[] = [
  {
    cats: ['Bank charges', 'Charges', 'Fees'],
    sure: `bank charge, bank fee, card fee, card charge, atm fee, atm charge, sms charge, sms alert, annual fee, service fee, service charge, late fee,
      transfer fee, transfer charge, withdrawal fee, withdrawal charge, processing fee, platform fee, ibft charge, cheque book, bank tax, withholding tax,
      debit card fee, credit card fee, atm card, account maintenance`,
  },
  {
    cats: ['Food', 'Eating out', 'Meals'],
    sure: `food, meal, lunch, dinner, breakfast, brunch, supper, snack, refreshment, iftar, iftari, aftari, sehri, suhoor, nashta, khana, lunch box, tiffin, takeaway,
      buffet, hi tea, high tea, eating out, fast food, junk food, street food, food street, food court,
      tea, chai, chaye, doodh patti, karak, kahwa, qehwa, green tea, coffee, cappuccino, latte, espresso, mocha, hot chocolate, juice, shake, milkshake, milk shake,
      smoothie, lassi, lemonade, lime soda, margarita, soda, cold drink, soft drink, energy drink, drink, pepsi, coke, coca cola, sprite, 7up, seven up, fanta,
      mirinda, mountain dew, dew, sting, red bull, rooh afza, sharbat, coconut water,
      biryani, pulao, fried rice, rice plate, daal chawal, dal chawal, daal roti, karahi, handi, qorma, korma, nihari, haleem, paye, kabab, kebab, tikka, boti,
      sajji, bbq, barbecue, roast, broast, chargha, fried chicken, chicken roast, chicken piece, fish fry, paratha, parathay, roti, chapati, tandoor, tandoori, naan, nan,
      kulcha, shawarma, roll, samosa, samosay, pakora, pakoray, chaat, fruit chaat, dahi bhalla, dahi bhallay, dahi baray, gol gappa, gol gappay, pani puri, bun kabab,
      raita, omelette, omelet, boiled egg, halwa puri, puri, chana, chanay, burger, zinger, pizza, fries, sandwich, wrap, hot dog, nugget, wings, steak, pasta, lasagna,
      macaroni, noodle, ramen, chow mein, manchurian, chinese food, soup, salad, sushi, dumpling, waffle, pancake,
      ice cream, kulfi, falooda, faluda, dessert, cake, pastry, brownie, donut, doughnut, cookie, biscuit, cupcake, chocolate, sweet, mithai, jalebi, gulab jamun, barfi,
      halwa, kheer, custard, rasmalai, chips, crisps, lays, kurkure, slanty, candy, toffee, bubble gum, chewing gum, popcorn, nimko, peanut, corn, treat,
      mess, canteen, cafeteria, tuck shop, dhaba, restaurant, cafe, coffee shop, bakery, bakers, eatery, foodpanda, food panda, cheetay, kfc, mcdonald, mcdonalds,
      macdonald, hardees, subway, domino, pizza hut, papa johns, broadway, cheezious, savour, kolachi, monal, howdy, optp, burger lab, burger king, johnny and jugnu,
      gloria jeans, dunkin, tim hortons, starbucks, butt karahi, student biryani, bundu khan, salt n pepper, kababjees, quetta cafe, quetta hotel, ranchers, nandos, tehzeeb,
      gourmet, shezan, bread and beyond, cakes and bakes, layers bakeshop, chai wala, dine in, dine out, fine dining`,
    maybe: 'party, picnic, guest, get together',
  },
  {
    cats: ['Groceries', 'Grocery', 'Household', 'Food'],
    sure: `grocery, groceries, ration, rashan, kiryana, karyana, general store, supermarket, super market, super store, utility store, departmental store, department store,
      milk, doodh, dudh, yogurt, yoghurt, curd, dahi, egg, anda, anday, bread, double roti, butter, cheese, margarine, jam, honey, atta, flour, wheat, gandum, maida,
      besan, suji, rice, chawal, basmati, daal, dal, lentil, pulse, beans, lobia, chickpea, sugar, cheeni, gur, salt, namak, spice, masala, mirch, haldi, zeera,
      cooking oil, ghee, banaspati, vinegar, ketchup, sauce, mayonnaise, vegetable, veggie, sabzi, sabji, subzi, potato, aloo, onion, pyaz, tomato, tamatar, garlic,
      ginger, adrak, lemon, spinach, palak, bhindi, okra, cauliflower, cabbage, gobi, carrot, gajar, cucumber, kheera, peas, matar, capsicum, karela, radish, coriander,
      dhania, mint, fruit, apple, banana, kela, orange, kinnow, mango, grapes, melon, watermelon, guava, amrood, pomegranate, anar, strawberry, peach, plum, pear, papaya,
      pineapple, dates, khajoor, dry fruit, almond, badam, cashew, pistachio, walnut, meat, gosht, chicken, murghi, beef, mutton, lamb, qeema, keema, mince, fish, prawn, salmon,
      butcher, qasai, tea bag, tea pack, tea patti, patti, tapal, lipton, milk pack, milkpak, olpers, nestle, nido, powder milk, milk powder, surf, surf excel, ariel,
      detergent, washing powder, bleach, soap, dish wash, vim, harpic, phenyl, tissue, tissue paper, tissue box, tissue roll, toilet paper, toilet roll, shampoo, conditioner,
      hair oil, toothpaste, tooth paste, toothbrush, tooth brush, colgate, razor, shaving cream, deodorant, sanitizer, hand wash, face wash, sanitary pad, pads,
      diaper, pampers, nappy, baby milk, formula milk, cerelac, baby wipes, water bottle, mineral water, drinking water, filter water, water can, water gallon,
      bottled water, ice, imtiaz, carrefour, hyperstar, al fatah, naheed, chase up, chase value, savemart, save mart, jalal sons, euro store, green valley, panda mart,
      metro cash and carry, cash and carry, metro store, spar, kitchen item, kitchen stuff, household item, household stuff, house stuff, home stuff, sabzi mandi,
      vegetable market, fruit market, mart, milkman, milk man, doodh wala, milk wala, sabzi wala, fruit wala`,
    maybe: 'water, oil, cream, metro, mandi, kitchen, household',
  },
  {
    cats: ['Transport', 'Transportation', 'Travel', 'Car', 'Auto'],
    sure: `transport, careem, uber, indrive, in drive, indriver, in driver, bykea, yango, taxi, cab, rickshaw, riksha, rikshaw, qingqi, chingchi, bus, metro bus, metro ticket,
      metro card, metro station, metro train, metro fare, orange train, orange line, green line, speedo, brt, van, hiace, coaster, wagon, school van, school bus, van wala,
      fare, bus fare, ride, commute, parking, toll, toll tax, toll plaza, m tag, e tag, motorway, mechanic, puncture, puncher, panchar, tyre, tire, oil change, engine oil, bike oil, car oil, mobil oil,
      gear oil, brake oil, tuning, tune up, car wash, bike wash, car service, bike service, car repair, bike repair, car rent, rent a car, car rental, bike rent,
      spare part, car part, bike part, brake, clutch, spark plug, chain set, seat cover, wheel, car battery, bike battery, driving licence, driving license, driving test,
      driving lesson, token tax, car token, loader, shehzore, truck, towing, traffic challan, traffic fine, traffic police, transporter, transportation, conductor`,
    maybe: 'car, bike, motorbike, motorcycle, scooter, scooty, vehicle, airport, honda, toyota, suzuki, yamaha, workshop, tube',
  },
  {
    cats: ['Fuel', 'Petrol', 'Transport', 'Transportation', 'Car', 'Auto'],
    sure: `fuel, petrol, diesel, cng, octane, hi octane, high octane, pso, shell, attock, total parco, byco, hascol, caltex, petrol pump, gas station, filling station,
      fuel station, petroleum`,
  },
  {
    cats: ['Bills', 'Bills & Utilities', 'Utilities', 'Household', 'Home'],
    sure: `electricity, electric, bijli, light bill, k electric, ke bill, lesco, iesco, fesco, gepco, mepco, pesco, hesco, sepco, qesco, wapda, gas, sui gas, sngpl, ssgc,
      water bill, wasa, water tanker, tanker, water supply, sewerage, garbage, trash, society charge, society fee, society maintenance, building maintenance, flat maintenance, internet,
      wifi, wi fi, broadband, dsl, ptcl, nayatel, stormfiber, storm fiber, transworld, cable bill, cable tv, cable wala, netflix, spotify, youtube premium, youtube,
      prime video, amazon prime, disney plus, apple music, icloud, google one, google drive, google storage, google workspace, chatgpt, chat gpt, claude, gemini,
      midjourney, canva, adobe, office 365, microsoft 365, github, copilot, subscription, domain, hosting, vps, namecheap, godaddy, hostinger, insurance, income tax,
      property tax, sales tax, tax, loan installment, bank installment, credit card bill, credit card payment, card bill, cylinder, gas cylinder, lpg, gas refill,
      utility bill, utility, utilities, landline, newspaper, akhbar`,
    maybe: 'generator, ups, solar, meter, society, union, association, market committee, housing society',
  },
  {
    cats: ['Mobile', 'Phone', 'Bills', 'Bills & Utilities', 'Utilities'],
    sure: `easy load, mobile load, mobile package, mobile balance, mobile card, mobile bill, mobile recharge, mobile top up, mobile data, phone bill,
      phone load, phone recharge, phone package, postpaid, prepaid, super card, sim, sim card, esim, call package, sms package, data package, net package,
      internet package, weekly package, monthly package, whatsapp package, mobile repair, phone repair, mobile screen, phone screen, mobile repairing,
      jazz, zong, ufone, telenor, onic, warid`,
    maybe: 'mobile, phone, balance',
  },
  {
    cats: ['Rent', 'Housing', 'Home', 'Household', 'Bills'],
    sure: 'house rent, room rent, hostel rent, flat rent, shop rent, office rent, kiraya, lease, landlord, landlady, hostel, hostel fee, hostel dues, accommodation, house advance, advance rent',
    maybe: 'flat, apartment',
  },
  {
    cats: ['Shopping', 'Apparel', 'Clothes', 'Clothing'],
    sure: `shopping, clothes, clothing, cloth, dress, suit, shirt, t shirt, polo, jeans, pant, trouser, shorts, pajama, kurta, kurti, shalwar, shalwar kameez, kameez,
      lawn, unstitched, dupatta, abaya, hijab, scarf, shawl, sweater, hoodie, sweatshirt, jacket, coat, blazer, waistcoat, jersey, sock, underwear, undergarment,
      vest, belt, cap, hat, glove, shoe, sneaker, jogger, sandal, slipper, chappal, chappals, heels, boots, khussa, handbag, hand bag, backpack, purse, wallet, watch,
      smart watch, glasses, sunglasses, perfume, attar, jewellery, jewelry, ring, earring, necklace, bracelet, bangle, gold chain, tailor, tailoring, stitching,
      alteration, darzi, laptop, computer, pc, macbook, ipad, tablet, monitor, keyboard, mouse, mouse pad, headphone, headset, earphone, earbud, airpod, handsfree,
      hands free, charger, cable, data cable, adapter, power bank, usb, flash drive, hard disk, hard drive, ssd, ram, graphics card, printer, speaker, camera, webcam,
      microphone, tripod, tv, led tv, lcd, fridge, refrigerator, freezer, ac, air conditioner, air cooler, fan, iron, oven, microwave, air fryer, washing machine,
      heater, geyser, stove, juicer, blender, kettle, toaster, vacuum cleaner, furniture, sofa, bed, mattress, pillow, blanket, razai, quilt, bedsheet, bed sheet,
      curtain, carpet, rug, table, chair, lamp, bulb, led bulb, led light, tube light, cupboard, almirah, wardrobe, shelf, crockery, utensil, pan, pot, mug,
      broom, mop, dustbin, toy, doll, bicycle, helmet, tool, screw, drill, hammer, plier, tester, screwdriver, paint, wire, wire coil, switch, socket,
      extension board, extension, projector, oneplus, skirt, frock, gown, tape, tape roll, lock, laptop stand, mobile stand, cover, mobile cover, phone cover, phone case, case, back cover, screen protector,
      protector, tempered glass, glass protector, mobile charger, phone charger, mobile glass, iphone, new phone, new mobile, laptop battery, mobile battery, weighing scale,
      scale, daraz, temu, shein, aliexpress, ali express, amazon, olx, khaadi, gul ahmed, alkaram, al karam, sapphire, limelight, nishat, junaid jamshed, outfitters,
      breakout, levis, bata, servis, stylo, borjan, hush puppies, ndure, bonanza, sana safinaz, maria b, beechtree, miniso, ikea, landa, landa bazaar, landa bazar,
      bazaar, bazar, centaurus, packages mall, emporium, dolmen, lucky one, giga mall, anarkali, liberty market, tariq road, sunday bazaar, sunday bazar, cosmetics,
      makeup, make up, lipstick, lotion, moisturizer, sunscreen, sunblock, face cream, hardware, suitcase, umbrella, raincoat, school bag, school shoes, uniform`,
    maybe: 'mall, market, shop, store, battery, light, set, box, bag, bottle, cup, plate, bucket, parcel, samsung, item, stuff, thing, accessory, accessories, machine, chain, plug, stand',
  },
  {
    cats: ['Health', 'Medical', 'Healthcare', 'Health & Fitness'],
    sure: `health, doctor, medicine, medical, medication, medical store, medical bill, medical test, tablets, pill, syrup, capsule, injection, vaccine, vaccination, drip,
      panadol, paracetamol, brufen, disprin, flagyl, augmentin, ponstan, arinac, risek, ors, vitamin, insulin, inhaler, bandage, ointment, eye drops, pharmacy, chemist,
      clinic, checkup, check up, blood test, lab test, sugar test, covid test, eye test, blood sugar, lab, laboratory, x ray, ultrasound, mri, ct scan, ecg,
      dentist, dental, tooth, teeth, root canal, braces, physio, physiotherapy, therapy, therapist, psychologist, surgery, operation, treatment, gym, protein, whey, creatine,
      supplement, fitness, yoga, contact lens, lens, optical, spectacles, eyeglasses, hakeem, homeopathic, dvago, d watson, servaid, fazal din, clinix, sehat, shifa,
      chughtai lab, chughtai, consultation, ambulance, bp machine, glucometer, physician, surgeon, hospital bill`,
    maybe: 'hospital, patient',
  },
  {
    cats: ['Education', 'Study', 'School'],
    sure: `education, schooling, tuition, academy, coaching, course, exam, examination, admission, semester, book, notebook, copy, copies, register, pen, pencil, marker, highlighter, eraser,
      sharpener, geometry box, stationery, stationary, photocopy, photo copy, photostat, print, printed, printing, printout, print out, a4 paper, paper ream, binding, assignment, fyp, thesis, calculator,
      udemy, coursera, skillshare, library, past paper, notes, ielts, toefl, mdcat, ecat, nts, lab coat, lab manual, transcript, school fee, college fee,
      university fee, uni fee, school book, school stuff, school uniform, bootcamp, certification, certificate, tutor, teacher, qari, quran teacher, madrassa fee, seminar, hec`,
    maybe: 'school, college, university, uni, class, student, study, degree, paper',
  },
  {
    cats: ['Travel', 'Trip', 'Trips', 'Holidays', 'Transport', 'Transportation'],
    sure: `travel, travelling, traveling, flight, air ticket, plane ticket, airline, pia, airblue, serene air, airsial, fly jinnah, emirates, qatar airways, train, train ticket,
      railway, return ticket, daewoo, faisal movers, niazi express, skyways, bilal travels, bus ticket, ticket to, hotel booking, hotel room, hotel stay, hotel in, airbnb, guest house,
      resort, trip, tour, visa, umrah ticket, umrah package, hajj, luggage, sasta ticket, bookme`,
    maybe: 'hotel, murree, naran, kaghan, hunza, skardu, swat, gilgit, nathia gali, neelum, dubai, turkey, northern areas',
  },
  {
    cats: ['Gifts', 'Gift', 'Gifts & Donations'],
    sure: 'gift, present, eidi, salami, birthday gift, wedding gift, flower, bouquet, greeting card, gift card',
    maybe: 'birthday, wedding, shadi, marriage, anniversary, valima, walima, nikah, mehndi, engagement, aqiqah, aqeeqa',
  },
  {
    cats: ['Charity', 'Donation', 'Donations', 'Zakat', 'Sadqa', 'Gifts & Donations'],
    sure: `charity, donation, donated, zakat, sadqa, sadqah, sadaqah, sadaqa, fitrana, fitra, khairat, masjid, mosque, madrassa, madrasa, edhi, alkhidmat, al khidmat,
      saylani, beggar, poor, needy, orphan, orphanage, welfare, relief fund, flood relief, fundraiser, chanda`,
  },
  {
    cats: ['Beauty', 'Personal care', 'Personal', 'Grooming', 'Self care'],
    sure: `haircut, hair cut, hair cutting, barber, salon, saloon, parlour, parlor, facial, waxing, threading, manicure, pedicure, spa, massage, shave, shaving, trimming,
      hair color, hair colour, hair dye`,
  },
  {
    cats: ['Entertainment', 'Fun', 'Social Life', 'Social', 'Leisure', 'Culture'],
    sure: `entertainment, movie, movie ticket, cinema ticket, concert ticket, cricket ticket, watch movie, watched movie, cinema, film, game, gaming, playstation, xbox, steam, pubg, pubg uc, concert, cricket, futsal, football,
      badminton, snooker, bowling, swimming, turf, joyland, theme park, water park, funland, zoo, museum, psl, match, match ticket, outing, hangout, hbl psl, psl ticket`,
    maybe: 'park, club',
  },
  {
    cats: ['Household', 'Home', 'Maintenance', 'Services'],
    sure: `laundry, dhobi, dry clean, dry cleaning, dry cleaner, washing, ironing, cleaning, cleaner, cleaner boy, sweeper, maid, masi, maasi, cook, gardener, maali, guard, watchman,
      chowkidar, servant, plumber, plumbing, electrician, carpenter, painter, welder, welding, mason, mistri, labour, labor, labourer, mazdoor, repair, repairing, maintenance,
      ac service, ac repair, ac gas, pest control, cement, sand, bricks, construction, tiles, renovation, pipe, tap, shutter, door, window, keys, key,
      laundry wala, laundry man, wiring`,
    maybe: 'house, home, garden',
  },
  {
    cats: ['Savings', 'Investment', 'Investments'],
    sure: `investment, stock market, psx, mutual fund, gold, silver, prize bond, crypto, bitcoin, usdt, plot, property, plot installment, bond`,
  },
  { cats: ['Committee', 'Savings', 'Other'], sure: 'committee, kameti, bc, bisi' },
  { cats: ['Loans', 'Loan', 'Debt'], sure: 'loan, udhar, udhaar, qarz, qarza, debt' },
  {
    cats: ['Salaries', 'Staff', 'Wages', 'Household'],
    sure: 'wage, wages, helper, employee, staff, worker, driver, nanny, babysitter, daily wage',
  },
  {
    cats: ['Business', 'Stock', 'Inventory', 'Office', 'Work'],
    sure: 'stock, maal, inventory, supplier, wholesale, wholesaler, packing, packaging, packing material, raw material, visiting card, business card, banner, dealer',
    maybe: 'dukan, office supply, office supplies',
  },
  {
    cats: ['Fees', 'Government', 'Documents'],
    sure: `passport, passport fee, cnic, id card, nadra, nicop, domicile, affidavit, stamp paper, notary, attestation, court, lawyer, advocate, fine, penalty, challan, chalan,
      police, fbr, registration, visa fee, bribe, rishwat`,
  },
  { cats: ['Delivery', 'Shipping', 'Postage'], sure: 'tcs, leopards, courier, shipping, postage, cargo, trax, post office' },
  { cats: ['Smoking', 'Cigarettes', 'Personal'], sure: 'cigarette, cigrate, gold leaf, marlboro, dunhill, vape, iqos, velo, naswar, paan, gutka, hookah, shisha, sheesha' },
  { cats: ['Pets', 'Pet'], sure: 'pet, cat food, dog food, pet food, bird food, cat litter, litter, vet', maybe: 'cat, dog, parrot' },
  { cats: ['Kids', 'Children', 'Baby', 'Family'], sure: 'daycare, day care, baby stuff, baby clothes, kids stuff' },
  { cats: ['Qurbani', 'Religion', 'Charity'], sure: 'qurbani, bakra, goat, cow, cow share' },
];

/**
 * Words that say little without the word beside them: a "bill" is a bill, but a "hospital bill"
 * is Health and a "karahi bill" is Food. `takes`: only these neighbours count, else any does.
 */
export const HEADS: Record<string, { cats: string[]; takes?: string[] }> = {
  bill: { cats: ['Bills', 'Bills & Utilities', 'Utilities', 'Household', 'Home'] },
  fee: { cats: ['Education', 'Study', 'School', 'Fees'] },
  charge: { cats: ['Charges', 'Fees'] },
  dues: { cats: ['Bills', 'Bills & Utilities', 'Utilities'] },
  ticket: { cats: ['Travel', 'Trip', 'Transport', 'Transportation'], takes: ['Travel', 'Transport', 'Entertainment'] },
  rent: { cats: ['Rent', 'Housing', 'Home', 'Household', 'Bills'], takes: ['Transport'] },
  repair: { cats: ['Household', 'Home', 'Maintenance', 'Services', 'Other'], takes: ['Transport', 'Mobile'] },
  repairing: { cats: ['Household', 'Home', 'Maintenance', 'Services', 'Other'], takes: ['Transport', 'Mobile'] },
  service: { cats: ['Household', 'Home', 'Maintenance', 'Services', 'Other'], takes: ['Transport', 'Mobile'] },
  servicing: { cats: ['Household', 'Home', 'Maintenance', 'Services', 'Other'], takes: ['Transport', 'Mobile'] },
  installment: { cats: ['Bills', 'Loans', 'Loan'] },
  package: { cats: ['Mobile', 'Phone', 'Bills'] },
  load: { cats: ['Mobile', 'Phone', 'Bills'] },
  recharge: { cats: ['Mobile', 'Phone', 'Bills'] },
  insurance: { cats: ['Bills', 'Insurance'], takes: ['Transport', 'Health'] },
  delivery: { cats: ['Delivery', 'Shipping', 'Postage'] },
  'delivery charge': { cats: ['Delivery', 'Shipping', 'Postage'] },
  'delivery fee': { cats: ['Delivery', 'Shipping', 'Postage'] },
  membership: { cats: ['Membership', 'Subscriptions'] },
  refill: { cats: ['Bills', 'Household'] },
  salary: { cats: ['Salaries', 'Staff', 'Wages', 'Household'], takes: [] },
  tip: { cats: ['Tips', 'Food'] },
};

/** Where money comes from, and the income category. */
export const EARNED: Array<{ cats: string[]; words: string }> = [
  { cats: ['Refund', 'Refunds'], words: 'refund, refunded, cashback, cash back, reimbursement, reimbursed, reimburse, money back' },
  {
    cats: ['Salary', 'Wages', 'Job'],
    words: 'salary, stipend, pension, paycheck, pay cheque, pay check, overtime, wage, wages, monthly pay, my pay, incentive, gratuity, provident fund, half salary',
  },
  { cats: ['Bonus', 'Salary'], words: 'bonus' },
  {
    cats: ['Freelance', 'Freelancing', 'Business', 'Side income'],
    words: 'freelance, freelancing, upwork, fiverr, client, project, commission, consultancy, payoneer, adsense, gig, side hustle, milestone, website, logo',
  },
  { cats: ['Allowance', 'Pocket money'], words: 'allowance, pocket money, pocketmoney, monthly allowance' },
  { cats: ['Gift', 'Gifts'], words: 'gift, eidi, salami, present, prize' },
  { cats: ['Business', 'Sales'], words: 'sale, sales, sell, sold' },
  { cats: ['Rent', 'Rental', 'Rental income'], words: 'rent, tenant' },
  { cats: ['Interest', 'Profit', 'Investment', 'Investments'], words: 'profit, dividend, interest' },
  { cats: ['Scholarship', 'Education'], words: 'scholarship' },
];

/** These come in unless the sentence says they were given: "salary 50000". */
const INCOME_NOUNS = `salary, stipend, pension, bonus, allowance, pocket money, profit, dividend, interest, income, earning, freelance, freelancing, upwork, fiverr, payoneer, adsense, scholarship,
  incentive, gratuity, overtime, eidi, paycheck, pay cheque, pay check, monthly pay, my pay, payout, winning, prize, prize money, cash prize, award, reward, commission, cheque, milestone`;
/** These too, whatever they were for: "shoes refund 2500". */
const REFUNDS = 'refund, refunded, reimbursement, reimbursed, reimburse, cashback, cash back, money back';

/** Money by another name. It goes the way the sentence says: "loan to ali", "loan from ali". */
const MONEY_NOUNS = `money, payment, amount, advance, loan, udhar, udhaar, qarz, qarza, debt, gift, salami, committee, kameti, bc, bisi, fund, security deposit, paisa, paise, wage, project, claim, check`;

/** With no thing named, what they gave you is an allowance. */
const PARENTS = `ammi, ami, amma, mama, mamma, mom, mum, mummy, mother, abbu, abu, abba, abbo, baba, papa, dad, daddy, father, parents, parent, husband, hubby, wife, grandfather, grandmother, dada, dadi,
  nana, nani`;
/** Older than you: "chachu eidi" is what chachu gave, "kids eidi" what the kids got. */
const ELDERS = `${PARENTS}, chacha, chachu, chachi, mamu, mamoo, mami, khala, khalu, phupho, phuppo, phupo, taya, tayi, uncle, aunt, aunty, auntie, in laws, mother in law, father in law`;

/** Your family: with no thing named, what they get is filed under Family. */
const RELATIVES = `family, ammi, ami, amma, mama, mamma, mom, mum, mummy, mother, abbu, abu, abba, abbo, baba, papa, dad, daddy, father, parents, parent, bhai, bhaiya, brother, bro, baji, appi, apa,
  sister, sis, bhabi, bhabhi, wife, begum, husband, hubby, son, beta, daughter, beti, kid, child, children, bacha, bachay, bachi, chacha, chachu, chachi, mamu, mamoo, mami, khala, khalu, phupho, phuppo,
  phupo, taya, tayi, nana, nani, dada, dadi, dado, nano, grandfather, grandmother, grandpa, grandma, cousin, uncle, aunt, aunty, auntie, nephew, niece, bhanja, bhanji, bhatija, bhatiji, in laws,
  sister in law, brother in law, mother in law, father in law, fiance, relative`;

/**
 * Who and what a sentence is about, one letter for each sort, so that a rule in way.ts reads like
 * the sentence: "PgN" is somebody gave an amount. A phrase wins over its single words.
 */
const SORTS: Array<[sort: string, words: string]> = [
  ['i', 'i, we, im, ive, weve'],
  ['m', 'me, us'],
  ['h', 'him, her, them, his, their'],
  ['f', 'from'],
  ['t', 'to, into, towards'],
  ['F', 'for'],
  ['x', 'by'],
  ['w', 'with'],
  ['r', 'in, on, at, of, via, through, using, inside, near, until, till, upto, against, without, under, behind, outside, around'],
  ['a', 'and, plus, then, or'],
  ['K', 'back, change'],
  ['D', 'discount, discounted, concession, rebate'],
  // Pays you.
  ['B', 'client, customer, tenant, buyer, boss, seth, sponsor'],
  ['O', 'office, company, firm, factory, agency, work, job, employer, uni, university, government, govt'],
  // Works for you.
  [
    'W',
    `maid, masi, maasi, driver, cook, chef, guard, watchman, chowkidar, sweeper, gardener, maali, mali, servant, helper, nanny, babysitter, cleaner, cleaner boy, tutor, teacher, tuition teacher,
    qari, staff, worker, labour, labor, labourer, mazdoor, employee, plumber, electrician, carpenter, painter, welder, mason, mistri, mechanic, tailor, darzi, barber, milkman, milk man, butcher,
    qasai, landlord, landlady, shopkeeper, shop keeper, vendor, seller, supplier, dealer, agent, broker, contractor, waiter, laundry man, dhobi, doctor, dentist, lawyer, delivery boy,
    delivery man, delivery guy, rider, conductor, photographer, caterer, technician, peon, office boy, security guard, beggar, poor, imam, molvi, captain, wala, wali, walla, walay, wale, vala`,
  ],
  ['E', ELDERS],
  ['P', RELATIVES],
  [
    'P',
    `boy, boys, girl, girls, guy, guys, friend, best friend, buddy, dost, yaar, roommate, room mate, flatmate, classmate, class fellow, colleague, collegue, coworker, neighbour, neighbor, partner,
    team, someone, somebody, sahab, sahib, saab, sab, sir, madam, miss, man, lady, owner, he, she, they, person, people, everyone, everybody, student, pupil, passenger`,
  ],
  [
    'P',
    `ali, ahmed, ahmad, muhammad, mohammad, hamza, usman, osman, bilal, hassan, hasan, hussain, husain, umar, omar, umer, abdullah, abdul, rehman, rahman, ibrahim, ismail, yousaf, yousuf,
    yusuf, zain, saad, fahad, faisal, faizan, farhan, haris, harris, imran, irfan, kamran, kashif, junaid, nadeem, naveed, nabeel, noman, nouman, nauman, omer, qasim, rashid, rizwan, salman,
    sajid, shahid, shahzad, shoaib, sohail, talha, tariq, tahir, waqas, waleed, wasim, waseem, yasir, zeeshan, zubair, zohaib, asad, asim, asif, atif, adeel, adnan, arslan, awais, owais, azan,
    azhar, aamir, amir, ameer, ammar, anas, ayan, daniyal, danish, ehsan, fawad, fahim, ghulam, habib, haider, hammad, haseeb, hashir, huzaifa, ijaz, ilyas, iqbal, jawad, jamal, jamil, javed,
    kaleem, khalid, khurram, luqman, mansoor, mohsin, moiz, mubashir, mudassar, mujtaba, murtaza, musa, mustafa, nasir, nawaz, qadir, rafay, rafiq, rayyan, rehan, saeed, saif, saim, sami,
    sarmad, shabir, shafiq, shakeel, shan, sufyan, sultan, suleman, taha, taimoor, umair, usama, uzair, waqar, yahya, younas, zaheer, zahid, zaid, karim, akram, aslam, akbar, anwar, arif,
    bashir, farooq, hafeez, hanif, latif, majeed, mehmood, munir, rafi, ramzan, riaz, sadiq, saleem, salim, sharif, siddique, yaqoob, ayesha, aisha, fatima, maryam, mariam, zainab, khadija,
    hina, sana, sara, sarah, amna, aliya, alia, anam, areeba, asma, bushra, fariha, farah, fizza, hafsa, hira, huma, iqra, javeria, kainat, kiran, laiba, lubna, mahnoor, maha, mehwish, nadia,
    naila, nasreen, nida, nimra, noor, rabia, rida, rimsha, robina, rukhsana, saba, sadia, saima, saira, samina, sania, shazia, sidra, sobia, sumaira, sundas, tayyaba, tooba, urooj, uzma,
    yasmin, zara, zoya, khan, malik, butt, chaudhry, chaudhary, sheikh, shaikh, mirza, raja, rana, qureshi, siddiqui, ansari, haji, hafiz, salar, shahbaz, sheraz, shiraz, naeem, nasim, naseem,
    kareem, rauf, raheel, rohail, sikandar, tanveer, tauseef, touseef, zafar, zia, moeez, musab, hadi, rafia, mehak, minahil, eman, emaan, dua, inaya, zunaira, aqsa, sehrish, shaista, parveen,
    nazia`
  ],
  // Out when it is you who does it, in when somebody else does: "ali gave 500". Money goes to a
  // person (g) or for a thing (p): "zartasha sent 500" came in, "xyz paid 500" did not.
  [
    'g',
    `gave, give, gives, giving, sent, send, sends, sending, lent, lend, lending, loaned, transferred, transfer, transferring, bank transfer, handed, remitted, forwarded, wired, released`,
  ],
  [
    'p',
    `paid, pay, pays, paying, donated, donate, donating, tipped, contributed, contribute, submitted, submit, cleared, clear, settled, settle, distributed, invested, invest, compensated`,
  ],
  ['G', 'given'],
  ['R', 'returned, return, returns, returning, repaid, repay, repaying'],
  // Out, whoever does it.
  [
    'b',
    `bought, buy, buying, buys, purchased, purchase, purchasing, ordered, order, ordering, spent, spend, spending, booked, booking, hired, rented, subscribed, subscribe, renewed, renew, renewal,
    ate, eat, eating, eaten, drank, filled, fill, filling, fixed, fix, fixing, repaired, used, wasted, lost, loss, watched, visited, enjoyed, stitched, recharged, charged, cut, deducted, deduct,
    debited, debit, printed, washed, serviced, treated, stolen, consumed, installed, changed, replaced, attended, expense, expenditure`,
  ],
  // In.
  ['k', 'received, receive, receives, receiving, credited, credit, recovered, got paid, get paid, getting paid, i was paid, we were paid, i have been paid'],
  // In when an amount follows: "got 500", but "got a haircut 500".
  ['j', 'got, get, gets, getting, gotten, collected, collect, collecting'],
  ['J', 'made, make, making'],
  ['o', 'took, take, takes, taking, taken'],
  ['e', 'earned, earn, borrowed, borrow, borrowing, won, win, found, gained'],
  ['c', 'came, come, comes, coming, arrived, landed'],
  ['s', 'sold, selling, sells'],
  // Between your own accounts: out of the bank, into it, from one to another.
  ['z', 'withdrew, withdraw, withdrawn, withdrawal, withdrawing, took out, take out, taken out, taking out, cash out, cashed out, atm, cash withdrawal, cash withdraw'],
  ['d', 'deposited, deposit, depositing, cash deposit'],
  ['v', 'moved, move, moving, shifted, shift, shifting, put, putting, added, add, adding, saved, save, saving, kept, keep, keeping, topped, topped up, top up, loaded, set aside, put aside, aside'],
  ['S', INCOME_NOUNS],
  ['U', REFUNDS],
  ['X', 'sale, sales, sell'],
  ['L', MONEY_NOUNS],
  ['l', 'fee, charge, dues, installment, rent, tip, share'],
  // Arrives, and is paid for: "parcel received 2500".
  ['Q', 'parcel, delivery, invoice, courier, stock, maal, cylinder, gas cylinder, challan, bill, tanker, water tanker'],
  // Not which one: "in my account", "from the bank".
  ['Z', 'bank, account, bank account, credit card, debit card'],
  [
    'C',
    `karachi, lahore, islamabad, rawalpindi, pindi, multan, faisalabad, peshawar, quetta, sialkot, gujranwala, hyderabad, sukkur, bahawalpur, sargodha, abbottabad, mardan, kohat, saddar, gulberg, johar,
    clifton, defence, bahria, village, city, town, traders, sons, center, centre, plaza, corner, foods, electronics, fabrics, garments, boutique, motors, autos, branch`,
  ],
];

/** Small words, and verbs that say only which way the money went. They say nothing at the start or the end of a note. */
const FILLER = `i, im, ive, we, weve, mine, own, account, just, have, has, had, been, be, being, was, were, is, am, are, the, a, an, my, me, our, us, some, all, it, its, this, that, these, those, cost, costs, costed, costing,
  price, priced, amount, total, totally, worth, about, around, approx, approximately, almost, nearly, only, rs, went, go, going, gone, also, then, please, pls, here, there, so, very, too, will, would,
  did, do, does, done, he, she, they, him, his, her, them, their, who, which, back, each, per, now, again, today, finally, already, still, off, out, because, when, while, after, but, not,
  need, needed, want, wanted, ok, okay, yes, dear, etc, really, actually, you, your, 's, =, @, +, change, online, ibft, raast, hand, mistake, than, if, as,
  paid, pay, pays, paying, spent, spend, spending, bought, buy, buying, buys, purchased, purchase, purchasing, got, get, gets, getting, gave, give, gives, giving, given, sent, send, sends, sending,
  sended, received, receive, receives, receiving, earned, earn, made, make, making, took, take, takes, taking, taken, transferred, transfer, transferring, moved, move, moving, shifted, shift, withdrew,
  withdraw, withdrawn, withdrawal, deposited, deposit, put, saved, save, added, add, kept, keep, topped, loaded, ordered, order, ate, eat, eating, drank, came, come, comes, coming, credited, used, charged,
  cut, deducted, debited, submitted, submit, cleared, settled, handed, collected`;

/** Kept between two parts of a note ("dinner at kolachi"), dropped when nothing is before or after them. */
const JOINS = 'for, on, to, at, in, into, of, from, with, by, via, through, using, and, near, inside, without, till, until, upto, before, since, or, plus, against, under';

/** How people shorten or misspell a word that is too short or too different for spell.ts. */
export const SPELLED: Record<string, string> = {
  frm: 'from', fr: 'for', fro: 'from', wid: 'with', wth: 'with', wit: 'with', thru: 'through', n: 'and', nd: 'and', an: 'an', da: 'the', de: 'the', dis: 'this', fo: 'for', ov: 'of',
  pd: 'paid', payd: 'paid', payed: 'paid', piad: 'paid', padi: 'paid', gv: 'gave', gve: 'gave', gav: 'gave', gived: 'gave', giv: 'give', givn: 'given', snt: 'sent', snd: 'send', sended: 'sent',
  rcvd: 'received', recvd: 'received', recvied: 'received', rec: 'received', recd: 'received', recieved: 'received', recieve: 'receive', recived: 'received', receved: 'received', rcv: 'receive',
  bot: 'bought', buyed: 'bought', brought: 'bought', bougt: 'bought', bght: 'bought', spnt: 'spent', spended: 'spent', spend: 'spend', lended: 'lent', landed: 'landed', tok: 'took', taked: 'took',
  selled: 'sold', withdrawed: 'withdrew', withdrawl: 'withdrawal', withdraws: 'withdraw', wdl: 'withdrawal', trf: 'transfer', tfr: 'transfer', trfr: 'transfer', trnsfr: 'transfer', xfer: 'transfer', trx: 'transfer',
  refnd: 'refund', dep: 'deposit', deposite: 'deposit', deposited: 'deposited', cutted: 'cut', earing: 'earning', earings: 'earnings', ern: 'earn',
  yest: 'yesterday', yday: 'yesterday', ystrday: 'yesterday', yestrday: 'yesterday', yesday: 'yesterday', ytd: 'yesterday', tdy: 'today', tday: 'today', '2day': 'today', todays: 'today',
  tmrw: 'tomorrow', tmr: 'tomorrow', tmw: 'tomorrow', tomorow: 'tomorrow', tommorow: 'tomorrow', tommorrow: 'tomorrow', nite: 'night', '2nite': 'tonight', tonite: 'tonight', mrng: 'morning',
  mng: 'morning', morng: 'morning', evng: 'evening', eve: 'evening', aftrnoon: 'afternoon', noon: 'noon',
  acc: 'account', acct: 'account', ac: 'ac', accnt: 'account', amt: 'amount', amnt: 'amount', bal: 'balance', chq: 'cheque', paymnt: 'payment', pymt: 'payment', pmt: 'payment', adv: 'advance',
  comitee: 'committee', comitte: 'committee', comite: 'committee', commitee: 'committee',
  inst: 'installment', instal: 'installment', instalment: 'installment', instalments: 'installment', emi: 'installment', kist: 'installment', qist: 'installment', disc: 'discount', dscnt: 'discount',
  bfast: 'breakfast', brkfst: 'breakfast', bf: 'breakfast', brakfast: 'breakfast', lnch: 'lunch', dnr: 'dinner', dinr: 'dinner', grcry: 'grocery', grocry: 'grocery', veg: 'vegetable', veges: 'vegetable',
  vegies: 'vegetable', frt: 'fruit', med: 'medicine', meds: 'medicine', mdcn: 'medicine', doc: 'doctor', dr: 'doctor', drs: 'doctor', docs: 'documents', chk: 'chicken', chkn: 'chicken', chikn: 'chicken',
  ptrl: 'petrol', patrol: 'petrol', petrl: 'petrol', pertol: 'petrol', petral: 'petrol', bil: 'bill', bll: 'bill', bils: 'bills', gass: 'gas', elec: 'electricity', elect: 'electricity', eletric: 'electric', mob: 'mobile', fone: 'phone', phn: 'phone',
  pkg: 'package', pkge: 'package', pkgs: 'package', bday: 'birthday', bdy: 'birthday', birtday: 'birthday', brthday: 'birthday', shoping: 'shopping', shpng: 'shopping', cloths: 'clothes',
  clothe: 'clothes', pent: 'pant', pents: 'pants', shuz: 'shoes', skool: 'school', schl: 'school', sch: 'school', clg: 'college', colg: 'college', collage: 'college', univ: 'university', univrsty: 'university',
  tution: 'tuition', tutions: 'tuition', fess: 'fees', feez: 'fees', foto: 'photo', fotocopy: 'photocopy', pics: 'pictures', stationry: 'stationery',
  riksha: 'rickshaw', ricksha: 'rickshaw', rikshaw: 'rickshaw', rickshow: 'rickshaw', rikshw: 'rickshaw', auto: 'rickshaw', bykia: 'bykea', bikea: 'bykea', carem: 'careem', creem: 'careem', indriv: 'indrive', indrve: 'indrive',
  frnd: 'friend', frnds: 'friends', frend: 'friend', freind: 'friend', bro: 'brother', wrk: 'work', ofc: 'office', offc: 'office', offic: 'office', cmpny: 'company', cstmr: 'customer', ppl: 'people', prsn: 'person',
  rps: 'rs', bucks: 'rs', rup: 'rs', rupe: 'rs', rupes: 'rs', rupies: 'rs', rupess: 'rs', ruppees: 'rs', rupee: 'rs', rupees: 'rs', rupay: 'rs', rupaye: 'rs', rupya: 'rs', pkr: 'rs',
  thousnd: 'thousand', thousands: 'thousand', thou: 'thousand', thsnd: 'thousand', hundered: 'hundred', hundread: 'hundred', hundreds: 'hundred', lac: 'lakh', lacs: 'lakh', lakhs: 'lakh', lk: 'lakh',
  laakh: 'lakh', crores: 'crore', cr: 'crore', crs: 'crore', millions: 'million', mil: 'million',
  meezn: 'meezan', mezan: 'meezan', meezaan: 'meezan', mizan: 'meezan', easypesa: 'easypaisa', easypais: 'easypaisa', easypasa: 'easypaisa', ep: 'easypaisa', jc: 'jazzcash', nayapy: 'nayapay', nyapay: 'nayapay',
  naypay: 'nayapay', sadpay: 'sadapay',
};

/** What spell.ts puts a typing mistake right to: the words that say most, and that people often get wrong. */
export const OFTEN_WRONG = `yesterday, today, tomorrow, tonight, morning, evening, afternoon, monday, tuesday, wednesday, thursday, friday, saturday, sunday, january, february, april, august, september, october,
  november, december, received, receive, bought, purchased, purchase, ordered, spent, paid, gave, sent, from, borrowed, borrow, returned, return, transferred, transfer, deposited, deposit, withdrew,
  withdraw, withdrawal, donated, collected, credited, deducted, charged, earned, earning, salary, payment, refund, reimbursed, commission, committee, installment, discount, change, advance, balance, account,
  remaining, customer, client, supplier, company, office, friend, brother, sister, mother, father, daughter, husband, cousin, uncle, neighbour, colleague, thousand, hundred, percent, million, allowance, freelance,
  scholarship, bonus, profit, stipend, pension, grocery, groceries, vegetable, chicken, mutton, medicine, doctor, hospital, pharmacy, clinic, dentist, petrol, diesel, rickshaw, careem, indrive, bykea,
  parking, puncture, mechanic, service, insurance, electricity, electric, internet, mobile, package, recharge, netflix, spotify, subscription, breakfast, lunch, dinner, biryani, shawarma, burger, pizza,
  sandwich, coffee, samosa, pakora, karahi, nihari, paratha, restaurant, foodpanda, bakery, biscuit, chocolate, juice, milk, bread, sugar, yogurt, detergent, shampoo, toothpaste, university, college, school,
  tuition, semester, stationery, notebook, pencil, photocopy, assignment, calculator, admission, shopping, clothes, shirt, trouser, shoes, jacket, sweater, slipper, laptop, charger, headphone, earphone,
  keyboard, furniture, curtain, perfume, jewellery, cosmetics, makeup, haircut, barber, salon, parlour, laundry, electrician, plumber, carpenter, labour, maintenance, cylinder, birthday, wedding,
  anniversary, donation, charity, zakat, movie, cinema, entertainment, cricket, ticket, flight, hotel, passport, challan, cigarette, delivery, courier, cleaning, repair, repairing, wholesale, cheque, rent, fuel,
  meat, eggs, gift, landlord, driver, teacher, protector, motorcycle, expense, traffic, police, screws, tailor, samosay, mosque, membership, easypaisa, nayapay, sadapay, jazzcash, meezan, alfalah, faysal`;

/** Real words that are close to one of these: they are no mistakes. "charter" is no charger. */
const REAL = `often, certain, short, understand, president, fight, break, policy, shows, broad, condition, conditions, officer, throughout, launch, protection, collection, input, generation, operating, committed,
  connected, conducted, forget, forgot, forgotten, forgive, forgiven, transform, interpret, advanced, technical, intention, protected, highlight, dedicated, generated, investor, electronic, electronics, driven,
  taylor, photograph, contract, mechanism, breaks, receiver, collective, infection, intake, calculate, calculated, calculation, tears, bother, commander, bones, stopping, electrical, diver, mechanical, balanced,
  commissioner, transformation, inbox, operational, invention, supplied, connecting, makers, distribute, distributor, gamers, inspection, workplace, switching, incoming, fortune, breed, career, careers, clarity,
  profile, undermine, meditation, consultant, clearing, charter, collector, sandy, bryan, feather, miner, subscriber, farther, intensive, launches, transported, slipped, alignment, corrected, stretching, scent,
  onset, underwater, compensate, elimination, connector, undertaken, indoor, contracted, polite, domination, withstand, packaged, onboard, inline, retaining, sturdy, inmate, superstar, outsider, shores, reminding,
  parsing, mourning, bogus, inventor, relocation, billboard, cling, barker, progressing, attire, throughput, waterfall, coffers, moaning, timer, clothed, towed, undergo, protester, oneself, format, inform, office`;

// ---------------------------------------------------------------- looking a word up

/** "a, b c" as a list. */
export const list = (s: string) => s.split(',').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
/** Made when it is first asked for: opening the app costs nothing. */
const once = <T>(make: () => T) => {
  let v: T | undefined;
  return () => (v ??= make());
};
const setOf = (s: string) => once(() => new Set(list(s)));

export const isParent = setOf(PARENTS);
export const isRelative = setOf(RELATIVES);
export const isFiller = setOf(FILLER);
export const isJoin = setOf(JOINS);
export const REAL_WORDS = setOf(REAL);

/** A word and what it is one of: "biscuits", "groceries" and "sandwiches". */
export const singulars = (w: string) => [
  w,
  ...(/ies$/.test(w) ? [`${w.slice(0, -3)}y`] : []),
  ...(w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? [w.slice(0, -1)] : []),
  ...(w.length > 4 && /es$/.test(w) ? [w.slice(0, -2)] : []),
];

/** What some words mean, for each name, also when it is written as one word. The first list that has a name keeps it. */
function index<T>(rows: Array<[words: string, value: T]>): Map<string, T> {
  const m = new Map<string, T>();
  for (const [words, value] of rows) {
    for (const name of list(words)) {
      if (!m.has(name)) m.set(name, value);
      const one = name.replace(/ /g, '');
      if (!m.has(one)) m.set(one, value);
    }
  }
  return m;
}

export interface Thing {
  cats: string[];
  /** Decides on its own. */
  sure: boolean;
}
export const things = once(() => index<Thing>([...THINGS.map((g) => [g.sure, { cats: g.cats, sure: true }] as [string, Thing]), ...THINGS.filter((g) => g.maybe).map((g) => [g.maybe ?? '', { cats: g.cats, sure: false }] as [string, Thing])]));
export const earned = once(() => index<string[]>(EARNED.map((g) => [g.words, g.cats])));
export const sorts = once(() => index<string>(SORTS.map(([sort, words]) => [words, sort])));

/** The longest name that starts at this word, and how many words it has. */
export function lookUp<T>(map: Map<string, T>, words: string[], at: number, most = 4): { value: T; n: number } | undefined {
  for (let n = Math.min(most, words.length - at); n > 0; n--) {
    const first = words.slice(at, at + n - 1);
    for (const last of singulars(words[at + n - 1])) {
      const name = [...first, last].join(' ');
      const value = map.get(name) ?? (n > 1 ? map.get(name.replace(/ /g, '')) : undefined);
      if (value !== undefined) return { value, n };
    }
  }
  return undefined;
}
