// Additions on top of data.mjs: an Automobile group (3 industries), customer words for the
// FAQs, and the text each industry's laptop dashboard shows. Numbers in the dashboards are
// sample figures, like on the homepage.
import { IC, G as G0, PLAN, D as D0 } from './data.mjs';

export { IC, PLAN };

export const G = { ...G0, auto: 'Automobile' };

const AUTO = [
  {
    s: 'car-dealers', n: 'Car and bike showrooms', g: 'auto', i: 'car', plan: 'Business',
    k: 'car showroom bike showroom two wheeler dealer used cars second hand cars automobile dealer',
    t: 'Show every model and offer online, and follow up every test drive enquiry on time.',
    p: ['Buyers ask the same questions about price, EMI and colours on the phone all day', 'Test drive enquiries are forgotten after the first call', 'Stock, bookings and delivery dates live in different notebooks'],
    w: ['Models with photos, variants, colours and on-road price', 'Test drive booking with a preferred time', 'EMI calculator and finance enquiry', 'Exchange offer form for the old vehicle', 'Location, timings and a call button'],
    sw: ['Enquiry and test drive tracking for each salesperson', 'Bookings, payments and delivery dates', 'Stock of vehicles by model and colour'],
    a: ['Instant reply to a new enquiry with the brochure', 'Test drive reminder', 'Delivery day message', 'Review request after delivery'],
    pg: ['Home', 'New models', 'Used vehicles', 'Test drive', 'Finance and exchange', 'Contact'],
  },
  {
    s: 'garages', n: 'Garages and service centres', g: 'auto', i: 'car', plan: 'Business',
    k: 'garage car service centre bike service workshop mechanic car repair car wash denting painting',
    t: 'Service booking online, and reminders that bring vehicles back on time.',
    p: ['Customers forget when the next service is due', 'Job cards and bills are on paper', 'Owners keep calling to ask if the vehicle is ready'],
    w: ['Service booking with a pick-up option', 'Service price list for cars and bikes', 'Denting, painting and insurance claim help pages', 'Photos of the workshop and the team', 'Location, timings and a call button'],
    sw: ['Job cards and GST billing', 'Vehicle and service history by number plate', 'Spare parts stock'],
    a: ['Service due reminder', 'Vehicle ready message', 'Insurance renewal reminder', 'Review request after service'],
    pg: ['Home', 'Services', 'Book a service', 'Insurance claims', 'Contact'],
  },
  {
    s: 'auto-parts', n: 'Auto parts and accessories shops', g: 'auto', i: 'boxes', plan: 'Business',
    k: 'auto parts shop spare parts car accessories bike accessories tyres batteries lubricants',
    t: 'Let mechanics and car owners check parts and order on WhatsApp before they come in.',
    p: ['Mechanics call to ask whether a part is in stock', 'Credit given to garages is hard to keep track of', 'Popular parts run out without anyone noticing'],
    w: ['Parts and accessories catalogue by vehicle model', 'Order on WhatsApp with the part number', 'Brands you stock', 'Bulk prices for garages', 'Location, timings and a call button'],
    sw: ['Stock with reorder levels', 'Credit accounts for garages', 'GST billing'],
    a: ['Order received message', 'Payment due reminder for credit customers', 'Low stock alert to the owner', 'New arrivals message to regular buyers'],
    pg: ['Home', 'Parts catalogue', 'Accessories', 'For garages', 'Contact'],
  },
];

export const D = [...D0.filter((d) => d.s !== 'auto'), ...AUTO];

// What each business calls its customers, in the plural and as one business.
// c: customers, one: "a clinic", own: "my clinic"
const WORDS = {
  clinics: ['patients', 'a clinic', 'my clinic'],
  dental: ['patients', 'a dental clinic', 'my dental clinic'],
  labs: ['patients', 'a diagnostic lab', 'my lab'],
  pharmacy: ['customers', 'a pharmacy', 'my pharmacy'],
  restaurants: ['diners', 'a restaurant or café', 'my restaurant'],
  retail: ['customers', 'a shop', 'my shop'],
  ecommerce: ['buyers', 'an online store', 'my online store'],
  coaching: ['students', 'a coaching institute', 'my coaching institute'],
  schools: ['parents', 'a school', 'my school'],
  salons: ['clients', 'a salon or spa', 'my salon'],
  gyms: ['members', 'a gym or fitness studio', 'my gym'],
  realestate: ['buyers', 'a real estate business', 'my real estate business'],
  hotels: ['guests', 'a hotel or homestay', 'my hotel'],
  travel: ['travellers', 'a travel agency', 'my travel agency'],
  professionals: ['clients', 'a professional practice', 'my practice'],
  events: ['clients', 'an events business', 'my events business'],
  manufacturing: ['buyers', 'a manufacturing unit', 'my factory'],
  wholesale: ['retailers', 'a wholesale or distribution business', 'my wholesale business'],
  construction: ['clients', 'a construction or interiors business', 'my construction business'],
  trusts: ['devotees and donors', 'a temple, trust or NGO', 'my trust'],
  'car-dealers': ['buyers', 'a car or bike showroom', 'my showroom'],
  garages: ['vehicle owners', 'a garage or service centre', 'my garage'],
  'auto-parts': ['mechanics and car owners', 'an auto parts shop', 'my parts shop'],
};

// Laptop dashboard text for each industry.
// b brand, o owner greeting, side [enquiries, bookings, stock], k3 third KPI, mix 4 labels,
// today title, slots, rows [time, name, what, status], won 2 sales
const DASH = {
  clinics: { b: 'CityCare Clinic', o: 'Dr. Mehta', side: ['Patients', 'Appointments', 'Medicines'], k3: 'Appointments', mix: ['Consultations', 'Procedures', 'Lab tests', 'Pharmacy'], today: 'Today’s appointments', rows: [['10:00', 'Priya S.', 'General check-up', 'ok'], ['11:30', 'Arjun K.', 'Follow-up visit', 'go'], ['1:00', 'Meena R.', 'Diabetes review', 'ok'], ['4:30', 'Vikram T.', 'Consultation', 'wt']] },
  dental: { b: 'SmileWorks Dental', o: 'Dr. Kapoor', side: ['Patients', 'Appointments', 'Supplies'], k3: 'Appointments', mix: ['Check-ups', 'Root canals', 'Braces', 'Cleaning'], today: 'Today’s chairs', rows: [['10:00', 'Priya S.', 'Cleaning', 'ok'], ['11:30', 'Arjun K.', 'Root canal, sitting 2', 'go'], ['1:00', 'Meena R.', 'Braces adjustment', 'ok'], ['4:30', 'Vikram T.', 'Check-up', 'wt']] },
  labs: { b: 'TrueTest Diagnostics', o: 'Dr. Rao', side: ['Patients', 'Home collections', 'Reagents'], k3: 'Tests done', mix: ['Blood tests', 'Health packages', 'Home collection', 'Imaging'], today: 'Today’s home collections', rows: [['7:00', 'Priya S.', 'Full body package', 'ok'], ['8:30', 'Arjun K.', 'Thyroid profile', 'go'], ['9:30', 'Meena R.', 'HbA1c', 'ok'], ['11:00', 'Vikram T.', 'Lipid profile', 'wt']] },
  pharmacy: { b: 'Jeevan Medicals', o: 'Rakesh', side: ['Orders', 'Home deliveries', 'Medicines'], k3: 'Home deliveries', mix: ['Prescriptions', 'OTC products', 'Wellness', 'Devices'], today: 'Today’s deliveries', rows: [['10:00', 'Priya S.', 'Monthly refill', 'ok'], ['11:30', 'Arjun K.', 'Prescription order', 'go'], ['1:00', 'Meena R.', 'BP monitor', 'ok'], ['4:30', 'Vikram T.', 'Refill reminder', 'wt']] },
  restaurants: { b: 'Spice Route Café', o: 'Amit', side: ['Orders', 'Table bookings', 'Kitchen stock'], k3: 'Table bookings', mix: ['Dine-in', 'Takeaway', 'Delivery', 'Catering'], today: 'Tonight’s tables', rows: [['7:00', 'Priya S.', 'Table for 4', 'ok'], ['7:30', 'Arjun K.', 'Birthday, table for 8', 'ok'], ['8:00', 'Meena R.', 'Table for 2', 'go'], ['9:00', 'Vikram T.', 'Table for 6', 'wt']] },
  retail: { b: 'Sharma Store', o: 'Mr. Sharma', side: ['Enquiries', 'WhatsApp orders', 'Stock'], k3: 'WhatsApp orders', mix: ['In store', 'WhatsApp orders', 'Home delivery', 'Bulk orders'], today: 'Today’s orders', rows: [['10:00', 'Priya S.', 'Home delivery', 'ok'], ['11:30', 'Arjun K.', 'Pick-up at store', 'go'], ['1:00', 'Meena R.', 'Bulk order', 'ok'], ['4:30', 'Vikram T.', 'Payment link sent', 'wt']] },
  ecommerce: { b: 'Desi Threads', o: 'Neha', side: ['Orders', 'Shipments', 'Products'], k3: 'Orders shipped', mix: ['Website', 'Instagram', 'WhatsApp', 'Repeat buyers'], today: 'Today’s shipments', rows: [['10:00', 'Priya S.', 'Kurti set, prepaid', 'ok'], ['11:30', 'Arjun K.', 'Cash on delivery', 'go'], ['1:00', 'Meena R.', 'Saree, prepaid', 'ok'], ['4:30', 'Vikram T.', 'Return pick-up', 'wt']] },
  coaching: { b: 'Bright Future Academy', o: 'Mr. Verma', side: ['Admissions', 'Demo classes', 'Batches'], k3: 'Demo classes', mix: ['Board classes', 'Competitive exams', 'Crash courses', 'Online batches'], today: 'Today’s demo classes', rows: [['10:00', 'Priya S.', 'Class 10 maths', 'ok'], ['11:30', 'Arjun K.', 'JEE foundation', 'go'], ['1:00', 'Meena R.', 'Class 12 physics', 'ok'], ['4:30', 'Vikram T.', 'NEET batch', 'wt']] },
  schools: { b: 'Green Valley School', o: 'Principal', side: ['Admissions', 'School visits', 'Fees'], k3: 'School visits', mix: ['Tuition fees', 'Transport', 'Admissions', 'Activities'], today: 'Today’s school visits', rows: [['9:00', 'Priya S.', 'Nursery admission', 'ok'], ['10:30', 'Arjun K.', 'Class 6 admission', 'go'], ['12:00', 'Meena R.', 'Transport enquiry', 'ok'], ['2:30', 'Vikram T.', 'Class 1 admission', 'wt']] },
  salons: { b: 'Glow Salon & Spa', o: 'Pooja', side: ['Clients', 'Appointments', 'Products'], k3: 'Appointments', mix: ['Hair', 'Skin', 'Bridal', 'Products'], today: 'Today’s appointments', rows: [['10:00', 'Priya S.', 'Haircut and colour', 'ok'], ['11:30', 'Arjun K.', 'Beard and facial', 'go'], ['1:00', 'Meena R.', 'Bridal trial', 'ok'], ['4:30', 'Vikram T.', 'Spa', 'wt']] },
  gyms: { b: 'IronCore Fitness', o: 'Karan', side: ['Members', 'Trial sessions', 'Supplements'], k3: 'New members', mix: ['Memberships', 'Personal training', 'Classes', 'Supplements'], today: 'Today’s trial sessions', rows: [['6:00', 'Priya S.', 'Free trial', 'ok'], ['7:30', 'Arjun K.', 'Personal training', 'go'], ['6:00', 'Meena R.', 'Yoga class', 'ok'], ['7:00', 'Vikram T.', 'Renewal due', 'wt']] },
  realestate: { b: 'Prime Homes Realty', o: 'Mr. Singh', side: ['Leads', 'Site visits', 'Listings'], k3: 'Site visits', mix: ['Flats', 'Plots', 'Rentals', 'Commercial'], today: 'Today’s site visits', rows: [['10:00', 'Priya S.', '2 BHK, Vaishali Nagar', 'ok'], ['11:30', 'Arjun K.', 'Plot, Ajmer Road', 'go'], ['1:00', 'Meena R.', '3 BHK villa', 'ok'], ['4:30', 'Vikram T.', 'Shop on rent', 'wt']] },
  hotels: { b: 'Aravali Stay', o: 'Mr. Rathore', side: ['Enquiries', 'Bookings', 'Rooms'], k3: 'Direct bookings', mix: ['Rooms', 'Food', 'Events', 'Tours'], today: 'Today’s check-ins', rows: [['12:00', 'Priya S.', 'Deluxe room, 2 nights', 'ok'], ['1:00', 'Arjun K.', 'Family suite', 'go'], ['2:00', 'Meena R.', 'Standard room', 'ok'], ['6:00', 'Vikram T.', 'Late arrival', 'wt']] },
  travel: { b: 'Desert Trails Travels', o: 'Mr. Joshi', side: ['Enquiries', 'Bookings', 'Packages'], k3: 'Trips booked', mix: ['Tour packages', 'Taxi', 'Hotels', 'Tickets'], today: 'Today’s departures', rows: [['6:00', 'Priya S.', 'Jaisalmer, 3 days', 'ok'], ['8:00', 'Arjun K.', 'Airport taxi', 'go'], ['10:00', 'Meena R.', 'Udaipur package', 'ok'], ['5:00', 'Vikram T.', 'Balance payment due', 'wt']] },
  professionals: { b: 'Mehta & Associates', o: 'CA Mehta', side: ['Clients', 'Meetings', 'Documents'], k3: 'Meetings', mix: ['Tax filing', 'GST work', 'Audit', 'Advisory'], today: 'Today’s meetings', rows: [['10:00', 'Priya S.', 'ITR filing', 'ok'], ['11:30', 'Arjun K.', 'GST return', 'go'], ['1:00', 'Meena R.', 'Company registration', 'ok'], ['4:30', 'Vikram T.', 'Documents pending', 'wt']] },
  events: { b: 'Shubh Events', o: 'Rohit', side: ['Enquiries', 'Events', 'Vendors'], k3: 'Events booked', mix: ['Weddings', 'Corporate', 'Birthdays', 'Decor'], today: 'This week’s events', rows: [['Fri', 'Priya S.', 'Wedding, 300 guests', 'ok'], ['Sat', 'Arjun K.', 'Corporate dinner', 'go'], ['Sat', 'Meena R.', 'Birthday party', 'ok'], ['Sun', 'Vikram T.', 'Advance due', 'wt']] },
  manufacturing: { b: 'Rajputana Industries', o: 'Mr. Agarwal', side: ['Enquiries', 'Orders', 'Raw material'], k3: 'Orders in production', mix: ['Domestic orders', 'Export orders', 'Job work', 'Spares'], today: 'Today’s dispatches', rows: [['10:00', 'Gupta Traders', '500 units', 'ok'], ['11:30', 'Shree Exports', 'Export lot', 'go'], ['1:00', 'Mahesh & Co', '200 units', 'ok'], ['4:30', 'Patel Steel', 'Payment due', 'wt']] },
  wholesale: { b: 'Balaji Distributors', o: 'Mr. Goyal', side: ['Orders', 'Deliveries', 'Stock'], k3: 'Retailer orders', mix: ['FMCG', 'Beverages', 'Snacks', 'Personal care'], today: 'Today’s deliveries', rows: [['10:00', 'Sharma Store', '12 cartons', 'ok'], ['11:30', 'New Kirana', '8 cartons', 'go'], ['1:00', 'Jain Mart', '20 cartons', 'ok'], ['4:30', 'Om Traders', 'Credit due', 'wt']] },
  construction: { b: 'Shree Builders', o: 'Mr. Chauhan', side: ['Enquiries', 'Site visits', 'Material'], k3: 'Projects running', mix: ['House construction', 'Interiors', 'Renovation', 'Commercial'], today: 'Today’s site visits', rows: [['10:00', 'Priya S.', 'New house, 1,500 sq ft', 'ok'], ['11:30', 'Arjun K.', 'Kitchen interiors', 'go'], ['1:00', 'Meena R.', 'Office fit-out', 'ok'], ['4:30', 'Vikram T.', 'Quote follow-up', 'wt']] },
  trusts: { b: 'Shri Ram Seva Trust', o: 'Trustee ji', side: ['Devotees', 'Bookings', 'Donations'], k3: 'Donors', mix: ['Donations', 'Pooja bookings', 'Annadaan', 'Events'], today: 'Today’s pooja bookings', rows: [['6:00', 'Priya S.', 'Abhishek', 'ok'], ['8:00', 'Arjun K.', 'Havan', 'go'], ['11:00', 'Meena R.', 'Annadaan seva', 'ok'], ['6:00', 'Vikram T.', 'Receipt pending', 'wt']] },
  'car-dealers': { b: 'Highway Motors', o: 'Mr. Bhati', side: ['Leads', 'Test drives', 'Vehicles'], k3: 'Test drives', mix: ['New cars', 'Used cars', 'Insurance', 'Accessories'], today: 'Today’s test drives', rows: [['10:00', 'Priya S.', 'Hatchback, petrol', 'ok'], ['11:30', 'Arjun K.', 'SUV, diesel', 'go'], ['1:00', 'Meena R.', 'Scooter', 'ok'], ['4:30', 'Vikram T.', 'Exchange valuation', 'wt']] },
  garages: { b: 'QuickFix Auto Care', o: 'Raju', side: ['Customers', 'Service bookings', 'Spare parts'], k3: 'Vehicles serviced', mix: ['General service', 'Repairs', 'Denting and painting', 'Parts'], today: 'Today’s service bookings', rows: [['10:00', 'Priya S.', 'Car service, pick-up', 'ok'], ['11:30', 'Arjun K.', 'Bike service', 'go'], ['1:00', 'Meena R.', 'Brake repair', 'ok'], ['4:30', 'Vikram T.', 'Ready for delivery', 'wt']] },
  'auto-parts': { b: 'Bharat Auto Parts', o: 'Mr. Khan', side: ['Orders', 'Deliveries', 'Parts stock'], k3: 'WhatsApp orders', mix: ['Car parts', 'Bike parts', 'Batteries and tyres', 'Accessories'], today: 'Today’s orders', rows: [['10:00', 'QuickFix Garage', 'Brake pads', 'ok'], ['11:30', 'Arjun K.', 'Car battery', 'go'], ['1:00', 'Raju Motors', 'Clutch plate', 'ok'], ['4:30', 'Vikram T.', 'Credit due', 'wt']] },
};

for (const d of D) {
  if (!WORDS[d.s] || !DASH[d.s]) throw new Error('missing words or dashboard for ' + d.s);
  const [c, one, own] = WORDS[d.s];
  Object.assign(d, { c, one, own, dash: DASH[d.s] });
}
