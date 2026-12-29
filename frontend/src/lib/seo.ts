export const SITE_NAME = "ShelfMind";
export const SITE_ALT_NAME = "SoloShip";
export const SITE_TAGLINE = "Read. Recall. Rise.";
export const SITE_TITLE = "ShelfMind — Read. Recall. Rise. | Anonymous AI Reading & Active Recall Arena";
export const SITE_DESCRIPTION =
  "ShelfMind (SoloShip) is a zero-PII anonymous reading and active-recall platform powered by Sarvam AI. Read public-domain classics or upload PDFs, listen in all 11 Sarvam AI languages (English, Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, and Odia) with Bulbul v3 TTS, answer by voice with Saaras V4, pass citation-backed recall checks, and join private reading rooms.";

export const SITE_KEYWORDS = [
  "ShelfMind",
  "SoloShip",
  "active recall reading app",
  "AI reading companion",
  "anonymous reading arena",
  "zero PII reading app",
  "multilingual audiobook narration",
  "Sarvam AI reading app",
  "Bulbul TTS book narration",
  "Hindi book narration",
  "Bengali book narration",
  "Tamil book narration",
  "Telugu book narration",
  "Kannada book narration",
  "Malayalam book narration",
  "Marathi book narration",
  "Gujarati book narration",
  "Punjabi book narration",
  "Odia book narration",
  "Saaras V4 voice recall",
  "voice active recall",
  "citation-backed quizzes",
  "private book club rooms",
  "reading leaderboard",
  "PDF chapter extractor",
  "Meditations Marcus Aurelius recall",
  "The Art of War active recall",
  "The Prince Machiavelli study",
  "Siddhartha Hermann Hesse reading",
  "As a Man Thinketh James Allen",
  "public domain classics audio",
  "reading habit tracker",
];

export const REPO_URL = "https://github.com/sampreethg/Solo_Ship";

export interface CatalogSummary {
  id: string;
  title: string;
  author: string;
  summary: string;
  cover: string;
}

export const PUBLIC_BOOKS: CatalogSummary[] = [
  {
    id: "meditations",
    title: "Meditations",
    author: "Marcus Aurelius",
    summary: "Stoic reflections on self-discipline, clarity, gratitude, and rational living.",
    cover: "/covers/meditations.png",
  },
  {
    id: "the-art-of-war",
    title: "The Art of War",
    author: "Sun Tzu",
    summary: "Timeless principles of strategy, preparation, and calm decision-making.",
    cover: "/covers/the-art-of-war.png",
  },
  {
    id: "the-prince",
    title: "The Prince",
    author: "Niccolò Machiavelli",
    summary: "Classic political philosophy examining leadership, realism, and statecraft.",
    cover: "/covers/the-prince.png",
  },
  {
    id: "siddhartha",
    title: "Siddhartha",
    author: "Hermann Hesse",
    summary: "A philosophical novel about self-discovery, inner peace, and lived wisdom.",
    cover: "/covers/siddhartha.png",
  },
  {
    id: "as-a-man-thinketh",
    title: "As a Man Thinketh",
    author: "James Allen",
    summary: "Concise essay on how deliberate thought shapes character, purpose, and action.",
    cover: "/covers/as-a-man-thinketh.png",
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const SITE_FAQS: FaqItem[] = [
  {
    question: "What is ShelfMind (SoloShip)?",
    answer:
      "ShelfMind (built as SoloShip for the Sarvam Year-End Hackathon) is an anonymous, distraction-free reading and active-recall web app. You read books section by section, optionally listen in any of the 11 Sarvam AI languages (English, Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, or Odia), and answer citation-backed comprehension checks to build real retention.",
  },
  {
    question: "Does ShelfMind require an email address or phone number?",
    answer:
      "No. ShelfMind is zero-PII by design. You create an account with only an anonymous username and password, and receive a one-time recovery code for password resets.",
  },
  {
    question: "Which languages are supported for audio narration and voice recall?",
    answer:
      "Audio narration supports all 11 Sarvam AI languages: English (en-IN), Hindi (hi-IN), Bengali (bn-IN), Tamil (ta-IN), Telugu (te-IN), Kannada (kn-IN), Malayalam (ml-IN), Marathi (mr-IN), Gujarati (gu-IN), Punjabi (pa-IN), and Odia (od-IN) using Bulbul v3 TTS and Mayura translation. For voice recall, Saaras V4 transcribes speech in your own language and translates it to English for grading.",
  },
  {
    question: "Which books are included in ShelfMind?",
    answer:
      "ShelfMind ships with five public-domain classics from Project Gutenberg: Meditations by Marcus Aurelius, The Art of War by Sun Tzu, The Prince by Niccolò Machiavelli, Siddhartha by Hermann Hesse, and As a Man Thinketh by James Allen. You can also upload PDFs to extract clean chapters with Sarvam Document AI.",
  },
  {
    question: "How do private reading rooms and leaderboards work?",
    answer:
      "You can create a private reading room, share an invite code or link, approve who joins, and compete on a room-only leaderboard. Overall and Per-Book leaderboards use scale-aware scoring so strong recall quality matters on both short essays and longer classics.",
  },
];

export function getSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "",
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
    "http://localhost:3000",
  ];
  const raw = candidates.find((c) => Boolean(c && c.trim())) || "http://localhost:3000";
  const withScheme = /^https?:\/\//i.test(raw) ? raw.trim() : `https://${raw.trim()}`;
  return withScheme.replace(/\/+$/, "");
}

export function buildStructuredData(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: SITE_NAME,
        alternateName: SITE_ALT_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: [
          "en-IN",
          "hi-IN",
          "bn-IN",
          "ta-IN",
          "te-IN",
          "kn-IN",
          "ml-IN",
          "mr-IN",
          "gu-IN",
          "pa-IN",
          "od-IN",
        ],
        publisher: {
          "@id": `${siteUrl}/#organization`,
        },
      },
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: SITE_NAME,
        alternateName: SITE_ALT_NAME,
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/logo.png`,
        },
        sameAs: [REPO_URL],
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteUrl}/#app`,
        name: SITE_NAME,
        alternateName: SITE_ALT_NAME,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web",
        url: siteUrl,
        image: `${siteUrl}/og-image.png`,
        description: SITE_DESCRIPTION,
        inLanguage: ["en", "hi", "bn", "ta", "te", "kn", "ml", "mr", "gu", "pa", "od"],
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        featureList: [
          "Zero-PII anonymous username and password authentication",
          "Public-domain classic library with on-demand section delivery",
          "PDF chapter extraction via Sarvam Document AI",
          "Section-level multilingual audio narration across all 11 Sarvam AI languages via Bulbul v3",
          "Voice active recall answers translated to English via Saaras V4 and Mayura",
          "Citation-backed active recall grading via Sarvam 105B and Sarvam Prism",
          "Private reading rooms with invite approval and room leaderboards",
          "Scale-aware Per-Book and Overall leaderboards",
        ],
      },
      {
        "@type": "HowTo",
        "@id": `${siteUrl}/#howto`,
        name: "How to remember more of what you read with ShelfMind",
        description:
          "Read one focused section, prove understanding with active recall, and rise on fair scale-aware leaderboards.",
        step: [
          {
            "@type": "HowToStep",
            position: 1,
            name: "Read",
            text: "Open a public-domain classic or upload a PDF to extract clean chapters. Read one focused section at a time or listen in any of the 11 Sarvam AI languages.",
          },
          {
            "@type": "HowToStep",
            position: 2,
            name: "Recall",
            text: "Answer grounded questions generated from the passage by typing in English or speaking in your own language. Receive citation-backed grading.",
          },
          {
            "@type": "HowToStep",
            position: 3,
            name: "Rise",
            text: "Track streaks, badges, and scale-aware rankings on Per-Book, Overall, and private reading room leaderboards.",
          },
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${siteUrl}/#catalog`,
        name: "ShelfMind Public-Domain Classics Library",
        itemListElement: PUBLIC_BOOKS.map((book, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "Book",
            name: book.title,
            author: {
              "@type": "Person",
              name: book.author,
            },
            description: book.summary,
            inLanguage: "en",
            isAccessibleForFree: true,
            image: `${siteUrl}${book.cover}`,
          },
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${siteUrl}/#faq`,
        mainEntity: SITE_FAQS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
    ],
  };
}
