// ---------------------------------------------------------------
// Ek jagah saari settings. Kuch badalna ho to yahin badlo.
// ---------------------------------------------------------------
export const SITE = {
  url: 'https://sunilbishnoi.co.in',
  brand: 'Sunil Bishnoi',
  tagline: 'Websites for small businesses, clinics & companies',
  email: 'hello@sunilbishnoi.co.in',
  // Apna WhatsApp number country code ke saath, bina + ke (e.g. '919876543210').
  // Khaali rakha to WhatsApp buttons nahi dikhenge.
  whatsapp: '',
  city: 'Rajasthan, India',
  // Cloudflare Turnstile site key (public). Khaali = widget off.
  turnstileSiteKey: '',
};

// Har industry ka ek SEO landing page banta hai: /<slug>/
export const INDUSTRIES = [
  {
    slug: 'clinic-website',
    icon: '🩺',
    name: 'Clinics & Doctors',
    short: 'Appointment form, doctor profile, timings, Google Maps.',
    title: 'Clinic & Doctor Website Design in India',
    h1: 'Clinic website jo patients ko appointment tak laaye',
    intro: 'Patients ab doctor ko Google pe dhoondhte hain. Ek fast, trustworthy clinic website aapko "doctor near me" searches mein dikhati hai aur phone ki jagah online appointment leti hai.',
    pains: ['Patients ko timings aur location pata nahi chalti', 'Saari appointments phone pe — staff busy', 'Google pe reviews hain par website nahi, trust kam', 'Practo / Justdial pe commission dena padta hai'],
    features: ['Online appointment form (seedha aapke email/WhatsApp pe)', 'Doctor profile, degrees, experience', 'Services & treatments page', 'Clinic timings, Google Maps, one-tap call', 'Patient reviews section', 'Medical schema markup (Google rich results)', 'Fully Managed plan mein: appointments database + monthly report'],
    faq: [['Kya patients online appointment book kar sakte hain?', 'Haan. Form ka har submission aapko turant email aur (optional) WhatsApp pe milta hai, aur Managed plan mein database mein save hota hai.'], ['Kitne din mein website ready hogi?', 'Basic clinic website 3–5 din mein, multi-doctor / multi-branch 7–10 din mein.']],
  },
  {
    slug: 'restaurant-website',
    icon: '🍛',
    name: 'Street Food, Cafe & Restaurant',
    short: 'Digital menu, WhatsApp order, photos, Maps.',
    title: 'Restaurant, Cafe & Street Food Website Design',
    h1: 'Aapke dhaabe / cafe ka apna digital menu aur website',
    intro: 'Zomato-Swiggy ka 25–30% commission bachao. Apni website se customers seedha WhatsApp pe order karein, menu dekhein aur Google Maps se aap tak pahunchein.',
    pains: ['Aggregator apps ka bhaari commission', 'Menu change hota hai par customers ko pata nahi', 'Google Maps pe photos aur timing purani', 'Instagram followers hain par order nahi aate'],
    features: ['Mobile-friendly digital menu (QR code ke saath)', 'WhatsApp pe direct order button', 'Food photo gallery', 'Timings, location, one-tap call', 'Offers / combo banner', '₹4,999 se shuru — chhote thele ke liye bhi'],
    faq: [['Mere paas sirf ek thela hai, kya website ka fayda hai?', 'Haan. Ek single-page site + QR menu + Google Maps link se naye customers aate hain aur regular customers WhatsApp pe order karte hain.'], ['Menu kaun update karega?', 'Build & Handover mein aap khud (simple editing). Managed plan mein aap WhatsApp pe bhejo, hum update kar denge.']],
  },
  {
    slug: 'shop-website',
    icon: '🛍️',
    name: 'Shops & Retail',
    short: 'Product catalogue, WhatsApp enquiry, offers.',
    title: 'Shop & Retail Store Website Design in India',
    h1: 'Dukaan ka online catalogue — 24×7 khuli dukaan',
    intro: 'Customer aapki dukaan aane se pehle online check karta hai. Product catalogue website se woh range, price aur offers dekhkar seedha WhatsApp pe enquiry karta hai.',
    pains: ['Customers ko pata nahi kya-kya milta hai', 'Har customer ko photos alag se bhejni padti hain', 'Online competitors se business kam ho raha hai'],
    features: ['Product catalogue with categories', 'Har product pe WhatsApp enquiry', 'Offers & new arrivals section', 'Store location, timing, Google Maps', 'Optional: online payment (Razorpay)'],
    faq: [['Kya online payment bhi le sakte hain?', 'Haan, Razorpay / UPI payment link add ho sakta hai.'], ['Kitne products daal sakte hain?', 'Catalogue mein jitne chahiye — 10 se 1000+ tak.']],
  },
  {
    slug: 'salon-gym-coaching-website',
    icon: '💇',
    name: 'Salon, Gym & Coaching',
    short: 'Packages, gallery, booking & lead forms.',
    title: 'Salon, Gym & Coaching Institute Website Design',
    h1: 'Salon, gym ya coaching ke liye leads laane wali website',
    intro: 'Packages, results aur reviews ek jagah dikhao. Booking / enquiry form se har lead aapke paas aaye — koi miss na ho.',
    pains: ['Instagram pe DMs miss ho jaate hain', 'Packages aur fees baar-baar batani padti hain', 'Naye area ke customers tak pahunch nahi'],
    features: ['Packages / batches / fees page', 'Before-after & results gallery', 'Booking / demo-class form', 'Trainer / faculty profiles', 'Reviews & testimonials'],
    faq: [['Kya batch timings dikha sakte hain?', 'Haan, timetable page bana dete hain jo aap ya hum update kar sakte hain.']],
  },
  {
    slug: 'company-website',
    icon: '🏢',
    name: 'Companies & Manufacturers',
    short: 'Multi-page site, product catalogue, B2B enquiries.',
    title: 'Corporate & Company Website Design in India',
    h1: 'Company website jo B2B buyers ka trust jeete',
    intro: 'Buyers, investors aur talent — sab pehle aapki website dekhte hain. Professional multi-page website, product catalogue aur enquiry system se aapka brand bade players jaisa dikhta hai.',
    pains: ['Purani / slow website se image kharab', 'IndiaMART pe bharosa, khud ki leads nahi', 'Catalogue PDF email karna padta hai'],
    features: ['Multi-page site (About, Products, Industries, Careers, Contact)', 'Product catalogue + downloadable brochures', 'Enquiry CRM (database + email alerts)', 'Hindi + English (multi-language)', 'Advanced SEO & Google Search Console setup', 'Security hardening & 99.9% uptime on Cloudflare'],
    faq: [['Kya purani website ko naya bana sakte hain?', 'Haan, content aur SEO rankings bachaate hue migrate karte hain.'], ['Kya company email (Zoho / Google Workspace) bhi set karoge?', 'Haan, domain email, SPF/DKIM/DMARC sab set karte hain.']],
  },
];
