const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SITE_FILE = path.join(DATA_DIR, 'site-data.json');
const INQUIRIES_FILE = path.join(DATA_DIR, 'inquiries.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function atomicWriteJson(filePath, data) {
  ensureDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function newId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function defaultSiteData() {
  return {
    brand: {
      name: 'RB FLOWER',
      fullName: 'RB Flower (Patel Flower Junagadh)',
      logo: '/images/rb-logo.svg',
      tagline: 'Patel Flower Junagadh — Fresh Bouquets, Varmalas & Wedding Floral Decor',
      bookingLabel: 'Booking 2026 / 2027 · Junagadh',
      filmCode: 'RB FLOWER · JUNAGADH',
      footerNote: 'RB Flower Junagadh (Patel Flower Junagadh) — trusted florist in Junagadh, Gujarat for wedding mandap decor, mogra varmalas, bridal bouquets, car decor, and fresh daily flowers.'
    },
    contact: {
      phone: '+91 81288 02681',
      whatsappNumber: '918128802681',
      whatsappPrefill: 'Hello RB Flower (Patel Flower Junagadh), I would love to inquire about flowers or decor for my event.',
      email: 'rajthesiya06@gmail.com',
      instagramHandle: '@raj__thesiya',
      instagramUrl: 'https://www.instagram.com/raj__thesiya?bqrl=MWJwYTNqNHR1YTdobw==',
      location: 'Anandpur, Thesiya Farm, Junagadh, Gujarat',
      shortLocation: 'Anandpur, Junagadh',
      coordinates: '21.5222° N, 70.4579° E · Junagadh',
      mapsUrl: 'https://maps.google.com/?q=Anandpur,Thesiya+Farm,Junagadh,Gujarat,India',
      mapsEmbedUrl: 'https://maps.google.com/maps?q=Anandpur,Junagadh,Gujarat,India&z=13&output=embed'
    },
    hero: {
      badge: 'PATEL FLOWER JUNAGADH · RB FLOWER',
      heading: 'CRAFTING FRESH BLOOMS INTO TIMELESS ART.',
      description: 'RB Flower (Patel Flower Junagadh) — Luxury wedding floral decor, handcrafted mogra varmalas, bridal bouquets, and fresh daily flowers in Junagadh, Gujarat by Raj Thesiya.',
      primaryCta: 'EXPLORE SHOWCASE',
      secondaryCta: 'FLORAL REEL',
      orbitHint: 'DRAG TO ORBIT 3D',
      metaRight: 'FLOWER JUNAGADH · FRESH DAILY',
      slides: [
        { id: 's1', title: 'Courtyard Arch', subtitle: 'Ivory Garden Roses', image: '/images/flower-arch.jpg', meta: '01 / 06 · INSTALL' },
        { id: 's2', title: 'Bridal Bouquet', subtitle: 'Peonies & Jasmine', image: '/images/flower-bouquet.jpg', meta: '02 / 06 · BOUQUET' },
        { id: 's3', title: 'Candlelit Table', subtitle: 'Evening Reception', image: '/images/flower-reception.jpg', meta: '03 / 06 · TABLESCAPE' },
        { id: 's4', title: 'Floral Mandap', subtitle: 'Junagadh Weddings', image: '/images/flower-mandap.jpg', meta: '04 / 06 · MANDAP' },
        { id: 's5', title: 'Mogra Canopy', subtitle: 'Suspended Florals', image: '/images/flower-canopy.jpg', meta: '05 / 06 · CEILING' },
        { id: 's6', title: 'Design Table', subtitle: 'RB Flower Junagadh', image: '/images/flower-studio.jpg', meta: '06 / 06 · STUDIO' }
      ]
    },
    studio: {
      index: '02 / RB FLOWER · PATEL FLOWER JUNAGADH',
      heading: 'EVERY PETAL, CHOSEN WITH INTENTION.',
      paragraphs: [
        'At RB Flower (Patel Flower Junagadh), flowers are more than decoration — they set the fragrance, softness, and soul of every celebration across Junagadh and Saurashtra. From early-morning market selection to final courtyard placement, every stem is conditioned and styled by hand.',
        'Whether designing a grand ivory wedding mandap, weaving heirloom mogra varmalas, dressing a classic wedding car, or wrapping a minimalist gift bouquet in Junagadh, our focus stays on fresh quality, harmonious tones, and effortless elegance.'
      ],
      collage: [
        { image: '/images/flower-studio.jpg', caption: 'Fig. 01 — Daylight Workbench · RB Flower Junagadh' },
        { image: '/images/flower-peonies.jpg', caption: 'Fig. 02 — Blush Peony Study · Linen Wrap' },
        { image: '/images/flower-vase.jpg', caption: 'Fig. 03 — Sculptural Orchids · Ceramic Vessel' }
      ],
      stats: [
        { value: '100%', label: 'Fresh Daily Blooms', sub: 'Hand-picked in Junagadh' },
        { value: '350+', label: 'Events Styled', sub: 'Weddings & celebrations' },
        { value: '24/7', label: 'Custom Orders', sub: 'Direct WhatsApp booking' },
        { value: 'RB', label: 'Patel Flower', sub: 'Curated by Raj Thesiya' }
      ]
    },
    categories: [
      { id: 'cat_wedding', name: 'Wedding Florals', slug: 'wedding-florals', order: 1 },
      { id: 'cat_mandap', name: 'Mandap & Stage', slug: 'mandap-stage', order: 2 },
      { id: 'cat_bouquets', name: 'Bridal Bouquets', slug: 'bridal-bouquets', order: 3 },
      { id: 'cat_varmala', name: 'Varmala & Garlands', slug: 'varmala-garlands', order: 4 },
      { id: 'cat_car', name: 'Car & Entry Decor', slug: 'car-entry-decor', order: 5 },
      { id: 'cat_table', name: 'Table Styling', slug: 'table-styling', order: 6 },
      { id: 'cat_marigold', name: 'Festive & Marigold', slug: 'festive-marigold', order: 7 }
    ],
    photos: [
      {
        id: 'ph_01',
        title: 'IVORY GARDEN ARCH',
        caption: 'Organic courtyard floral arch styled with ivory garden roses, white orchids, and soft eucalyptus.',
        location: 'Courtyard Installation',
        year: '2026',
        exif: 'GARDEN ROSES · ORCHIDS · EUCALYPTUS',
        frameCode: '01A',
        aspect: 'landscape',
        image: '/images/flower-arch.jpg',
        categories: ['Wedding Florals', 'Mandap & Stage'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: true,
        order: 1
      },
      {
        id: 'ph_02',
        title: 'PEONY BRIDAL BOUQUET',
        caption: 'Sculpted bridal hand-tied bouquet featuring white peonies, garden roses, trailing jasmine, and silk ribbon.',
        location: 'Bridal Atelier',
        year: '2026',
        exif: 'PEONIES · JASMINE · SILK RIBBON',
        frameCode: '02A',
        aspect: 'portrait',
        image: '/images/flower-bouquet.jpg',
        categories: ['Bridal Bouquets', 'Wedding Florals'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: true,
        order: 2
      },
      {
        id: 'ph_03',
        title: 'HERITAGE FLORAL MANDAP',
        caption: 'Symmetrical ivory drapes interwoven with hanging mogra garlands, soft peach roses, and subtle marigold.',
        location: 'Royal Mandap',
        year: '2026',
        exif: 'MOGRA · TUBEROSE · PEACH ROSES',
        frameCode: '03A',
        aspect: 'landscape',
        image: '/images/flower-mandap.jpg',
        categories: ['Mandap & Stage', 'Wedding Florals'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: true,
        order: 3
      },
      {
        id: 'ph_04',
        title: 'MOGRA & ROSE VARMALA',
        caption: 'Hand-woven wedding garlands pairing fragrant fresh white jasmine with delicate ivory and blush spray roses.',
        location: 'Handcrafted Garlands',
        year: '2026',
        exif: 'FRESH MOGRA · BLUSH SPRAY ROSES',
        frameCode: '04A',
        aspect: 'landscape',
        image: '/images/flower-varmala.jpg',
        categories: ['Varmala & Garlands', 'Wedding Florals'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: true,
        order: 4
      },
      {
        id: 'ph_05',
        title: 'MARIGOLD ARCHWAY',
        caption: 'Cascading curtains of fresh golden marigold and white jasmine garlands framing sunlit ceremony entrances.',
        location: 'Haldi & Festive',
        year: '2026',
        exif: 'MARIGOLD · JASMINE · BRASS URLIS',
        frameCode: '05A',
        aspect: 'landscape',
        image: '/images/flower-marigold.jpg',
        categories: ['Festive & Marigold', 'Car & Entry Decor'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: true,
        order: 5
      },
      {
        id: 'ph_06',
        title: 'CANDLELIT TABLESCAPE',
        caption: 'Long linen banquet tables finished with lush low runners of white roses, orchids, and brass taper candles.',
        location: 'Evening Reception',
        year: '2026',
        exif: 'WHITE ROSES · ORCHIDS · TAPERS',
        frameCode: '06A',
        aspect: 'landscape',
        image: '/images/flower-reception.jpg',
        categories: ['Table Styling', 'Wedding Florals'],
        inRangefinder: true,
        inFilmstrip: true,
        inPrintTable: false,
        order: 6
      },
      {
        id: 'ph_07',
        title: 'MOGRA CEILING CANOPY',
        caption: 'Floating courtyard canopy woven from hundreds of suspended white jasmine and cream rose strands.',
        location: 'Grand Passage',
        year: '2026',
        exif: 'SUSPENDED MOGRA · CREAM ROSES',
        frameCode: '07A',
        aspect: 'landscape',
        image: '/images/flower-canopy.jpg',
        categories: ['Mandap & Stage', 'Wedding Florals'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: false,
        order: 7
      },
      {
        id: 'ph_08',
        title: 'VINTAGE CAR FLORALS',
        caption: 'Minimalist wedding car garland designed with cream roses, phalaenopsis orchids, and flowing ivory ribbons.',
        location: 'Wedding Entry',
        year: '2026',
        exif: 'ORCHIDS · EUCALYPTUS · RIBBON',
        frameCode: '08A',
        aspect: 'landscape',
        image: '/images/flower-car.jpg',
        categories: ['Car & Entry Decor', 'Wedding Florals'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: true,
        order: 8
      },
      {
        id: 'ph_09',
        title: 'BLUSH PEONY WRAP',
        caption: 'Signature gifting bouquet wrapped in handmade ivory linen paper and finished with warm bronze ribbon.',
        location: 'Gift Floristry',
        year: '2026',
        exif: 'BLUSH PEONIES · SWEET PEAS',
        frameCode: '09A',
        aspect: 'portrait',
        image: '/images/flower-peonies.jpg',
        categories: ['Bridal Bouquets'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: false,
        order: 9
      },
      {
        id: 'ph_10',
        title: 'SCULPTURAL VASE STUDY',
        caption: 'Arching white orchids and garden roses styled in a matte handmade ceramic vessel for refined interiors.',
        location: 'Interior Styling',
        year: '2026',
        exif: 'ORCHIDS · OLIVE BRANCH · CERAMIC',
        frameCode: '10A',
        aspect: 'square',
        image: '/images/flower-vase.jpg',
        categories: ['Table Styling'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: false,
        order: 10
      },
      {
        id: 'ph_11',
        title: 'LOTUS & ROSE URLI',
        caption: 'Traditional hammered brass urli bowl arranged with velvety crimson roses and fresh pink lotus blossoms.',
        location: 'Welcome Ritual',
        year: '2026',
        exif: 'CRIMSON ROSES · PINK LOTUS',
        frameCode: '11A',
        aspect: 'landscape',
        image: '/images/flower-urli.jpg',
        categories: ['Festive & Marigold', 'Table Styling'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: false,
        order: 11
      },
      {
        id: 'ph_12',
        title: 'STUDIO WORKBENCH',
        caption: 'Morning floral prep table with fresh hydrangeas, ranunculus, brass shears, and ceramic vases.',
        location: 'RB Flower Atelier',
        year: '2026',
        exif: 'HYDRANGEAS · RANUNCULUS · LINEN',
        frameCode: '12A',
        aspect: 'portrait',
        image: '/images/flower-studio.jpg',
        categories: ['Bridal Bouquets', 'Table Styling'],
        inRangefinder: false,
        inFilmstrip: true,
        inPrintTable: false,
        order: 12
      }
    ],
    showcase: [
      {
        id: 'sc_01',
        type: 'photography',
        featured: true,
        title: 'Ivory Courtyard — Signature Floral Mandap',
        location: 'Custom Wedding Setup',
        year: '2026',
        duration: '',
        frames: 'Signature Design',
        description: 'Full courtyard transformation featuring draped ivory silk, fragrant jasmine hangings, soft blush garden roses, and brass welcome urlis.',
        thumbnail: '/images/flower-mandap.jpg',
        videoUrl: '',
        order: 1
      },
      {
        id: 'sc_02',
        type: 'film',
        featured: false,
        title: 'Mogra Canopy — Installation Walkthrough',
        location: 'Heritage Passage',
        year: '2026',
        duration: '01:30',
        frames: '',
        description: 'Behind the scenes of weaving and suspending hundreds of fresh jasmine and cream rose strands.',
        thumbnail: '/images/flower-canopy.jpg',
        videoUrl: '',
        order: 2
      },
      {
        id: 'sc_03',
        type: 'photography',
        featured: false,
        title: 'Handcrafted Varmalas — Mogra & Blush Rose',
        location: 'RB Flower Atelier',
        year: '2026',
        duration: '',
        frames: 'Custom Order',
        description: 'Lightweight, balanced wedding garlands woven fresh every morning with soft pastel rose accents.',
        thumbnail: '/images/flower-varmala.jpg',
        videoUrl: '',
        order: 3
      },
      {
        id: 'sc_04',
        type: 'film',
        featured: false,
        title: 'Candlelit Reception — Floral Tablescape Reel',
        location: 'Evening Celebration',
        year: '2026',
        duration: '01:15',
        frames: '',
        description: 'Warm taper candles meeting lush low rose and orchid runners under dusk skies.',
        thumbnail: '/images/flower-reception.jpg',
        videoUrl: '',
        order: 4
      },
      {
        id: 'sc_05',
        type: 'photography',
        featured: false,
        title: 'Bridal Car & Entry Styling',
        location: 'Wedding Day',
        year: '2026',
        duration: '',
        frames: 'Fresh Garlands',
        description: 'Clean, elegant organic garlands for vintage and luxury wedding cars paired with silk ribbons.',
        thumbnail: '/images/flower-car.jpg',
        videoUrl: '',
        order: 5
      },
      {
        id: 'sc_06',
        type: 'photography',
        featured: false,
        title: 'Haldi Marigold & Brass Urli Suite',
        location: 'Festive Decor',
        year: '2026',
        duration: '',
        frames: '18 arrangements',
        description: 'Abundant fresh golden marigold drapes paired with jasmine strands and floating lotus bowls.',
        thumbnail: '/images/flower-marigold.jpg',
        videoUrl: '',
        order: 6
      }
    ],
    founder: {
      index: '07 / FOUNDER & FLORAL DIRECTOR',
      label: 'Founder of RB Flower',
      name: 'Raj Thesiya',
      heading: 'RAJ THESIYA.',
      portrait: '/images/founder-raj.jpg',
      role: 'Founder · RB Flower',
      city: 'ANANDPUR, JUNAGADH',
      bio: [
        'Hi, I am Raj Thesiya, founder of RB Flower (Patel Flower Junagadh). From Anandpur, Thesiya Farm in Junagadh, we craft fresh daily flower bouquets, mogra varmalas, wedding mandaps, car decor, and festive floral installations.',
        'Every order is personally selected and styled with care — bringing honest freshness, lasting fragrance, and timeless floral elegance to celebrations across Junagadh and Saurashtra.'
      ],
      stats: [
        { value: '100%', label: 'Fresh Stems' },
        { value: '350+', label: 'Orders & Events' },
        { value: 'Custom', label: 'Floral Styling' }
      ],
      servicesTitle: 'FLORAL SERVICES & SPECIALTIES',
      services: [
        { num: '01', title: 'Wedding Mandap & Stage', desc: 'Bespoke floral mandaps, arches, and palace courtyard installations.' },
        { num: '02', title: 'Bridal Bouquets', desc: 'Hand-tied rose, peony, orchid, and jasmine bouquets finished in silk ribbon.' },
        { num: '03', title: 'Varmala & Garlands', desc: 'Freshly woven mogra, rose, and lotus garlands crafted to match outfits.' },
        { num: '04', title: 'Car & Entry Decor', desc: 'Elegant organic garlands and floral arches for cars and grand entries.' },
        { num: '05', title: 'Table & Venue Styling', desc: 'Candlelit banquet runners, ceramic arrangements, and brass lotus urlis.' },
        { num: '06', title: 'Haldi & Festive Florals', desc: 'Vibrant marigold curtains, jasmine cascades, and custom home celebrations.' }
      ]
    },
    process: {
      index: '08 / HOW WE WORK',
      heading: 'FIVE STAGES. FRESH EVERY TIME.',
      subtitle: 'Simple, transparent floral curation from your first WhatsApp message to final placement.',
      steps: [
        {
          number: '01',
          title: 'DISCOVER',
          description: 'Share your date, venue, color palette, and floral mood directly over WhatsApp or our inquiry form.',
          image: '/images/flower-studio.jpg'
        },
        {
          number: '02',
          title: 'CURATE',
          description: 'We suggest seasonal flower pairings, garlands, and decor concepts tailored to your celebration and budget.',
          image: '/images/flower-peonies.jpg'
        },
        {
          number: '03',
          title: 'SOURCE',
          description: 'Fresh roses, mogra, orchids, marigolds, and foliage are hand-selected early on event morning.',
          image: '/images/flower-urli.jpg'
        },
        {
          number: '04',
          title: 'ARRANGE',
          description: 'Each bouquet, varmala, and centerpiece is crafted carefully by hand for fullness and lasting fragrance.',
          image: '/images/flower-varmala.jpg'
        },
        {
          number: '05',
          title: 'INSTALL',
          description: 'On-time setup, finishing touches, and fresh hydration checks so every bloom looks radiant all day.',
          image: '/images/flower-mandap.jpg'
        }
      ]
    },
    experience: {
      index: '09 / THE RB FLOWER PROMISE',
      heading: 'FRESH FRAGRANCE. TIMELESS BEAUTY.',
      description: 'From a single thoughtful bouquet to full multi-day wedding florals, RB Flower brings personal care and refined floral artistry to every order.',
      cta: 'BOOK ON WHATSAPP',
      background: '/images/flower-reception.jpg'
    },
    testimonials: [
      {
        id: 't_01',
        name: 'Sample Client — Priya & Dev',
        location: 'Wedding Decor',
        category: 'Mandap & Varmala',
        quote: 'Every flower smelled fresh until the very end of our ceremony. The ivory mandap and mogra garlands looked straight out of a magazine. (Replace with genuine customer review in Admin Panel.)',
        image: '/images/flower-mandap.jpg',
        isPlaceholder: true,
        order: 1
      },
      {
        id: 't_02',
        name: 'Sample Client — Meera Patel',
        location: 'Bridal Bouquet',
        category: 'Custom Florals',
        quote: 'Raj understood our pastel palette immediately and crafted the softest peony and rose bouquet with silk ribbons. Truly effortless service. (Replace with genuine customer review in Admin Panel.)',
        image: '/images/flower-bouquet.jpg',
        isPlaceholder: true,
        order: 2
      },
      {
        id: 't_03',
        name: 'Sample Client — Kabir & Ananya',
        location: 'Reception Styling',
        category: 'Table & Car Decor',
        quote: 'From our classic wedding car garland to the candlelit white rose reception tables, everything arrived early and looked stunning. (Replace with genuine customer review in Admin Panel.)',
        image: '/images/flower-reception.jpg',
        isPlaceholder: true,
        order: 3
      }
    ]
  };
}

function getSiteData() {
  ensureDir();
  if (!fs.existsSync(SITE_FILE)) {
    const seed = defaultSiteData();
    atomicWriteJson(SITE_FILE, seed);
    return seed;
  }
  const data = readJson(SITE_FILE, null);
  if (!data) {
    const seed = defaultSiteData();
    atomicWriteJson(SITE_FILE, seed);
    return seed;
  }
  return data;
}

function saveSiteData(data) {
  atomicWriteJson(SITE_FILE, data);
  return data;
}

function getInquiries() {
  ensureDir();
  if (!fs.existsSync(INQUIRIES_FILE)) {
    const seed = [
      {
        id: 'inq_sample_1',
        fullName: 'Riya & Siddharth (Sample)',
        email: 'sample@example.com',
        phone: '+91 98000 00000',
        eventDate: '2026-11-24',
        commissionType: 'Wedding Florals',
        message: 'Sample floral inquiry demonstrating the Admin Panel inbox. You can update status, reply on WhatsApp, or delete this record anytime.',
        status: 'New',
        notes: 'Sample record created on first launch.',
        isSample: true,
        createdAt: new Date().toISOString()
      }
    ];
    atomicWriteJson(INQUIRIES_FILE, seed);
    return seed;
  }
  return readJson(INQUIRIES_FILE, []);
}

function saveInquiries(list) {
  atomicWriteJson(INQUIRIES_FILE, list);
  return list;
}

module.exports = {
  newId,
  getSiteData,
  saveSiteData,
  getInquiries,
  saveInquiries,
  defaultSiteData
};
