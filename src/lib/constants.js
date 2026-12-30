export const PROJECT_TYPES = [
  {
    category: "🌐 Web & Application Development",
    items: [
      { name: "E‑Commerce platforms", price: 12000 },
      { name: "Learning Management Systems (LMS)", price: 15000 },
      { name: "Social networking sites", price: 20000 },
      { name: "Blogging platforms / CMS", price: 8000 },
      { name: "Online booking/reservation systems", price: 10000 },
      { name: "Portfolio/personal branding websites", price: 5000 },
      { name: "Event management systems", price: 12000 },
      { name: "Donation & fundraising platforms", price: 9000 },
      { name: "Online forums/discussion boards", price: 8000 },
      { name: "Job boards & recruitment portals", price: 14000 },
    ],
  },
  {
    category: "📊 Business & Enterprise Solutions",
    items: [
      { name: "CRM systems", price: 18000 },
      { name: "Inventory management systems", price: 12000 },
      { name: "Project management dashboards", price: 15000 },
      { name: "Expense tracking & budgeting tools", price: 9000 },
      { name: "Workflow automation tools", price: 14000 },
      { name: "ERP systems", price: 25000 },
      { name: "POS integration platforms", price: 12000 },
      { name: "HR management systems", price: 16000 },
      { name: "Document management systems", price: 10000 },
      { name: "Business intelligence dashboards", price: 20000 },
      { name: "Restaurant Management System", price: 8500 },
      { name: "School Management System", price: 10000 },
    ],
  },
  {
    category: "🛡️ Security & Infrastructure",
    items: [
      { name: "Authentication & authorization systems", price: 10000 },
      { name: "Secure file sharing platforms", price: 12000 },
      { name: "Cybersecurity monitoring dashboards", price: 18000 },
      { name: "Role-based access control systems", price: 9000 },
      { name: "Data encryption & backup solutions", price: 11000 },
      { name: "Network monitoring tools", price: 14000 },
      { name: "Cloud migration platforms", price: 20000 },
      { name: "Identity management systems", price: 15000 },
      { name: "API security gateways", price: 12000 },
      { name: "Compliance management systems", price: 18000 },
    ],
  },
  {
    category: "📱 Mobile & Cross-Platform",
    items: [
      { name: "Mobile banking apps", price: 25000 },
      { name: "Food delivery apps", price: 18000 },
      { name: "Ride-hailing apps", price: 22000 },
      { name: "Fitness tracking apps", price: 15000 },
      { name: "E-learning mobile apps", price: 20000 },
      { name: "Chat/messaging apps", price: 18000 },
      { name: "Mobile payment wallets", price: 22000 },
      { name: "Augmented Reality (AR) apps", price: 28000 },
      { name: "IoT device control apps", price: 25000 },
      { name: "Smart home management apps", price: 30000 },
    ],
  },
  {
    category: "📊 Data & Analytics",
    items: [
      { name: "Data visualization dashboards", price: 12000 },
      { name: "Predictive analytics tools", price: 20000 },
      { name: "AI-powered recommendation engines", price: 25000 },
      { name: "Sentiment analysis platforms", price: 18000 },
      { name: "Big data processing pipelines", price: 28000 },
      { name: "Machine learning model deployment platforms", price: 30000 },
      { name: "Real-time analytics systems", price: 22000 },
      { name: "Survey & feedback analysis tools", price: 10000 },
      { name: "KPI monitoring dashboards", price: 15000 },
      { name: "Business forecasting tools", price: 20000 },
    ],
  },
  {
    category: "🌍 Community & Advocacy",
    items: [
      { name: "Waste management advocacy websites", price: 8000 },
      { name: "Environmental awareness portals", price: 10000 },
      { name: "Civic engagement platforms", price: 12000 },
      { name: "Digital safety portals for schools", price: 9000 },
      { name: "Online petition platforms", price: 8000 },
      { name: "Community resource directories", price: 10000 },
      { name: "Volunteer management systems", price: 12000 },
      { name: "Nonprofit fundraising platforms", price: 9000 },
      { name: "Public health awareness sites", price: 11000 },
      { name: "Local government service portals", price: 15000 },
    ],
  },
  {
    category: "🎨 Creative & Media",
    items: [
      { name: "Online design collaboration tools", price: 15000 },
      { name: "Digital storytelling platforms", price: 12000 },
      { name: "Video streaming sites", price: 25000 },
      { name: "Music sharing platforms", price: 20000 },
      { name: "Photo gallery/portfolio sites", price: 8000 },
      { name: "Podcast hosting platforms", price: 12000 },
      { name: "Online art marketplaces", price: 18000 },
      { name: "Interactive storytelling apps", price: 15000 },
      { name: "Meme generators", price: 6000 },
      { name: "Animation showcase platforms", price: 20000 },
    ],
  },
];

export const PRICING_PACKAGES = [
  {
    name: "Startup & Individual",
    audience: "Individual Users & Startups",
    price: "2,500",
    description:
      "Engineered for Ghanaian individuals, freelancers, creatives, and emerging ventures needing a high-impact personal brand or portfolio website.",
    features: [
      "Custom Responsive Portfolio / Landing Page",
      "Local Ghanaian SEO Optimization",
      "Interactive Contact & Inquiry Form",
      "Custom Domain Setup & Hosting",
      "1 Month Dedicated Support",
    ],
    recommended: false,
  },
  {
    name: "Business & Company Growth",
    audience: "Ghanaian Companies & Business Owners",
    price: "6,500",
    description:
      "Comprehensive digital platform for Ghanaian business owners and companies seeking automated operations, client trust, and market authority.",
    features: [
      "Multi-page Corporate CMS Platform",
      "Admin Portal & Client Management",
      "Local Google Search & Analytics Setup",
      "News, Services & Portfolio Showcase",
      "WhatsApp & Social Channels Integration",
      "3 Months Priority Support",
    ],
    recommended: true,
  },
  {
    name: "Online Business & Commerce",
    audience: "Online Businesses & Retailers",
    price: "12,000+",
    description:
      "Full-scale custom e-commerce architecture engineered for Ghanaian online merchants, retailers, and high-volume digital trade.",
    features: [
      "Custom E-commerce Store / Cloud POS",
      "Mobile Money (MTN MoMo, Telecel) & Card Checkout",
      "Real-time Inventory & Order Management",
      "Secure Customer Accounts & Authentication",
      "Custom API & ERP Integrations",
      "6 Months VIP Support & Maintenance",
    ],
    recommended: false,
  },
  {
    name: "Restaurant Management System",
    audience: "Restaurants, Cafes & Hospitality",
    price: "8,500",
    description:
      "End-to-end hospitality platform for Ghanaian restaurants, lounges, and food brands to streamline dine-in, kitchen workflow, and online orders.",
    features: [
      "Digital Menu & QR Table Ordering",
      "POS Billing & Kitchen Display (KDS)",
      "Table Reservations & Floor Management",
      "Ingredient Inventory & Stock Alerts",
      "Mobile Money (MTN MoMo, Telecel) & Card Pay",
      "Daily Sales Reports & Staff Role Access",
    ],
    recommended: false,
  },
  {
    name: "School Management System",
    audience: "Schools, Colleges & Academies",
    price: "10,000",
    description:
      "All-in-one academic and administrative portal designed for Ghanaian basic schools, senior high schools, and private academies.",
    features: [
      "Student Admissions & Enrollment Portal",
      "School Fees Billing, Receipts & MoMo Pay",
      "Attendance, Timetable & Gradebook",
      "Parent, Teacher & Student Dashboards",
      "Automated Report Cards & Transcripts",
      "SMS & Email Parent Notifications",
    ],
    recommended: false,
  },
  {
    name: "Learning Management System",
    audience: "Training Institutes & E-Learning",
    price: "15,000",
    description:
      "Scalable online learning platform for academies, tutors, and corporate training teams to deliver structured courses and certifications.",
    features: [
      "Course Builder, Video Lessons & Modules",
      "Quizzes, Assignments & Auto-Grading",
      "Live Class & Student Cohort Tracking",
      "Automated Certificates & Badges",
      "Course Enrollment & MoMo Checkout",
      "Instructor & Learner Progress Analytics",
    ],
    recommended: false,
  },
];

export const CUSTOM_ENTERPRISE_PACKAGE = {
  name: "Custom Enterprise Solution",
  audience: "Tailored Multi-Branch & Enterprise Architecture",
  price: "15,000+",
  numericPrice: 15000,
  description:
    "Bespoke software engineering, custom integrations, and dedicated enterprise architecture tailored to your exact operational requirements.",
  features: [
    "Dedicated System Architecture & Scoping",
    "Custom APIs, ERP & Payment Integrations",
    "Multi-Branch Role & Security Controls",
    "Dedicated Priority Engineering Support",
  ],
  recommended: false,
};

export const LEGACY_PACKAGE_PRICES = {
  "Custom Enterprise Solution": 15000,
  "Startup Identity": 2500,
  "Enterprise Growth": 6500,
  "Premium Commerce": 12000,
  "Learning Management Systems (LMS)": 15000,
  "Restaurant Management System and POS": 8500,
  "School Website and Management System": 10000,
  "Business Pro": 3500,
  "Essential Growth": 2000,
  Starter: 2000,
  Professional: 5000,
  Enterprise: 15000,
  Basic: 1000,
};

export const parseNumericPrice = (rawPrice) => {
  if (typeof rawPrice === "number" && Number.isFinite(rawPrice)) {
    return rawPrice;
  }
  if (typeof rawPrice === "string") {
    const cleaned = Number(rawPrice.replace(/[^0-9.]/g, ""));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }
  return 0;
};

export const getPackagePrice = (planName, extraOptions = []) => {
  if (!planName || typeof planName !== "string") return 0;
  const trimmed = planName.trim();
  if (!trimmed) return 0;
  const lower = trimmed.toLowerCase();

  const featured = PRICING_PACKAGES.find(
    (p) => p.name.toLowerCase() === lower
  );
  if (featured) return parseNumericPrice(featured.price);

  if (trimmed.toLowerCase() === CUSTOM_ENTERPRISE_PACKAGE.name.toLowerCase()) {
    return CUSTOM_ENTERPRISE_PACKAGE.numericPrice;
  }

  for (const [legacyName, price] of Object.entries(LEGACY_PACKAGE_PRICES)) {
    if (legacyName.toLowerCase() === lower) return price;
  }

  const optionSets = [
    ...(Array.isArray(extraOptions) ? extraOptions : []),
    ...PROJECT_TYPES,
  ];
  for (const cat of optionSets) {
    const item = cat?.items?.find(
      (i) => i?.name && i.name.toLowerCase() === lower
    );
    if (item && parseNumericPrice(item.price) > 0) {
      return parseNumericPrice(item.price);
    }
  }

  // Fallback partial match (e.g. "Business & Company Growth Project")
  for (const pkg of PRICING_PACKAGES) {
    if (lower.includes(pkg.name.toLowerCase())) {
      return parseNumericPrice(pkg.price);
    }
  }
  for (const [legacyName, price] of Object.entries(LEGACY_PACKAGE_PRICES)) {
    if (lower.includes(legacyName.toLowerCase())) return price;
  }
  for (const cat of optionSets) {
    const item = cat?.items?.find(
      (i) => i?.name && lower.includes(i.name.toLowerCase())
    );
    if (item && parseNumericPrice(item.price) > 0) {
      return parseNumericPrice(item.price);
    }
  }

  return 0;
};

export const formatPackagePrice = (planOrPrice, extraOptions = []) => {
  if (typeof planOrPrice === "number") {
    return planOrPrice > 0 ? planOrPrice.toLocaleString() : "";
  }
  if (typeof planOrPrice === "string") {
    const numeric = getPackagePrice(planOrPrice, extraOptions);
    if (numeric > 0) {
      const featured = PRICING_PACKAGES.find(
        (p) => p.name.toLowerCase() === planOrPrice.trim().toLowerCase()
      );
      if (featured?.price) return String(featured.price);
      if (
        planOrPrice.trim().toLowerCase() ===
        CUSTOM_ENTERPRISE_PACKAGE.name.toLowerCase()
      ) {
        return CUSTOM_ENTERPRISE_PACKAGE.price;
      }
      return numeric.toLocaleString();
    }
    const rawNum = parseNumericPrice(planOrPrice);
    return rawNum > 0 ? planOrPrice : "";
  }
  if (planOrPrice && typeof planOrPrice === "object") {
    if (planOrPrice.price !== undefined && planOrPrice.price !== null && planOrPrice.price !== "") {
      return typeof planOrPrice.price === "number"
        ? planOrPrice.price.toLocaleString()
        : String(planOrPrice.price);
    }
    return formatPackagePrice(planOrPrice.name, extraOptions);
  }
  return "";
};

export const findPackageByName = (planName, extraOptions = []) => {
  if (!planName || typeof planName !== "string") return null;
  const trimmed = planName.trim();
  const lower = trimmed.toLowerCase();

  const featured = PRICING_PACKAGES.find(
    (p) => p.name.toLowerCase() === lower
  );
  if (featured) return featured;

  if (lower === CUSTOM_ENTERPRISE_PACKAGE.name.toLowerCase()) {
    return { ...CUSTOM_ENTERPRISE_PACKAGE };
  }

  const optionSets = [
    ...(Array.isArray(extraOptions) ? extraOptions : []),
    ...PROJECT_TYPES,
  ];
  for (const cat of optionSets) {
    const found = cat?.items?.find(
      (item) => item?.name && item.name.toLowerCase() === lower
    );
    if (found) {
      const numeric = parseNumericPrice(found.price) || getPackagePrice(found.name);
      return {
        ...found,
        price: numeric > 0 ? numeric.toLocaleString() : found.price,
        description: cat.category,
        features: [],
      };
    }
  }

  const fallbackPrice = getPackagePrice(trimmed, extraOptions);
  if (fallbackPrice > 0) {
    return {
      name: trimmed,
      price: fallbackPrice.toLocaleString(),
      description: "",
      features: [],
    };
  }
  return null;
};

