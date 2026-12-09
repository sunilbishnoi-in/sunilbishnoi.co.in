// ---------------------------------------------------------------
// All site settings and page content in one place.
// ---------------------------------------------------------------
export const SITE = {
  url: 'https://sunilbishnoi.co.in',
  brand: 'Sunil Bishnoi',
  role: 'Web developer',
  email: 'hello@sunilbishnoi.co.in',
  // WhatsApp number with country code, digits only (e.g. '919876543210'). Empty = WhatsApp links hidden.
  whatsapp: '',
  region: 'Rajasthan, India',
  // Cloudflare Turnstile public site key. Empty = widget off.
  turnstileSiteKey: '',
};

// Must match BUSINESS_TYPES in functions/api/lead.js
export const BUSINESS_TYPES = [
  'Food stall, cafe or restaurant',
  'Clinic or doctor',
  'Shop or retail',
  'Salon, gym or coaching',
  'Company or manufacturer',
  'Something else',
];

// One landing page per industry: /<slug>/
export const INDUSTRIES = [
  {
    slug: 'restaurant-website',
    name: 'Food stalls, cafes & restaurants',
    short: 'A menu people can open on their phone, a WhatsApp order button, and your spot on Google Maps.',
    type: 'Food stall, cafe or restaurant',
    title: 'Website for Restaurants, Cafes & Food Stalls',
    h1: 'A website for your food stall, cafe or restaurant',
    intro: 'Delivery apps take 25–30% of every order. A simple site with your menu and a WhatsApp button lets regulars order from you directly, and helps new customers find you on Google Maps.',
    problems: ['Delivery apps take a large cut of every order', 'Your menu and prices change, but your Google listing doesn’t', 'People follow you on Instagram but don’t know how to order'],
    includes: ['Phone-friendly menu with prices, plus a printable QR code', 'WhatsApp “Order now” button that opens a pre-filled message', 'Opening hours, location map and one-tap call', 'Photo gallery of your best dishes', 'Offers banner you can change any time'],
    faq: [['I only have a small stall. Is a website worth it?', 'Usually, yes. A one-page site, a QR menu at the counter and a correct Google Maps listing bring in new customers and make repeat orders easier. It starts at ₹4,999.'], ['Who updates the menu?', 'On the one-time plan you can edit it yourself (I show you how). On the managed plan you send me the change on WhatsApp and I update it the same day.']],
  },
  {
    slug: 'clinic-website',
    name: 'Clinics & doctors',
    short: 'Doctor profile, timings, an appointment request form, and clear directions.',
    type: 'Clinic or doctor',
    title: 'Website for Clinics, Doctors & Dentists',
    h1: 'A clinic website patients can trust',
    intro: 'Most patients search for a doctor on Google before they call. A clear site with your qualifications, timings and an appointment form gets you found, and takes pressure off the reception phone.',
    problems: ['Patients call just to ask timings and location', 'Every appointment comes in by phone', 'Listing platforms charge per lead'],
    includes: ['Appointment request form (sent to your email instantly)', 'Doctor profile: qualifications, experience, registration number', 'Treatments and services pages', 'Timings, map and one-tap call', 'Medical structured data so Google shows your details properly'],
    faq: [['Can patients book online?', 'They send an appointment request with their preferred time. You get it by email straight away and confirm by phone or WhatsApp.'], ['How long does it take?', 'A single-doctor clinic site takes 4–6 days. Multi-doctor or multi-branch sites take 1–2 weeks.']],
  },
  {
    slug: 'shop-website',
    name: 'Shops & retail',
    short: 'A product catalogue with prices, so customers know what you stock before they visit.',
    type: 'Shop or retail',
    title: 'Website for Shops & Retail Stores',
    h1: 'Show your whole shop, online',
    intro: 'Customers check online before they walk in. A catalogue site shows your range and prices, and every product has a button to ask about it on WhatsApp.',
    problems: ['Sending the same product photos to every customer', 'Customers don’t know what you stock', 'Losing sales to online stores'],
    includes: ['Product catalogue by category', 'WhatsApp enquiry button on every product', 'New arrivals and offers', 'Store hours, map and directions', 'Optional UPI / Razorpay payment link'],
    faq: [['Can I take payments?', 'Yes. A UPI or Razorpay payment link can be added to any product or to the whole site.'], ['How many products can I add?', 'As many as you need. Most shops start with 20–100.']],
  },
  {
    slug: 'salon-gym-coaching-website',
    name: 'Salons, gyms & coaching',
    short: 'Packages, fees and batch timings on one page, with a booking form that doesn’t get lost in DMs.',
    type: 'Salon, gym or coaching',
    title: 'Website for Salons, Gyms & Coaching Centres',
    h1: 'Stop answering the same questions in DMs',
    intro: 'Put your packages, fees, timings and results on one page. Enquiries come to your inbox through a form, so none get lost.',
    problems: ['Instagram DMs get missed', 'Explaining fees and batches over and over', 'Hard to reach people outside your area'],
    includes: ['Packages, fees and batch timetable', 'Booking / demo-class request form', 'Trainer or faculty profiles', 'Results and photo gallery', 'Reviews from Google shown on the page'],
    faq: [['Can I change batch timings myself?', 'Yes, or send them to me if you are on the managed plan.']],
  },
  {
    slug: 'company-website',
    name: 'Companies & manufacturers',
    short: 'A proper multi-page site with your products, brochures and an enquiry system that records every lead.',
    type: 'Company or manufacturer',
    title: 'Company & Manufacturer Website Development',
    h1: 'A company website that holds up to scrutiny',
    intro: 'Buyers, partners and job applicants all check your website. A fast, well-organised site with a product catalogue and a proper enquiry system makes you look as serious as you are.',
    problems: ['An old or slow website', 'Relying on marketplaces for every enquiry', 'Emailing PDF catalogues by hand'],
    includes: ['About, products, industries, careers and contact pages', 'Product catalogue with downloadable brochures', 'Enquiry database with email alerts', 'English + Hindi if needed', 'Search Console, sitemap and structured data set up'],
    faq: [['Can you rebuild our existing site?', 'Yes. I keep your existing page addresses working so you don’t lose Google rankings.'], ['Do you set up company email?', 'Yes — Zoho or Google Workspace, with SPF, DKIM and DMARC so your mail doesn’t land in spam.']],
  },
];
