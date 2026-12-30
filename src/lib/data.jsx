import { Icons } from "@components/ui/Icons";

export const SERVICES = [
  {
    icon: Icons.Code,
    title: "Web & Custom App Development",
    target: "Ghanaian Companies & SMEs",
    desc: "Bespoke React & Next.js platforms built for speed, SEO, and local conversion. We engineer high-performing corporate portals and customer-facing websites.",
  },
  {
    icon: Icons.Server,
    title: "Enterprise Systems & Cloud",
    target: "Corporate Ghanaian Companies",
    desc: "Scalable backend systems, cloud migration, and secure databases engineered for Ghanaian firms needing enterprise reliability and multi-branch synchronization.",
  },
  {
    icon: Icons.ShoppingBag,
    title: "E-Commerce & MoMo Payments",
    target: "Online Businesses & Retailers",
    desc: "High-speed digital storefronts with automated checkout powered by MTN Mobile Money, Telecel Cash, AT Money, and Paystack cards for online merchants.",
  },
  {
    icon: Icons.CreditCard,
    title: "Smart POS & Retail Automation",
    target: "Ghanaian Business Owners",
    desc: "Modern Point of Sale, automated billing, and real-time inventory management for Ghanaian supermarkets, restaurants, boutiques, and retail shops.",
  },
  {
    icon: Icons.User,
    title: "Personal Branding & Portfolios",
    target: "Individual Users & Professionals",
    desc: "Sleek, bespoke portfolio websites, interactive CVs, and personal branding domains for Ghanaian consultants, creatives, executives, and freelancers.",
  },
  {
    icon: Icons.Palette,
    title: "Brand Identity & UI/UX Design",
    target: "Startups & Emerging Businesses",
    desc: "Distinct logo design, visual identity systems, and conversion-focused UI/UX design that builds trust and prestige in the Ghanaian and African market.",
  },
];

export const RECOMMENDATIONS = [
  {
    name: "Kweku Adjei",
    role: "CEO, Accra Logistics",
    text: "AkaTech IT Solutions revolutionized our supply chain management. Their local understanding combined with global standards created the perfect system for us.",
    imageWebp: "/kweku-adjei.webp",
    image: "/kweku-adjei.png",
  },
  {
    name: "Armand (Adamu) Forster",
    role: "CEO, KUMBISALY HERITAGE HOTEL AND RESTAURANT",
    text: "Collaborating with the AkaTech has been smooth and efficient. The system they delivered is stable, well‑structured, and perfectly optimized to support our growing guest and restaurant operations.",
    imageWebp: "/armand-forster.webp",
    image: "/armand-forster.jpg",
  },
  {
    name: "Tracy Agyemang",
    role: "Owner, The Golden Spoon Bistro",
    text: "The e-commerce platform they built is not just beautiful, but incredibly functional. Our online sales have doubled since the launch.",
    imageWebp: "/tracy-agyemang.webp",
    image: "/tracy-agyemang.png",
  },
];

const MobileBrowserFrame = ({
  domain,
  dark = false,
  children,
}) => (
  <div
    className={`flex flex-col h-full select-none ${
      dark ? "bg-[#0b1120] text-white" : "bg-white text-slate-900"
    }`}
  >
    {/* iOS Status Bar flanking Dynamic Island */}
    <div
      className={`h-11 pt-2 px-5 flex items-center justify-between text-[10px] font-semibold tracking-tight shrink-0 ${
        dark ? "text-white/90" : "text-slate-900"
      }`}
    >
      <span>9:41</span>
      <div className="flex items-center gap-1.5">
        <span className="flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
          <span className="w-[2px] h-1 bg-current rounded-full"></span>
          <span className="w-[2px] h-1.5 bg-current rounded-full"></span>
          <span className="w-[2px] h-2 bg-current rounded-full"></span>
          <span className="w-[2px] h-2.5 bg-current rounded-full"></span>
        </span>
        <span className="text-[9px] font-bold">5G</span>
        <span
          className={`w-4 h-2.5 rounded-[3px] border p-[1px] flex items-center ${
            dark ? "border-white/50" : "border-slate-900/60"
          }`}
        >
          <span className="w-2.5 h-full bg-emerald-500 rounded-[1px]"></span>
        </span>
      </div>
    </div>

    {/* Website viewport */}
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {children}
    </div>

    {/* iOS Safari Bottom Address Bar */}
    <div
      className={`px-3 pt-1.5 pb-6 border-t shrink-0 ${
        dark
          ? "bg-[#0f172a]/95 border-white/10"
          : "bg-slate-50/95 border-slate-200/80"
      }`}
    >
      <div
        className={`h-7 rounded-xl px-2.5 flex items-center justify-between text-[10px] ${
          dark
            ? "bg-slate-800/90 text-slate-200 border border-white/10"
            : "bg-white text-slate-700 border border-slate-200 shadow-xs"
        }`}
      >
        <span className="opacity-60 text-[9px] font-serif">AA</span>
        <span className="flex items-center gap-1 font-medium truncate">
          <Icons.Lock className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
          <span className="truncate">{domain}</span>
        </span>
        <Icons.RefreshCw className="w-2.5 h-2.5 opacity-60 shrink-0" />
      </div>
    </div>
  </div>
);

export const WEBSITE_SAMPLES = [
  {
    id: 1,
    name: "Kumbisaly Heritage",
    type: "Hospitality & Booking",
    domain: "kumbisaly.com",
    content: (
      <MobileBrowserFrame domain="kumbisaly.com">
        {/* Site Navbar */}
        <div className="h-10 px-4 flex items-center justify-between border-b border-stone-100 bg-white shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-600"></span>
            <span className="font-serif font-bold text-xs tracking-wide text-stone-900">
              KUMBISALY
            </span>
          </div>
          <div className="flex items-center gap-2 text-[9px] font-semibold text-stone-500">
            <span>Suites</span>
            <span>Dining</span>
            <span className="px-2 py-0.5 rounded-full bg-stone-900 text-white">
              Book
            </span>
          </div>
        </div>

        {/* Hero Photo */}
        <div className="relative h-44 shrink-0 overflow-hidden bg-stone-900">
          <picture className="w-full h-full block">
            <source srcSet="/showcase/hotel-hero.webp" type="image/webp" />
            <img
              src="/showcase/hotel-hero.jpg"
              alt="Kumbisaly Heritage Hotel courtyard pool"
              width="640"
              height="360"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"></div>
          <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-[8px] font-semibold text-amber-300 border border-amber-400/30">
            Tamale · Ghana
          </div>
          <div className="absolute bottom-3 left-3 right-3 text-white">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-bold leading-tight">
                Heritage Courtyard Suites
              </h3>
              <span className="text-[9px] font-bold bg-amber-500 text-black px-1.5 py-0.5 rounded">
                4.9 ★
              </span>
            </div>
            <p className="text-[9px] text-stone-200 mt-0.5">
              Instant confirmation · MTN MoMo & Card accepted
            </p>
          </div>
        </div>

        {/* Booking Bar & Room Cards */}
        <div className="flex-1 p-3 space-y-2.5 bg-stone-50 overflow-hidden">
          <div className="bg-white rounded-xl p-2 border border-stone-200/80 flex items-center justify-between text-[9px] shadow-xs">
            <div>
              <div className="text-stone-400 uppercase font-bold text-[7px]">
                Check-in
              </div>
              <div className="font-bold text-stone-800">Dec 30 – Jan 02</div>
            </div>
            <div className="h-5 w-[1px] bg-stone-200"></div>
            <div>
              <div className="text-stone-400 uppercase font-bold text-[7px]">
                Guests
              </div>
              <div className="font-bold text-stone-800">2 Adults</div>
            </div>
            <span className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-bold">
              Search
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white rounded-xl p-2.5 border border-stone-200/70 shadow-xs">
              <div className="text-[8px] font-bold uppercase text-emerald-600 mb-0.5">
                Available
              </div>
              <div className="text-[11px] font-bold text-stone-900 leading-tight">
                Courtyard Suite
              </div>
              <div className="text-[9px] text-stone-500 mt-0.5">
                Breakfast included
              </div>
              <div className="text-xs font-bold text-amber-700 mt-1.5">
                GH₵ 850/nt
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-stone-200/70 shadow-xs">
              <div className="text-[8px] font-bold uppercase text-amber-600 mb-0.5">
                2 Left
              </div>
              <div className="text-[11px] font-bold text-stone-900 leading-tight">
                Executive Villa
              </div>
              <div className="text-[9px] text-stone-500 mt-0.5">
                Private terrace
              </div>
              <div className="text-xs font-bold text-amber-700 mt-1.5">
                GH₵ 1,450/nt
              </div>
            </div>
          </div>
        </div>
      </MobileBrowserFrame>
    ),
  },
  {
    id: 2,
    name: "Golden Spoon Bistro",
    type: "Restaurant & POS",
    domain: "goldenspoon.gh",
    content: (
      <MobileBrowserFrame domain="goldenspoon.gh">
        {/* Restaurant Header */}
        <div className="h-10 px-4 flex items-center justify-between border-b border-stone-100 bg-white shrink-0">
          <div>
            <div className="font-serif font-bold text-xs text-stone-900 leading-none">
              Golden Spoon
            </div>
            <div className="text-[8px] text-emerald-600 font-semibold mt-0.5">
              ● Table 08 · Kitchen Open
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-stone-900 text-white px-2.5 py-1 rounded-full text-[9px] font-bold">
            <Icons.ShoppingBag size={11} />
            <span>2</span>
          </div>
        </div>

        {/* Dish Photo */}
        <div className="relative h-40 shrink-0 overflow-hidden bg-stone-900">
          <picture className="w-full h-full block">
            <source srcSet="/showcase/restaurant-dish.webp" type="image/webp" />
            <img
              src="/showcase/restaurant-dish.jpg"
              alt="Grilled Tilapia and Jollof Rice platter"
              width="640"
              height="360"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
          <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between text-white">
            <div>
              <span className="text-[8px] uppercase tracking-widest font-bold text-amber-300">
                Chef&apos;s Special
              </span>
              <div className="text-sm font-serif font-bold leading-tight">
                Grilled Tilapia &amp; Smokey Jollof
              </div>
            </div>
            <span className="text-xs font-bold bg-white text-stone-900 px-2 py-0.5 rounded-md">
              GH₵ 145
            </span>
          </div>
        </div>

        {/* Categories & Menu Items */}
        <div className="flex-1 p-3 space-y-2.5 bg-stone-50 overflow-hidden">
          <div className="flex gap-1.5 text-[9px] font-bold">
            <span className="px-2.5 py-1 rounded-full bg-amber-600 text-white">
              Main Grill
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white text-stone-600 border border-stone-200">
              Sides
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white text-stone-600 border border-stone-200">
              Drinks
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="bg-white rounded-xl px-3 py-2 border border-stone-200/70 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-stone-900">
                  Spicy Banku &amp; Whole Tilapia
                </div>
                <div className="text-[9px] text-stone-500">
                  Fresh pepper, shito &amp; sliced onions
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold text-stone-900">
                  GH₵ 135
                </div>
                <span className="text-[8px] font-bold text-amber-700">
                  + Added
                </span>
              </div>
            </div>

            <div className="bg-white rounded-xl px-3 py-2 border border-stone-200/70 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-stone-900">
                  Kelewele &amp; Peanut Bowl
                </div>
                <div className="text-[9px] text-stone-500">
                  Ginger spiced ripe plantain
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold text-stone-900">
                  GH₵ 65
                </div>
                <span className="text-[8px] font-bold text-amber-700">
                  + Add
                </span>
              </div>
            </div>
          </div>

          <div className="bg-stone-900 text-white rounded-xl px-3 py-2 flex items-center justify-between text-[10px] font-bold">
            <span>2 items · GH₵ 240.00</span>
            <span className="text-amber-400">Pay via MoMo →</span>
          </div>
        </div>
      </MobileBrowserFrame>
    ),
  },
  {
    id: 3,
    name: "PayHub Merchant",
    type: "Fintech & MoMo",
    domain: "payhub.akatech.gh",
    content: (
      <MobileBrowserFrame domain="payhub.akatech.gh" dark>
        <div className="h-10 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-[9px] font-bold text-black">
              ₵
            </div>
            <span className="font-bold text-xs tracking-wide">PayHub GH</span>
          </div>
          <span className="text-[8px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
            ● Live Settlement
          </span>
        </div>

        <div className="flex-1 p-3.5 space-y-3 overflow-hidden">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-800/90 to-slate-900 border border-white/10">
            <div className="flex items-center justify-between text-[9px] text-slate-400">
              <span>Available Settlement</span>
              <span className="text-emerald-400 font-bold">+18.4% wk</span>
            </div>
            <div className="text-2xl font-bold tracking-tight text-white mt-0.5">
              GH₵ 148,420.50
            </div>
            {/* Authentic inline SVG revenue curve */}
            <svg
              viewBox="0 0 240 48"
              className="w-full h-11 mt-2 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="payhubGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 38 C32 34, 48 20, 80 24 C112 28, 128 12, 160 15 C192 18, 212 6, 240 4 L240 48 L0 48 Z"
                fill="url(#payhubGrad)"
              />
              <path
                d="M0 38 C32 34, 48 20, 80 24 C112 28, 128 12, 160 15 C192 18, 212 6, 240 4"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[9px] font-bold">
            <div className="py-2 rounded-xl bg-amber-500 text-black text-center">
              MoMo Link
            </div>
            <div className="py-2 rounded-xl bg-slate-800 border border-white/10 text-center">
              Bank Payout
            </div>
            <div className="py-2 rounded-xl bg-slate-800 border border-white/10 text-center">
              Invoices
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[8px] uppercase tracking-widest text-slate-400 font-bold">
              Recent Channels
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-800/50 border border-white/5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-white">
                  MTN Mobile Money
                </div>
                <div className="text-[8px] text-slate-400">
                  Accra Fashion Hub · 2m ago
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-400">
                +GH₵ 4,280
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-800/50 border border-white/5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-white">
                  Telecel Cash
                </div>
                <div className="text-[8px] text-slate-400">
                  Kumasi Fresh Mart · 18m ago
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-400">
                +GH₵ 1,650
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-800/50 border border-white/5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-white">
                  Paystack Visa Card
                </div>
                <div className="text-[8px] text-slate-400">
                  Osu Tech Supplies · 1h ago
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-400">
                +GH₵ 3,120
              </span>
            </div>
          </div>
        </div>
      </MobileBrowserFrame>
    ),
  },
  {
    id: 4,
    name: "ScholarHub Portal",
    type: "School & LMS",
    domain: "portal.akatech.edu.gh",
    content: (
      <MobileBrowserFrame domain="portal.akatech.edu.gh">
        <div className="h-10 px-4 flex items-center justify-between border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-5 h-5 rounded-lg bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center">
              S
            </span>
            <span className="font-bold text-xs text-slate-900">ScholarHub</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[8px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              Term 2
            </span>
            <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[8px] font-bold flex items-center justify-center">
              KA
            </span>
          </div>
        </div>

        <div className="relative h-36 shrink-0 overflow-hidden bg-slate-900">
          <picture className="w-full h-full block">
            <source srcSet="/showcase/campus-portal.webp" type="image/webp" />
            <img
              src="/showcase/campus-portal.jpg"
              alt="Modern digital campus learning atrium"
              width="640"
              height="360"
              decoding="async"
              className="w-full h-full object-cover"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent"></div>
          <div className="absolute bottom-2.5 left-3 right-3 text-white">
            <div className="text-[8px] uppercase tracking-widest text-indigo-300 font-bold">
              Student &amp; LMS Portal
            </div>
            <div className="text-sm font-serif font-bold leading-tight">
              Welcome, Kwame Asante
            </div>
            <div className="text-[9px] text-slate-200">
              B.Sc. Computer Science · Year 3
            </div>
          </div>
        </div>

        <div className="flex-1 p-3 space-y-2.5 bg-slate-50 overflow-hidden">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80">
              <div className="text-[8px] font-bold uppercase text-slate-400">
                Attendance
              </div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                96.4%
              </div>
              <div className="text-[8px] text-emerald-600 font-semibold">
                Above 85% target
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80">
              <div className="text-[8px] font-bold uppercase text-slate-400">
                Term Fees
              </div>
              <div className="text-base font-bold text-emerald-600 mt-0.5">
                Paid ✓
              </div>
              <div className="text-[8px] text-slate-500">GH₵ 2,400 cleared</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-900">
                  Systems Architecture Lab
                </div>
                <div className="text-[8px] text-slate-500">
                  10:30 AM · Block B / Live Stream
                </div>
              </div>
              <span className="px-2 py-1 rounded-md bg-indigo-600 text-white text-[8px] font-bold">
                Join
              </span>
            </div>
            <div className="bg-white rounded-xl px-3 py-2 border border-slate-200/80 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-900">
                  Term Report Card Ready
                </div>
                <div className="text-[8px] text-slate-500">
                  GPA 3.86 · PDF Transcript
                </div>
              </div>
              <span className="text-[9px] font-bold text-indigo-600">
                Download
              </span>
            </div>
          </div>
        </div>
      </MobileBrowserFrame>
    ),
  },
];

export const PORTFOLIO_DATA = {
  profile: {
    name: "AkaTech IT Solutions",
    title:
      "is a Ghana-based technology company delivering smart, secure, and scalable IT solutions for businesses, schools, and organizations. We specialize in custom software development, systems architecture, IT consulting, and EdTech innovation that drive digital growth and transformation.",
    bio: "Led by Felix Akabati, an experienced Software Engineer and System Architect, we combine technical expertise with strategic insight to empower communities and enterprises with future-ready technology.",
    image: "20221005_210833.jpg",
    location: "Kumasi - Ashanti Region, Ghana",
    email: "AkaTechiTSolutions@outlook.com",
    phone: "+233 24 402 7477 or +233 20 282 4663",
  },
  skills: [
    {
      category: "Languages",
      items: [
        "Java",
        "Python",
        "PHP",
        "JavaScript",
        "TypeScript",
        "SQL",
        "HTML/CSS",
      ],
    },
    {
      category: "Frameworks",
      items: [
        "React",
        "Next.js",
        "Node.js",
        "Laravel",
        "Spring Boot",
        "Tailwind CSS",
      ],
    },
    {
      category: "Tools & DevOps",
      items: ["Git", "Docker", "AWS", "Firebase", "Linux", "VS Code"],
    },
    {
      category: "Professional",
      items: [
        "System Architecture",
        "IT Consultancy",
        "Project Management",
        "Technical Training",
      ],
    },
  ],
  projects: [
    {
      title: "Hotel Management System",
      category: "Hospitality & POS",
      description:
        "A comprehensive system for managing bookings, guest records, and room inventory, featuring real-time availability tracking and integrated payment processing.",
      tags: ["React", "Node.js", "MongoDB", "Paystack"],
      image: "/projects/hotel-management-960.jpg",
      imageBase: "/projects/hotel-management",
      width: 960,
      height: 443,
    },
    {
      title: "School Website and Management System",
      category: "Education",
      description:
        "An integrated platform for schools featuring a public-facing website and a comprehensive management system for student records, grading, and attendance.",
      tags: ["PHP", "Laravel", "MySQL", "Bootstrap"],
      image: "/projects/school-website-960.jpg",
      imageBase: "/projects/school-website",
      width: 960,
      height: 439,
    },
    {
      title: "Restaurant Management System and POS",
      category: "Hospitality & POS",
      description:
        "Complete restaurant automation system with table reservations, kitchen display integration, inventory control, and robust sales reporting.",
      tags: ["Electron", "React", "SQLite", "Thermal Printing"],
      image: "/projects/restaurant-pos-960.jpg",
      imageBase: "/projects/restaurant-pos",
      width: 960,
      height: 442,
    },
    {
      title: "Optical Service and Booking System",
      category: "Healthcare",
      description:
        "A specialized booking and management system for optical clinics, facilitating appointment scheduling, patient records management, and prescription tracking.",
      tags: ["React", "Node.js", "MongoDB", "Tailwind CSS"],
      image: "/projects/optical-service-960.jpg",
      imageBase: "/projects/optical-service",
      width: 960,
      height: 434,
    },
  ],
  experience: [
    {
      role: "Senior Software Engineer",
      company: "AkaTech IT Solutions",
      period: "2023 - Present",
      description:
        "Leading development teams, architecting scalable systems, and providing IT consultancy for enterprise clients.",
    },
    {
      company: "Freelance",
      role: "Full Stack Developer",
      period: "2023 - Present",
      description:
        "Building custom web applications for various clients using React, Node.js, and modern web technologies.",
    },
    {
      role: "Facilitator",
      company: "Ghana Education Service",
      period: "2017 - Present",
      description:
        "Facilitating educational programs and curriculum implementation while integrating technology into learning processes.",
    },
  ],
  education: [
    {
      degree: "B.Ed. Information Technology",
      school:
        "Akenten Appiah-Menka University of Skills Training and Entrepreneurial Development",
      period: "2023",
    },
    {
      degree: "Diploma in Basic Education",
      school: "St. John Bosco's College of Education",
      period: "2015 - 2017",
    },
  ],
};
