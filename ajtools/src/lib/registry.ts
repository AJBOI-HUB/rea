/**
 * AJTOOLS Nigeria — tool & category registry.
 * Each entry carries original, human-written descriptions, instructions and
 * FAQs (no thin auto-generated pages). The admin dashboard can enable/disable,
 * feature, re-categorise and override SEO metadata via data/tool-overrides.json.
 */

export type CategorySlug = "financial" | "whatsapp" | "career" | "document" | "business";

export type ToolComponentKey =
  | "percentage"
  | "discount"
  | "loan"
  | "savings"
  | "markup"
  | "vat"
  | "whatsapp-chat-link"
  | "whatsapp-message-link"
  | "phone-formatter"
  | "cv-builder"
  | "cover-letter"
  | "bio-generator"
  | "image-to-pdf"
  | "pdf-merger"
  | "image-compressor"
  | "word-counter"
  | "receipt"
  | "invoice"
  | "profit"
  | "qr-code";

export interface Category {
  slug: CategorySlug;
  name: string;
  icon: string;
  description: string;
}

export interface Faq {
  q: string;
  a: string;
}

export interface Tool {
  slug: string;
  name: string;
  component: ToolComponentKey | null;
  category: CategorySlug;
  icon: string;
  shortDescription: string;
  description: string[];
  howTo: string[];
  faqs: Faq[];
  related: string[];
  keywords: string[];
  addedAt: string;
  popular: boolean;
  recent?: boolean;
  externalUrl?: string;
}

export const CATEGORIES: Category[] = [
  {
    slug: "financial",
    name: "Financial Calculators",
    icon: "Banknote",
    description:
      "Everyday money maths: percentages, discounts, loans, savings, VAT and markups. Naira by default, ready for any currency.",
  },
  {
    slug: "whatsapp",
    name: "WhatsApp Tools",
    icon: "MessageCircle",
    description:
      "Generate click-to-chat links, pre-filled message links and format phone numbers the way Nigerians actually type them.",
  },
  {
    slug: "career",
    name: "Career Tools",
    icon: "Briefcase",
    description:
      "Build a professional CV, cover letter and bio in minutes — then export straight to PDF. Job-ready, without paying anyone.",
  },
  {
    slug: "document",
    name: "Document Tools",
    icon: "Files",
    description:
      "Convert images to PDF, merge PDFs, compress images and count words — all processed inside your browser, nothing uploaded.",
  },
  {
    slug: "business",
    name: "Business Tools",
    icon: "Building2",
    description:
      "Create receipts and invoices, calculate profit and generate QR codes for your shop, side hustle or growing company.",
  },
];

export const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.slug, c]));

export const TOOLS: Tool[] = [
  // ------------------------------------------------------------------ FINANCIAL
  {
    slug: "percentage-calculator",
    name: "Percentage Calculator",
    component: "percentage",
    category: "financial",
    icon: "Percent",
    shortDescription:
      "Solve every common percentage question — X% of Y, percentage change, and adding or removing a percentage — in one place.",
    description: [
      "Percentages appear everywhere in Nigerian daily life: exam scores, VAT-inclusive prices, rent increases, bank charges, salary raises and market bargains. Yet they are also one of the fastest places to make an expensive mistake when calculating by hand. This calculator answers the four most common percentage questions with clear, worked results instead of a single cryptic number.",
      "Everything runs instantly in your browser as you type, and every mode clearly labels what each result means, so you always know whether you are looking at the percentage, the base value or the difference. The calculator never assumes a currency — use it for Naira, units, kilometres or anything else.",
    ],
    howTo: [
      "Pick the percentage question you want to answer from the four modes.",
      "Type your two known values into the input fields.",
      "Read the clearly labelled result — it updates as you type.",
      "Use the copy button to paste the result into a message, note or spreadsheet.",
    ],
    faqs: [
      {
        q: "How do I calculate 5% of an amount?",
        a: "Choose the mode 'What is X% of Y?', enter 5 as the percentage and the amount as Y. For example, 5% of ₦20,000 is ₦1,000.",
      },
      {
        q: "How do I work out a percentage increase?",
        a: "Select 'Percentage change from X to Y' and enter the old value as X and the new value as Y. A positive result is an increase; a negative result is a decrease.",
      },
      {
        q: "Can I use it for non-money values?",
        a: "Yes. The percentage calculator is currency-agnostic — it works for marks, distances, data bundles, percentages of people and anything else you can quantify.",
      },
    ],
    related: ["discount-calculator", "vat-calculator", "price-markup-calculator"],
    keywords: ["percentage calculator", "percent of a number", "percentage change", "percentage increase"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "discount-calculator",
    name: "Discount Calculator",
    component: "discount",
    category: "financial",
    icon: "BadgePercent",
    shortDescription:
      "Find the final price after a discount — or work backwards from a sale price to reveal the true percentage off.",
    description: [
      "Black Friday, market day bargaining, clearance sales and promo codes all promise '30% off', but the number that matters is what you actually pay. This calculator does the arithmetic in both directions: given the original price and the discount rate it shows your final price and exact savings, and given the original and sale price it reveals the real percentage discount the seller is giving you.",
      "It is equally useful on the other side of the counter. Shop owners can use it to sanity-check a promo before announcing it, confirming the discounted price still covers cost. Choose your currency — Naira by default — and every result is formatted the Nigerian way.",
    ],
    howTo: [
      "Choose whether you know the discount percentage or only the two prices.",
      "Enter the original price and either the discount % or the final price.",
      "Read your final price and how much you save.",
      "Switch currency if you are not working in Naira.",
    ],
    faqs: [
      {
        q: "How do I calculate a discount on a price?",
        a: "Enter the original price and the discount percentage. The calculator multiplies the price by the percentage and subtracts it, showing both the savings and the final price.",
      },
      {
        q: "The seller says 'from ₦12,000 now ₦9,000' — what discount is that?",
        a: "Use the 'Find the discount %' mode: enter ₦12,000 as the original and ₦9,000 as the sale price. You will see the exact percentage off (25%).",
      },
      {
        q: "Does it support currencies other than Naira?",
        a: "Yes — US Dollar, British Pound, Euro, Ghanaian Cedi and South African Rand are one click away. The maths is identical.",
      },
    ],
    related: ["percentage-calculator", "vat-calculator", "price-markup-calculator"],
    keywords: ["discount calculator", "sale price calculator", "percent off", "black friday discount"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "loan-repayment-estimator",
    name: "Loan Repayment Estimator",
    component: "loan",
    category: "financial",
    icon: "Landmark",
    shortDescription:
      "Estimate monthly repayments and total interest for reducing-balance or flat-rate loans, with a full month-by-month schedule.",
    description: [
      "Before you take a bank loan, a microfinance facility or even an office 'cooperative' deduction, you deserve to know exactly what it will cost. Nigerian lenders quote rates in two very different ways: reducing balance (interest charged only on what you still owe, standard for mortgages and bank term loans) and flat rate (interest charged on the full principal for the whole term, common with quick loans and some finance houses). The difference is dramatic — a '20% flat' loan costs far more than a '20% p.a. reducing balance' loan.",
      "This estimator handles both methods, shows the monthly repayment, total interest and total amount repaid, and produces a complete amortisation schedule so you can see how each payment splits between interest and principal. Use it to compare offers on equal footing before you sign anything.",
    ],
    howTo: [
      "Enter the loan amount and the annual interest rate the lender quoted.",
      "Choose the term in months or years, and pick the rate method (reducing balance or flat rate).",
      "Read the monthly payment, total interest and total repayment.",
      "Expand the schedule table to inspect any month's interest and principal split.",
    ],
    faqs: [
      {
        q: "What is the difference between flat rate and reducing balance?",
        a: "Flat rate charges interest on the entire principal for the whole term, even as you repay. Reducing balance charges interest only on the outstanding balance, so interest falls as you pay. For the same quoted rate, flat always costs more.",
      },
      {
        q: "Is this the same as what my bank will charge?",
        a: "It is an estimate for comparing offers. Banks may add fees, insurance or different day-count conventions, so treat the schedule as a strong guide, not a binding offer.",
      },
      {
        q: "Can I compare two loan offers?",
        a: "Yes — run the first offer, note the total repayment, adjust the inputs for the second offer and compare totals. The schedule table makes the difference visible month by month.",
      },
    ],
    related: ["savings-calculator", "business-profit-calculator", "percentage-calculator"],
    keywords: ["loan calculator", "monthly repayment", "amortisation", "flat rate loan", "reducing balance"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "savings-calculator",
    name: "Savings Calculator",
    component: "savings",
    category: "financial",
    icon: "PiggyBank",
    shortDescription:
      "Project the future value of your savings with compound interest — see exactly how far steady monthly deposits will take you.",
    description: [
      "Whether you are saving for rent, a shop, school fees or 'japa', the honest question is not how much you save each month but what it grows into. This calculator compounds your initial deposit and monthly contributions at the interest rate you enter — monthly, quarterly or annually — and shows the future value, your total contributions and how much of the final balance is pure interest.",
      "A year-by-year growth table lets you see the moment compounding starts doing more work than your deposits, which is the motivation most savings plans are missing. It is also a quick way to evaluate fixed deposits and money-market funds against your targets. As always, the calculator is currency-neutral — the default is Naira, but any currency works.",
    ],
    howTo: [
      "Enter your starting balance (enter 0 if you are starting fresh).",
      "Add the amount you can deposit every month.",
      "Enter the annual interest rate and pick a compounding frequency.",
      "Set your time horizon in years and read the projection table.",
    ],
    faqs: [
      {
        q: "What interest rate should I enter?",
        a: "Use the gross annual rate your bank or fund publishes, before tax. If you are not earning interest yet, enter 0 to see pure savings discipline.",
      },
      {
        q: "Are the deposits added at the start or end of each period?",
        a: "Contributions are credited at the end of each compounding period, which is the conservative and most common assumption for salary-based saving.",
      },
      {
        q: "Can I plan a savings goal with this?",
        a: "Yes — experiment with different monthly amounts until the future value matches your target. Try increasing the rate or horizon to see how each lever changes the outcome.",
      },
    ],
    related: ["loan-repayment-estimator", "business-profit-calculator", "percentage-calculator"],
    keywords: ["savings calculator", "compound interest", "future value", "savings goal"],
    addedAt: "2026-11-08",
    popular: false,
    recent: true,
  },
  {
    slug: "price-markup-calculator",
    name: "Price Markup Calculator",
    component: "markup",
    category: "financial",
    icon: "Tags",
    shortDescription:
      "Price your products with confidence — convert cost price and markup into a selling price, or reverse it from your list price.",
    description: [
      "Every seller — from a Balogun market trader to an online boutique — faces the same question: what should I charge? This calculator turns your cost price and desired markup into a selling price instantly, and shows the profit margin the price implies, because markup and margin are not the same thing and confusing them is how small businesses quietly lose money. A 30% markup is not a 30% margin.",
      "It works in reverse too: enter what you currently charge and it tells you the markup you are applying, so you can check whether a price still makes sense after your supplier's latest increase. The default currency is the Nigerian Naira, and you can switch to any supported currency for cross-border selling.",
    ],
    howTo: [
      "Enter what the item costs you (cost price).",
      "Enter your desired markup percentage — or your current selling price to check it in reverse.",
      "Read the recommended selling price, profit per unit and implied margin.",
      "Adjust the markup until the margin matches your business reality.",
    ],
    faqs: [
      {
        q: "What is the difference between markup and margin?",
        a: "Markup is profit as a percentage of cost; margin is profit as a percentage of selling price. A ₦1,000 item sold for ₦1,300 has a 30% markup but a 23.1% margin.",
      },
      {
        q: "What markup should I use?",
        a: "It depends on your industry, overheads and competition. Many retailers work between 20% and 50%; services often run higher. The calculator shows what each choice means in Naira.",
      },
      {
        q: "Does it account for VAT or other taxes?",
        a: "No — it works on your base prices. If you must charge VAT on top, use the VAT calculator with your net selling price.",
      },
    ],
    related: ["business-profit-calculator", "vat-calculator", "discount-calculator"],
    keywords: ["markup calculator", "selling price", "profit margin", "pricing calculator", "naira"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "vat-calculator",
    name: "VAT Calculator",
    component: "vat",
    category: "financial",
    icon: "Receipt",
    shortDescription:
      "Add or remove VAT at any rate — with the correct Nigerian rate presets and clear effective-date information for every rate.",
    description: [
      "Nigeria's VAT rate is 7.5% — but that was not always so, and if you invoice clients, reconcile receipts or compare prices you constantly need to move between net (VAT-exclusive) and gross (VAT-inclusive) amounts. This calculator does both directions at any rate you choose, showing the net amount, the VAT element and the gross total together.",
      "Because tax rates change over time and differ across countries, every preset carries explicit effective-date information: Nigeria charged 5% until 31 January 2020 and 7.5% from 1 February 2020 under the Finance Act 2019. Ghana and UK presets are included for cross-border work, and you can enter a custom rate with your own note whenever you need something else. Nothing here is tax advice — always confirm current rates with FIRS or your accountant.",
    ],
    howTo: [
      "Choose whether your amount excludes VAT (add VAT) or includes VAT (remove VAT).",
      "Type the amount and pick a preset rate or enter a custom one.",
      "Read the net amount, VAT and gross total.",
      "Check the effective-date note so historical calculations use the right rate.",
    ],
    faqs: [
      {
        q: "What is the current VAT rate in Nigeria?",
        a: "The standard VAT rate is 7.5%, effective from 1 February 2020 under the Finance Act 2019. Verify with FIRS for the latest position and any sector-specific rules.",
      },
      {
        q: "How do I remove VAT from a VAT-inclusive price?",
        a: "Select 'Remove VAT from an amount', enter the gross price and the calculator divides by 1 + rate. For a ₦107,500 gross price at 7.5%, the net is ₦100,000 and VAT is ₦7,500.",
      },
      {
        q: "Which rate do I use for an old invoice?",
        a: "Use the rate in force on the transaction date — 5% for Nigerian transactions before 1 February 2020, 7.5% from that date. The preset notes state each date.",
      },
    ],
    related: ["percentage-calculator", "price-markup-calculator", "receipt-generator"],
    keywords: ["VAT calculator", "Nigeria VAT 7.5", "VAT inclusive", "FIRS", "net gross"],
    addedAt: "2026-10-12",
    popular: true,
  },

  // ------------------------------------------------------------------ WHATSAPP
  {
    slug: "whatsapp-chat-link-generator",
    name: "WhatsApp Direct Chat Link Generator",
    component: "whatsapp-chat-link",
    category: "whatsapp",
    icon: "MessageCircle",
    shortDescription:
      "Create a wa.me click-to-chat link for any phone number so customers can start a chat with you in one tap.",
    description: [
      "Publishing your phone number as raw digits means customers must save it, switch apps and find you before they can even say hello. A wa.me click-to-chat link removes every one of those steps: one tap opens a WhatsApp chat with you directly — even if they have never saved your contact. It is the single highest-impact link a Nigerian small business can put in its Instagram bio, WhatsApp status, website or SMS campaign.",
      "This generator validates the number as you type, handles local formats like 0803… correctly, optionally pre-fills the first message, and produces a scannable QR code you can print on flyers, receipts and shop signage. No account, no API, no charges — the link works forever.",
    ],
    howTo: [
      "Select the country code (Nigeria is default) and type the phone number.",
      "Optionally type a pre-filled first message, e.g. 'Hello, I saw your advert'.",
      "Copy the generated wa.me link or open it to test.",
      "Download the QR code for print materials if you need one.",
    ],
    faqs: [
      {
        q: "Do I need WhatsApp Business API for this?",
        a: "No. wa.me links work with the regular WhatsApp app and WhatsApp Business alike — nothing to register or pay for.",
      },
      {
        q: "Should I include a pre-filled message?",
        a: "Usually yes. It lowers the barrier for shy customers and gives you context for the conversation, e.g. 'Hello, I want to order the ankara set.'",
      },
      {
        q: "Can I use the link on flyers and banners?",
        a: "Absolutely — the QR code output is designed exactly for that. People point their camera at it and the chat opens.",
      },
    ],
    related: ["whatsapp-message-link-generator", "phone-number-formatter", "qr-code-generator"],
    keywords: ["whatsapp link generator", "click to chat", "wa.me", "whatsapp business link"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "whatsapp-message-link-generator",
    name: "WhatsApp Message Link Generator",
    component: "whatsapp-message-link",
    category: "whatsapp",
    icon: "MessagesSquare",
    shortDescription:
      "Turn any message — with line breaks, emojis and links intact — into a shareable WhatsApp link for broadcasts and campaigns.",
    description: [
      "Sometimes the message is the campaign: a promo announcement, an event invitation, a job advert you want people to forward to their groups. Typing the same broadcast text over and over is error-prone, and WhatsApp silently strips naive copy-pasted URLs' formatting. This generator converts any text — multi-line, emoji-rich, containing links — into a properly encoded WhatsApp link that opens with the message ready to send.",
      "With a phone number attached, the link opens a chat with that specific recipient and the message pre-loaded. Without one, it becomes a 'share to WhatsApp' link that lets each person choose which chat or group to forward it to — ideal for 'forward to 5 friends' style campaigns. Line breaks are preserved exactly as you typed them.",
    ],
    howTo: [
      "Type or paste your message into the editor (multi-line is fully supported).",
      "Optionally attach a phone number to target one recipient; leave it empty to let people choose the chat.",
      "Copy the generated link or use the share button to test it.",
      "Paste the link into your status, bio, email, SMS or website.",
    ],
    faqs: [
      {
        q: "What is the difference between this and the direct chat link generator?",
        a: "The direct chat generator starts from a phone number. This one starts from the message itself — perfect for campaigns where the text matters more than the recipient.",
      },
      {
        q: "Are line breaks and emojis preserved?",
        a: "Yes. The message is properly URL-encoded, so line breaks, emojis and special characters arrive exactly as you typed them.",
      },
      {
        q: "Is there a message length limit?",
        a: "WhatsApp itself handles very long texts, but some apps shorten extremely long URLs. For campaigns, keep the message concise and put details behind a normal link inside the message.",
      },
    ],
    related: ["whatsapp-chat-link-generator", "qr-code-generator", "phone-number-formatter"],
    keywords: ["whatsapp message link", "share on whatsapp", "whatsapp campaign", "broadcast link"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "phone-number-formatter",
    name: "Nigerian Phone Number Formatter",
    component: "phone-formatter",
    category: "whatsapp",
    icon: "Phone",
    shortDescription:
      "Reformat any Nigerian phone number into local, international, E.164 and dashed styles — and detect the network instantly.",
    description: [
      "Nigerians write the same phone number a dozen ways: 0803 123 4567 on a contact sheet, +2348031234567 for international clients, 2348031234567 for APIs and payment gateways that insist on digits without the plus. Typing mistakes creep in at every conversion, and a single wrong digit on a bank form or delivery address means a lost call, a failed verification or a missed delivery.",
      "Paste any format — spaces, dashes, brackets, 00234 or +234 prefixes — and this tool instantly renders the number in every standard style with one-tap copy for each. It validates the number against Nigerian numbering conventions, flags whether it is a mobile line, and identifies the likely network (MTN, Glo, Airtel or 9mobile) from the prefix allocation — handy before you commit to a bundle-specific promo code.",
    ],
    howTo: [
      "Type or paste the number in any format you have.",
      "Check the validation result and detected network.",
      "Copy the format you need — local, international, E.164, dashed or digits-only.",
      "Paste the copied value into your form, spreadsheet or app.",
    ],
    faqs: [
      {
        q: "Which format do banks and APIs usually need?",
        a: "Most payment and verification APIs expect E.164 (+2348031234567) or plain international digits without the plus (2348031234567). The tool gives you both.",
      },
      {
        q: "How does the network detection work?",
        a: "It matches the number's prefix against published NCC allocations for the major networks. Ported numbers will show the original network, so treat the result as a strong hint.",
      },
      {
        q: "Does it work for landlines?",
        a: "It formats any valid 10-digit Nigerian number. Mobile validation and network detection apply to mobile prefixes (070x–091x).",
      },
    ],
    related: ["whatsapp-chat-link-generator", "whatsapp-message-link-generator", "qr-code-generator"],
    keywords: ["phone number formatter", "nigerian phone format", "e.164", "network checker", "mtn glo airtel 9mobile"],
    addedAt: "2026-11-08",
    popular: false,
    recent: true,
  },

  // ------------------------------------------------------------------ CAREER
  {
    slug: "cv-builder",
    name: "Professional CV Builder",
    component: "cv-builder",
    category: "career",
    icon: "User",
    shortDescription:
      "Build a clean, professional CV with multiple templates and export a real PDF — your data stays on your device.",
    description: [
      "Recruiters in Lagos, Abuja and Port Harcourt spend seconds on a first CV pass, so presentation matters as much as content. This builder walks you through every section that matters — personal details, professional summary, work experience, education, skills and referees — and lays it all out in professionally designed templates with consistent typography and spacing. Switch templates with one click to see your same information in a different visual style.",
      "Everything happens in your browser: your details never touch a server, which matters because a CV contains your phone number, address history and work history. Your progress saves automatically on your device, so you can refine it over several sittings. When you are happy, export a real PDF file ready for Jobberman, LinkedIn applications and email submissions.",
    ],
    howTo: [
      "Fill in your personal details, summary, experience, education and skills.",
      "Try the 'Load sample' button first if you want to see the layout with example data.",
      "Switch templates until the style matches the role you are applying for.",
      "Click 'Download PDF' to export a print-ready CV file.",
    ],
    faqs: [
      {
        q: "Is my information uploaded anywhere?",
        a: "No. The CV is composed and rendered entirely in your browser and saved only in your own device storage. Nothing is transmitted to us.",
      },
      {
        q: "Which template should I choose?",
        a: "Modern suits tech, marketing and creative roles; Classic is the safe choice for banking, government and formal sectors; Compact fits early-career applicants with shorter histories.",
      },
      {
        q: "Can I edit the CV later?",
        a: "Yes — your draft autosaves in your browser, so reopening the tool brings back your last version. You can also download repeatedly as your experience grows.",
      },
    ],
    related: ["cover-letter-builder", "bio-generator", "word-counter"],
    keywords: ["cv builder", "resume builder", "free cv nigeria", "cv pdf", "jobberman"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "cover-letter-builder",
    name: "Cover Letter Builder",
    component: "cover-letter",
    category: "career",
    icon: "Mail",
    shortDescription:
      "Write a polished, one-page cover letter tailored to any role and export it as a professional PDF.",
    description: [
      "A cover letter is your one chance to speak directly to the hiring manager before they meet you — yet most applicants send either nothing or a generic paragraph pasted to every employer. This builder gives your letter a professional structure: proper letterhead with your contact details, the recipient block, a strong opening that names the role, body paragraphs that connect your experience to the position, and a confident close.",
      "A draft generator helps you start from a solid skeleton based on the role, company and your key selling points, which you then edit freely in the editor — the letter stays yours, in your voice. Export produces a clean, correctly formatted PDF that attaches neatly alongside your CV from the CV builder.",
    ],
    howTo: [
      "Enter your details and the recipient's name, company and role.",
      "Use 'Generate a draft' to get a structured starting letter, then edit it in your own voice.",
      "Review the live preview to check length and formatting.",
      "Download the PDF and attach it with your CV.",
    ],
    faqs: [
      {
        q: "How long should a cover letter be?",
        a: "One page, three to four short paragraphs. The preview helps you keep it tight — anything longer usually goes unread.",
      },
      {
        q: "Should the letter repeat my CV?",
        a: "No. Pick the one or two achievements most relevant to this specific role and tell the story behind them. Your CV lists facts; the letter connects them to this employer.",
      },
      {
        q: "Can I reuse the letter for different applications?",
        a: "Yes — edit the company and role fields and regenerate the draft, keeping your strongest paragraphs. Save each version as you apply.",
      },
    ],
    related: ["cv-builder", "bio-generator", "word-counter"],
    keywords: ["cover letter builder", "cover letter template", "job application nigeria", "cover letter pdf"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "bio-generator",
    name: "Professional Bio Generator",
    component: "bio-generator",
    category: "career",
    icon: "Sparkles",
    shortDescription:
      "Generate polished professional bios for LinkedIn, company pages, conference decks and social media — in your chosen tone and length.",
    description: [
      "'Tell us about yourself' appears everywhere: LinkedIn headlines, company team pages, speaker profiles, WhatsApp business intros, freelance marketplaces. Writing about yourself in the third person without sounding stiff — or the first person without sounding boastful — is genuinely hard, which is why so many profiles end with an unfinished sentence or a bare job title.",
      "This generator takes the facts you supply — your name, role, experience, skills and proudest achievement — and assembles several ready-to-use versions: a formal third-person bio for company and conference use, a warmer first-person version for LinkedIn, and a punchy short bio for social handles. Everything is generated on your device from your inputs; you choose, edit and use the versions you like.",
    ],
    howTo: [
      "Fill in your name, role, years of experience, key skills and a notable achievement.",
      "Choose the tone (formal or friendly) and pronoun style (first or third person).",
      "Generate to see short, medium and long bio variants.",
      "Copy your favourite versions and refine them in your own voice.",
    ],
    faqs: [
      {
        q: "Are the bios sent to a server or an AI service?",
        a: "No. The bios are assembled entirely on your device from structured templates and your inputs. Nothing leaves your browser.",
      },
      {
        q: "Which version should I use on LinkedIn?",
        a: "The first-person friendly version usually reads best on LinkedIn; the formal third-person version suits company 'About' pages and speaker introductions.",
      },
      {
        q: "Can I edit the generated text?",
        a: "Please do — the generator gives you a strong starting point, and a final personal touch makes it authentically yours.",
      },
    ],
    related: ["cv-builder", "cover-letter-builder", "word-counter"],
    keywords: ["bio generator", "professional bio", "linkedin summary", "about me"],
    addedAt: "2026-11-20",
    popular: false,
    recent: true,
  },

  // ------------------------------------------------------------------ DOCUMENT
  {
    slug: "image-to-pdf",
    name: "Image to PDF Converter",
    component: "image-to-pdf",
    category: "document",
    icon: "Images",
    shortDescription:
      "Combine JPG, PNG and WebP images into a single multi-page PDF — perfect for documents, receipts and scanned pages.",
    description: [
      "Schools ask for scanned certificates, banks want signed documents, landlords request passport photos with tenancy forms — almost always 'as a single PDF'. Taking photos with your phone is easy; turning them into one tidy PDF on a phone is the painful part, and online converters that upload your documents to unknown servers add a privacy problem on top.",
      "This converter processes everything inside your browser: your images are never uploaded anywhere. Add as many images as you need, drag them into the right order, choose page size (A4, Letter or fit-to-image) and margins, and download one clean multi-page PDF. Photographed documents come out looking like properly scanned pages.",
    ],
    howTo: [
      "Select or drag your images (JPG, PNG, WebP) in any order.",
      "Arrange pages with the move up/down controls and remove any mistakes.",
      "Choose page size, orientation and margins.",
      "Click 'Convert to PDF' and download your document.",
    ],
    faqs: [
      {
        q: "Are my documents uploaded to a server?",
        a: "No. Conversion happens entirely in your browser using local processing — the files never leave your device, making it safe for IDs and sensitive documents.",
      },
      {
        q: "Which image formats are supported?",
        a: "JPG/JPEG and PNG natively; WebP and other browser-supported formats are automatically converted before embedding.",
      },
      {
        q: "How many images can I include?",
        a: "There is no hard limit, but very large sets are limited by your device memory. For phones, batches of up to about 30 photos work comfortably.",
      },
    ],
    related: ["pdf-merger", "image-compressor", "receipt-generator"],
    keywords: ["image to pdf", "jpg to pdf", "png to pdf", "scan to pdf", "combine images"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "pdf-merger",
    name: "PDF Merger",
    component: "pdf-merger",
    category: "document",
    icon: "Merge",
    shortDescription:
      "Merge multiple PDF files into one document, in your chosen order — right in your browser, with nothing uploaded.",
    description: [
      "Application packs, tender submissions and school forms routinely demand 'one combined PDF': certificates here, statement of result there, receipt pages in between. Sending three separate attachments or resorting to unfamiliar software wastes time and risks pages arriving in the wrong order. Tip: convert photographed pages with the image-to-PDF converter first, then merge everything here in a single step.",
      "This merger joins any number of PDFs into a single file, entirely on your device. Add your files, arrange the order with the up/down controls, merge and download. The tool verifies each file is a real PDF before starting and gives clear errors instead of corrupt output if something is off.",
    ],
    howTo: [
      "Select two or more PDF files from your device.",
      "Arrange them in the order you want them to appear.",
      "Click 'Merge PDFs' — processing happens locally.",
      "Download your combined document.",
    ],
    faqs: [
      {
        q: "Is there a file size limit?",
        a: "No artificial limit — the constraint is your device memory. Typical document batches (even 50+ MB total) merge comfortably on modern phones.",
      },
      {
        q: "Will bookmarks and forms survive the merge?",
        a: "Page content, images and text carry over faithfully. Interactive form fields and bookmarks may be flattened — check the output for form-heavy documents.",
      },
      {
        q: "Are my files uploaded anywhere?",
        a: "Never. Merging runs locally in your browser, so confidential documents stay confidential.",
      },
    ],
    related: ["image-to-pdf", "image-compressor", "word-counter"],
    keywords: ["merge pdf", "combine pdf", "join pdf files", "pdf combiner"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "image-compressor",
    name: "Image Compressor",
    component: "image-compressor",
    category: "document",
    icon: "Minimize2",
    shortDescription:
      "Shrink JPG, PNG and WebP images to a target size with a quality slider — see exactly how much you saved, before downloading.",
    description: [
      "Portal upload limits are the bane of Nigerian applicants: 'file must not exceed 500KB' meets a phone photo that is 4MB. Data costs matter too — every unoptimised image on your WhatsApp status or website is bandwidth you paid for. This compressor resizes and re-encodes images right in your browser with a live quality slider, so you can hit an exact size target while keeping the picture acceptable.",
      "You see the original size, the compressed size and the percentage saved for each file before downloading, and you can batch-process several images in one pass. Photos compress beautifully as JPEG; graphics with flat colours do better as WebP or PNG. Your originals are never modified or uploaded.",
    ],
    howTo: [
      "Select one or more images from your device.",
      "Set the quality level, maximum width and output format.",
      "Click compress and compare the before/after sizes in the results table.",
      "Download the compressed images you are happy with.",
    ],
    faqs: [
      {
        q: "How small can I get a photo?",
        a: "Phone photos typically shrink 70–90% at quality 60–75 with little visible change. Reduce the maximum width as well for extreme targets like passport-photo uploads.",
      },
      {
        q: "Will compression damage my original file?",
        a: "No. Compression writes a new file to your downloads — your original stays untouched on your device.",
      },
      {
        q: "Which output format should I choose?",
        a: "JPEG for photographs, WebP for the smallest general-purpose files, PNG when you need transparency preserved.",
      },
    ],
    related: ["image-to-pdf", "pdf-merger", "qr-code-generator"],
    keywords: ["image compressor", "compress jpg", "reduce image size", "resize image", "500kb"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "word-counter",
    name: "Word and Character Counter",
    component: "word-counter",
    category: "document",
    icon: "Type",
    shortDescription:
      "Count words, characters, sentences and reading time live — plus keyword density for essays, applications and social posts.",
    description: [
      "Every serious document has a length rule: personal statements demand 500 words, abstracts cap at 250, scholarship essays specify characters not words, and SMS campaigns count every character twice. Guessing is stressful and often costly; this counter updates live as you type, showing words, characters with and without spaces, sentences, paragraphs, estimated reading time and speaking time at a glance.",
      "A keyword density table reveals which words dominate your text — useful for catching accidental repetition in essays and for checking that a job application actually mentions the skills in the advert. Nothing is uploaded; the text stays in your browser until you clear it.",
    ],
    howTo: [
      "Type or paste your text into the editor.",
      "Watch the statistics update live as you write or edit.",
      "Check the keyword table to spot over-used words.",
      "Use clear or copy buttons to manage your text and counts.",
    ],
    faqs: [
      {
        q: "Do spaces count as characters?",
        a: "Both counts are shown: characters with spaces (what SMS and some forms count) and characters without spaces (what abstracts often specify).",
      },
      {
        q: "How is reading time estimated?",
        a: "At roughly 200 words per minute for silent reading and 130 words per minute for speaking — the standard ranges used for web content.",
      },
      {
        q: "Is my text stored or uploaded?",
        a: "No. The counting happens in your browser and nothing is transmitted. Clearing the editor removes the text entirely.",
      },
    ],
    related: ["cv-builder", "cover-letter-builder", "bio-generator"],
    keywords: ["word counter", "character counter", "keyword density", "reading time"],
    addedAt: "2026-10-12",
    popular: false,
  },

  // ------------------------------------------------------------------ BUSINESS
  {
    slug: "receipt-generator",
    name: "Professional Receipt Generator",
    component: "receipt",
    category: "business",
    icon: "ReceiptText",
    shortDescription:
      "Issue clean, professional payment receipts with amounts in words, tax lines and your business details — exported as PDF.",
    description: [
      "A handwritten receipt on a torn notebook page does not inspire confidence, and it creates headaches at tax time. This generator produces a properly laid-out payment receipt: your business name and contact details, receipt number, date, customer name, itemised lines with quantities and amounts, optional tax and discount, amount paid and change due — plus the amount in words that Nigerian customers and accountants expect on every serious receipt.",
      "Save your business profile once and every future receipt pre-fills automatically. Export produces a crisp PDF you can print, WhatsApp to the customer or file for your records. The receipt is generated on your device; no account and no monthly subscription, unlike invoicing apps that gate basic receipts behind a paywall.",
    ],
    howTo: [
      "Fill in your business details once — they autosave for next time.",
      "Add the receipt number, date, customer and item lines.",
      "Add optional tax, discount, amount paid and notes.",
      "Download the PDF receipt or print it directly.",
    ],
    faqs: [
      {
        q: "Can I add VAT to a receipt?",
        a: "Yes — enter your VAT percentage and the calculator adds the tax line, showing net, VAT and total, matching your invoices from the invoice generator.",
      },
      {
        q: "Why is the amount written in words?",
        a: "Amounts in words prevent tampering and are standard practice on Nigerian receipts and financial documents — the tool writes it for you automatically.",
      },
      {
        q: "Will my business details be remembered?",
        a: "Yes, they autosave in your browser's local storage on your device only — nothing is uploaded, and clearing your browser data resets them.",
      },
    ],
    related: ["invoice-generator", "business-profit-calculator", "price-markup-calculator"],
    keywords: ["receipt generator", "payment receipt", "receipt pdf", "business receipt nigeria"],
    addedAt: "2026-10-12",
    popular: true,
  },
  {
    slug: "invoice-generator",
    name: "Simple Invoice Generator",
    component: "invoice",
    category: "business",
    icon: "FileText",
    shortDescription:
      "Create professional invoices with line items, tax, due dates and bank details — export a clean PDF in seconds.",
    description: [
      "Getting paid on time starts with looking like a business that gets paid on time. This invoice generator produces a properly structured invoice: your business header, the client's details, a unique invoice number, issue and due dates, itemised lines, tax, notes and payment terms, and a bank details block so the client can transfer without asking 'what is your account number?' for the fifth time.",
      "Save your business profile and bank details once; every invoice after that is a two-minute job. The export is a print-ready PDF you can email, print or WhatsApp. Because everything is generated locally in your browser, your client list and pricing stay private — there is no server holding your business data hostage behind a subscription.",
    ],
    howTo: [
      "Fill in your business details (they autosave for future invoices).",
      "Add the client, dates and line items with quantities and unit prices.",
      "Include tax, payment terms, notes and your bank details.",
      "Download the PDF invoice and send it to your client.",
    ],
    faqs: [
      {
        q: "Is the invoice legally valid?",
        a: "It is a professional commercial document like one from any invoicing software. For tax purposes, follow FIRS invoicing requirements that apply to your business size and sector.",
      },
      {
        q: "Can clients pay by bank transfer?",
        a: "Yes — the bank details block prints on the invoice, so your account name, number and bank appear right where the client reads the total.",
      },
      {
        q: "How do I number my invoices?",
        a: "The tool suggests an incremental number you can edit. Many Nigerian businesses use a prefix and year, e.g. INV-2026-001 — the field is yours to control.",
      },
    ],
    related: ["receipt-generator", "business-profit-calculator", "vat-calculator"],
    keywords: ["invoice generator", "free invoice", "invoice pdf", "business invoice nigeria"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "business-profit-calculator",
    name: "Business Profit Calculator",
    component: "profit",
    category: "business",
    icon: "Coins",
    shortDescription:
      "Work out gross profit, operating profit and net profit with margins — see what your revenue really leaves behind.",
    description: [
      "Revenue is vanity, profit is sanity. Many Nigerian small businesses know exactly what they sold last month but could not say what they actually earned after costs — and that blind spot is why some busy shops still close down. This calculator walks your numbers through the standard profit ladder: revenue minus cost of goods gives gross profit and margin; subtracting operating expenses gives operating profit; then tax produces the net profit that matters.",
      "The margin percentages are where the insight lives — a 20% net margin on ₦500,000 of revenue beats a 5% margin on ₦2,000,000 with half the stress. Run your numbers monthly and the trends will tell you whether your pricing (check the markup calculator) and your costs are moving in the right direction.",
    ],
    howTo: [
      "Enter your total revenue for the period.",
      "Enter cost of goods sold — what the goods or direct delivery cost you.",
      "Add operating expenses like rent, staff, data, transport and power.",
      "Enter your tax rate if applicable and read the full profit breakdown.",
    ],
    faqs: [
      {
        q: "What counts as cost of goods sold?",
        a: "The direct cost of what you sold: stock purchases, raw materials, direct production costs. Rent, salaries and utilities belong in operating expenses.",
      },
      {
        q: "What is a good profit margin?",
        a: "It varies hugely by industry — retail often runs thin margins while services run high. What matters is your trend over time and whether net margin covers your goals.",
      },
      {
        q: "Can I use it for a side hustle?",
        a: "Absolutely — it works the same for one person selling online as for a limited company. Just enter the period's figures.",
      },
    ],
    related: ["price-markup-calculator", "loan-repayment-estimator", "invoice-generator"],
    keywords: ["profit calculator", "gross profit", "net profit", "profit margin", "business calculator"],
    addedAt: "2026-10-12",
    popular: false,
  },
  {
    slug: "qr-code-generator",
    name: "QR Code Generator",
    component: "qr-code",
    category: "business",
    icon: "QrCode",
    shortDescription:
      "Create QR codes for links, Wi-Fi, payments messages, phone numbers and more — download as PNG or SVG for print.",
    description: [
      "A QR code on your flyer, table tent, receipt or shop wall turns a physical glance into a digital action: open your menu, join your Wi-Fi, visit your shop link, dial your number. This generator creates clean, high-contrast QR codes that scan reliably from phone cameras, with presets that build correctly formatted content for common Nigerian use cases.",
      "Choose a size and error-correction level suited to your use — higher error correction survives logos, stains and sun-faded print. Download PNG for screens or SVG for print shops, who will thank you for a vector file. The code is generated on your device; the content it encodes is whatever you typed, nothing more.",
    ],
    howTo: [
      "Pick a preset: URL, plain text, Wi-Fi, phone, SMS or email.",
      "Fill in the fields for your chosen preset.",
      "Adjust size, colours and error-correction level if needed.",
      "Download the PNG for screens or SVG for professional printing.",
    ],
    faqs: [
      {
        q: "Do these QR codes ever expire?",
        a: "No. The data is encoded directly into the image — there is no redirect service that can shut down. Whatever you encode keeps working.",
      },
      {
        q: "What error-correction level should I use?",
        a: "Level M suits most uses; choose H for codes that will be printed small, on fabric, or in places where damage is likely.",
      },
      {
        q: "Can I make a Wi-Fi QR for my shop?",
        a: "Yes — choose the Wi-Fi preset, enter your network name and password, and print the result. Guests scan it and connect without you dictating passwords.",
      },
    ],
    related: ["whatsapp-chat-link-generator", "image-compressor", "phone-number-formatter"],
    keywords: ["qr code generator", "free qr code", "wifi qr code", "qr code png svg"],
    addedAt: "2026-10-12",
    popular: true,
  },
];

export const TOOL_MAP = new Map(TOOLS.map((t) => [t.slug, t]));
