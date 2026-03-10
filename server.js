import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { URL, fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

loadEnvFile();

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const REPORT_WINDOW_DAYS = Number(process.env.REPORT_WINDOW_DAYS || 7);
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 12000);
const TIME_WINDOWS = [
  { key: "dag", days: 1 },
  { key: "week", days: 7 },
  { key: "maand", days: 30 },
  { key: "kwartaal", days: 90 },
  { key: "halfjaar", days: 182 },
  { key: "jaar", days: 365 },
];
const DEFAULT_TIME_WINDOW_KEY =
  TIME_WINDOWS.find((windowOption) => windowOption.days === REPORT_WINDOW_DAYS)?.key || "week";

const FEEDS = [
  {
    key: "dnb",
    label: "DNB",
    url: process.env.DNB_FEED_URL || "https://www.dnb.nl/nl/rss/16451/6882",
  },
  {
    key: "afm",
    label: "AFM",
    url: process.env.AFM_FEED_URL || "https://www.afm.nl/nl-nl/rss?id=rss_nieuws",
  },
  {
    key: "fd",
    label: "FD",
    url:
      process.env.FD_FEED_URL ||
      "https://news.google.com/rss/search?q=site:fd.nl&hl=nl&gl=NL&ceid=NL:nl",
    note:
      "De standaard FD-bron is configureerbaar via FD_FEED_URL. De default gebruikt een nieuws-RSS fallback op fd.nl-artikelen.",
  },
  {
    key: "ncsc-news",
    label: "NCSC Nieuws",
    url: process.env.NCSC_NEWS_FEED_URL || "https://feeds.ncsc.nl/nieuws.rss",
    note: "Officiele NCSC-feed met nieuws over cyberdreigingen en digitale weerbaarheid.",
  },
  {
    key: "ncsc-advisories",
    label: "NCSC Advisories",
    url: process.env.NCSC_ADVISORIES_FEED_URL || "https://advisories.ncsc.nl/rss/advisories",
    note: "Officiele NCSC-feed met security advisories over actuele kwetsbaarheden en dreigingen.",
  },
  {
    key: "ecb-press",
    label: "ECB Press",
    url: process.env.ECB_PRESS_FEED_URL || "https://www.ecb.europa.eu/rss/press.html",
    note: "Europese Centrale Bank: persberichten, speeches en marktgerelateerde communicatie.",
  },
  {
    key: "bis-press",
    label: "BIS Press",
    url: process.env.BIS_PRESS_FEED_URL || "https://www.bis.org/doclist/all_pressrels.rss",
    note: "Bank for International Settlements: persberichten over centrale banken en financiele markten.",
  },
  {
    key: "nist-cybersecurity",
    label: "NIST Cybersecurity",
    url: process.env.NIST_CYBERSECURITY_FEED_URL || "https://www.nist.gov/news-events/cybersecurity/rss.xml",
    note: "NIST-feed met updates over cybersecurity-standaarden, richtlijnen en weerbaarheid.",
  },
];

const CATEGORY_RULES = [
  {
    name: "Toezicht en regelgeving",
    keywords: [
      "toezicht",
      "regelgeving",
      "wetgeving",
      "compliance",
      "vergunning",
      "sanctie",
      "boete",
      "handhaving",
      "wft",
      "beleid",
      "guidance",
      "richtlijn",
    ],
  },
  {
    name: "Monetair en economie",
    keywords: [
      "inflatie",
      "rente",
      "monetair",
      "economie",
      "economisch",
      "groei",
      "bbp",
      "recessie",
      "arbeidsmarkt",
      "consument",
      "conjunctuur",
    ],
  },
  {
    name: "Banken en financiële stabiliteit",
    keywords: [
      "bank",
      "banken",
      "kapitaal",
      "liquiditeit",
      "stresstest",
      "financiële stabiliteit",
      "krediet",
      "balans",
      "hypotheek",
      "deposito",
    ],
  },
  {
    name: "Markten en beleggen",
    keywords: [
      "beurs",
      "aandeel",
      "obligatie",
      "beleggen",
      "marktmisbruik",
      "prospectus",
      "asset",
      "fonds",
      "etf",
      "emissie",
    ],
  },
  {
    name: "Duurzaamheid en ESG",
    keywords: [
      "duurzaamheid",
      "esg",
      "klimaat",
      "co2",
      "transitie",
      "green",
      "sfdr",
      "csrd",
      "taxonomie",
    ],
  },
  {
    name: "Digitalisering en cyber",
    keywords: [
      "digitaal",
      "digitalisering",
      "cyber",
      "ict",
      "ai",
      "kunstmatige intelligentie",
      "data",
      "dora",
      "it-risico",
      "security",
    ],
  },
];

const DEFAULT_CATEGORY_NAME = "Overig";
const CATEGORY_LABELS = {
  "Toezicht en regelgeving": {
    nl: "Toezicht en regelgeving",
    en: "Supervision and regulation",
  },
  "Monetair en economie": {
    nl: "Monetair en economie",
    en: "Monetary policy and economy",
  },
  "Banken en financiële stabiliteit": {
    nl: "Banken en financiële stabiliteit",
    en: "Banks and financial stability",
  },
  "Markten en beleggen": {
    nl: "Markten en beleggen",
    en: "Markets and investing",
  },
  "Duurzaamheid en ESG": {
    nl: "Duurzaamheid en ESG",
    en: "Sustainability and ESG",
  },
  "Digitalisering en cyber": {
    nl: "Digitalisering en cyber",
    en: "Digitalization and cyber",
  },
  [DEFAULT_CATEGORY_NAME]: {
    nl: "Overig",
    en: "Other",
  },
};
const APP_LANGUAGES = [
  { key: "nl", label: "Nederlands" },
  { key: "en", label: "English" },
];
const LANGUAGE_FLAGS = {
  nl: "🇳🇱",
  en: "🇬🇧",
};
const UI_TEXT = {
  nl: {
    htmlLang: "nl",
    locale: "nl-NL",
    appTitle: "SAAF RSS Nieuwsapp",
    appIntro: "Maak hier je selectie en genereer daarna een HTML-overzicht voor het gekozen tijdsvenster.",
    languageSwitcher: "Taal",
    feedsHeading: "RSS feeds",
    timeWindowHeading: "Tijdsvenster",
    timeWindowLabel: "Kies hoe ver je wilt terugkijken.",
    categoriesHeading: "Categorieen",
    categoriesLabel: "Voeg categorieen een voor een toe.",
    categoryPlaceholder: "Bijvoorbeeld: Toezicht en regelgeving",
    addCategory: "Voeg toe",
    selectedCategoriesHint: "Geselecteerde categorieen verschijnen hieronder. Het invoerveld blijft leeg zodat je direct een volgende categorie kunt kiezen of invoeren.",
    customCategoriesHint: "Eigen categorieen worden als extra trefwoorden gebruikt bij het indelen van artikelen.",
    noSelectedCategories: "Nog geen categorieen geselecteerd.",
    removeCategory: "Verwijder",
    displayHeading: "Weergave",
    displayArticles: "Artikelen",
    displayArticlesHint: "Toon alle artikelen per categorie",
    displaySummary: "Samenvatting (AI)",
    displaySummaryHint: "Genereer een samenvatting per categorie via Claude",
    summaryLanguage: "Taal van de samenvatting",
    categorizationHeading: "Categorisatiemethode",
    categorizationAiHint: "Gebruikt de Anthropic API (vereist ANTHROPIC_API_KEY)",
    categorizationKeywords: "Trefwoorden",
    categorizationKeywordsHint: "Snel, geen API-sleutel nodig",
    submit: "Genereer HTML-overzicht",
    envHint: "Optioneel kun je <code>DNB_FEED_URL</code>, <code>AFM_FEED_URL</code>, <code>FD_FEED_URL</code>, <code>REPORT_WINDOW_DAYS</code> en <code>PORT</code> via environment variables overschrijven.",
    overviewTitle: (timeWindowLabel) => `${timeWindowLabel}overzicht financieel nieuws`,
    generatedAt: "Gegenereerd op",
    reportTimeWindow: "Tijdsvenster",
    totalItems: "Totaal berichten",
    feedsLabel: "Feeds",
    categoriesFilterLabel: "Categorieen",
    sourceBreakdown: "Bronverdeling",
    backToDashboard: "Terug naar dashboard",
    feedsAll: "alle",
    categoriesAll: "alle",
    categorizationUsed: "Categorisatie",
    categorizationAi: "Claude AI",
    categorizationKeywordsUsed: "trefwoorden",
    sourcesWithErrors: "Bronnen met fouten",
    unknownError: "Onbekende fout",
    sourceArticles: "Bronartikelen",
    topRecentItem: "Belangrijkste recente item",
    noSummaryAvailable: "Geen samenvatting beschikbaar.",
    noResultsTitle: "Geen resultaten",
    noResultsBody: "Er zijn geen publicaties binnen het ingestelde tijdvenster gevonden.",
    introWithResults: (timeWindowLabel, count, topCategories) =>
      `In de afgelopen ${timeWindowLabel.toLowerCase()} zijn ${count} berichten gevonden. De meeste aandacht ging naar ${topCategories}.`,
    introWithoutResults: (timeWindowLabel) =>
      `Er zijn geen berichten gevonden in de afgelopen ${timeWindowLabel.toLowerCase()}.`,
    articleCount: "artikelen",
    methodNotAllowed: "Method not allowed",
    notFound: "Not found",
  },
  en: {
    htmlLang: "en",
    locale: "en-GB",
    appTitle: "SAAF RSS News App",
    appIntro: "Make your selection here and generate an HTML overview for the chosen time window.",
    languageSwitcher: "Language",
    feedsHeading: "RSS feeds",
    timeWindowHeading: "Time window",
    timeWindowLabel: "Choose how far back you want to look.",
    categoriesHeading: "Categories",
    categoriesLabel: "Add categories one by one.",
    categoryPlaceholder: "For example: Supervision and regulation",
    addCategory: "Add",
    selectedCategoriesHint: "Selected categories appear below. The input stays empty so you can immediately choose or enter the next category.",
    customCategoriesHint: "Custom categories are used as extra keywords when classifying articles.",
    noSelectedCategories: "No categories selected yet.",
    removeCategory: "Remove",
    displayHeading: "Display",
    displayArticles: "Articles",
    displayArticlesHint: "Show all articles per category",
    displaySummary: "Summary (AI)",
    displaySummaryHint: "Generate a summary per category via Claude",
    summaryLanguage: "Summary language",
    categorizationHeading: "Categorization method",
    categorizationAiHint: "Uses the Anthropic API (requires ANTHROPIC_API_KEY)",
    categorizationKeywords: "Keywords",
    categorizationKeywordsHint: "Fast, no API key required",
    submit: "Generate HTML overview",
    envHint: "Optionally, you can override <code>DNB_FEED_URL</code>, <code>AFM_FEED_URL</code>, <code>FD_FEED_URL</code>, <code>REPORT_WINDOW_DAYS</code> and <code>PORT</code> via environment variables.",
    overviewTitle: (timeWindowLabel) => `${timeWindowLabel} overview financial news`,
    generatedAt: "Generated at",
    reportTimeWindow: "Time window",
    totalItems: "Total articles",
    feedsLabel: "Feeds",
    categoriesFilterLabel: "Categories",
    sourceBreakdown: "Source breakdown",
    backToDashboard: "Back to dashboard",
    feedsAll: "all",
    categoriesAll: "all",
    categorizationUsed: "Categorization",
    categorizationAi: "Claude AI",
    categorizationKeywordsUsed: "keywords",
    sourcesWithErrors: "Sources with errors",
    unknownError: "Unknown error",
    sourceArticles: "Source articles",
    topRecentItem: "Most recent key item",
    noSummaryAvailable: "No summary available.",
    noResultsTitle: "No results",
    noResultsBody: "No publications were found within the selected time window.",
    introWithResults: (timeWindowLabel, count, topCategories) =>
      `In the past ${timeWindowLabel.toLowerCase()}, ${count} articles were found. Most attention went to ${topCategories}.`,
    introWithoutResults: (timeWindowLabel) => `No articles were found in the past ${timeWindowLabel.toLowerCase()}.`,
    articleCount: "articles",
    methodNotAllowed: "Method not allowed",
    notFound: "Not found",
  },
};
const TIME_WINDOW_LABELS = {
  nl: {
    dag: "Dag",
    week: "Week",
    maand: "Maand",
    kwartaal: "Kwartaal",
    halfjaar: "Halfjaar",
    jaar: "Jaar",
  },
  en: {
    dag: "Day",
    week: "Week",
    maand: "Month",
    kwartaal: "Quarter",
    halfjaar: "Half-year",
    jaar: "Year",
  },
};

const SUMMARY_LANGUAGE_LABELS = {
  nl: {
    nl: "Nederlands",
    en: "Engels",
    it: "Italiaans",
    es: "Spaans",
    de: "Duits",
    ja: "Japans",
  },
  en: {
    nl: "Dutch",
    en: "English",
    it: "Italian",
    es: "Spanish",
    de: "German",
    ja: "Japanese",
  },
};
const SUMMARY_LANGUAGES = [
  { key: "nl" },
  { key: "en" },
  { key: "it" },
  { key: "es" },
  { key: "de" },
  { key: "ja" },
];

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const CLAUDE_BATCH_SIZE = 50;

function loadEnvFile(envPath = path.resolve(process.cwd(), ".env")) {
  if (!fs.existsSync(envPath)) {
    return;
  }

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function decodeEntities(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&nbsp;", " ");
}

function stripTags(value) {
  return decodeEntities(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagValue(block, tagName) {
  const pattern = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(pattern);
  return match ? match[1].trim() : "";
}

function extractAtomLink(block) {
  const match = block.match(/<link\b[^>]*href="([^"]+)"[^>]*\/?>/i);
  return match ? match[1].trim() : "";
}

function extractRssLink(block) {
  const tagValue = extractTagValue(block, "link");
  if (tagValue) {
    return stripTags(tagValue);
  }

  const attrMatch = block.match(/<link\b[^>]*>(https?:\/\/[^<\s]+)<\/link>/i);
  return attrMatch ? attrMatch[1].trim() : "";
}

function parseDate(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeCategoryName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function splitCategoryInput(value) {
  return value
    .split(",")
    .map((part) => normalizeCategoryName(part))
    .filter(Boolean);
}

function getSelectedCategoriesFromSearchParams(searchParams) {
  const categories = searchParams
    .getAll("categories")
    .flatMap((value) => splitCategoryInput(value))
    .map((value) => getCanonicalCategoryName(value));
  return uniqueByName(categories);
}

function getTimeWindow(windowKey = DEFAULT_TIME_WINDOW_KEY) {
  return (
    TIME_WINDOWS.find((windowOption) => windowOption.key === windowKey) ||
    TIME_WINDOWS.find((windowOption) => windowOption.key === DEFAULT_TIME_WINDOW_KEY) ||
    TIME_WINDOWS[1]
  );
}

function getAppLanguage(languageKey = "nl") {
  return APP_LANGUAGES.find((language) => language.key === languageKey) || APP_LANGUAGES[0];
}

function getUiText(languageKey = "nl") {
  return UI_TEXT[getAppLanguage(languageKey).key];
}

function getCategoryDisplayName(categoryName, languageKey = "nl") {
  const labels = CATEGORY_LABELS[categoryName];
  if (!labels) {
    return categoryName;
  }

  return labels[getAppLanguage(languageKey).key] || labels.nl || categoryName;
}

function getCanonicalCategoryName(categoryName) {
  const normalizedInput = normalizeCategoryName(categoryName).toLowerCase();
  if (!normalizedInput) {
    return "";
  }

  const canonicalNames = Object.keys(CATEGORY_LABELS);
  for (const canonicalName of canonicalNames) {
    const labels = CATEGORY_LABELS[canonicalName];
    const candidates = [canonicalName, labels.nl, labels.en].filter(Boolean);
    if (candidates.some((candidate) => normalizeCategoryName(candidate).toLowerCase() === normalizedInput)) {
      return canonicalName;
    }
  }

  return normalizeCategoryName(categoryName);
}

function getTimeWindowLabel(windowKey, languageKey = "nl") {
  const labels = TIME_WINDOW_LABELS[getAppLanguage(languageKey).key] || TIME_WINDOW_LABELS.nl;
  return labels[windowKey] || labels.week;
}

function uniqueByName(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function buildCategoryRules(customCategories = []) {
  const customRules = customCategories.map((category) => ({
    name: category,
    keywords: uniqueByName(
      category
        .toLowerCase()
        .split(/[^a-z0-9]+/i)
        .map((part) => part.trim())
        .filter((part) => part.length >= 3),
    ),
  }));

  return [...CATEGORY_RULES, ...customRules];
}

function getCategorySuggestions() {
  return [...CATEGORY_RULES.map((rule) => rule.name), DEFAULT_CATEGORY_NAME];
}

function parseRssItems(xml, sourceLabel) {
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((match) => {
    const block = match[0];
    return {
      source: sourceLabel,
      title: stripTags(extractTagValue(block, "title")),
      link: extractRssLink(block),
      publishedAt:
        parseDate(extractTagValue(block, "pubDate")) ||
        parseDate(extractTagValue(block, "dc:date")) ||
        parseDate(extractTagValue(block, "date")),
      summary: stripTags(
        extractTagValue(block, "description") ||
          extractTagValue(block, "content:encoded"),
      ),
    };
  });
}

function parseAtomEntries(xml, sourceLabel) {
  return [...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((match) => {
    const block = match[0];
    return {
      source: sourceLabel,
      title: stripTags(extractTagValue(block, "title")),
      link: extractAtomLink(block),
      publishedAt:
        parseDate(extractTagValue(block, "published")) ||
        parseDate(extractTagValue(block, "updated")),
      summary: stripTags(
        extractTagValue(block, "summary") || extractTagValue(block, "content"),
      ),
    };
  });
}

export function parseFeed(xml, sourceLabel, categoryRules = CATEGORY_RULES) {
  const items = xml.includes("<entry") ? parseAtomEntries(xml, sourceLabel) : parseRssItems(xml, sourceLabel);

  return items
    .filter((item) => item.title && item.link && item.publishedAt)
    .map((item) => ({
      ...item,
      category: categorizeItem(item, categoryRules),
    }));
}

export function categorizeItem(item, categoryRules = CATEGORY_RULES) {
  const haystack = `${item.title} ${item.summary}`.toLowerCase();
  const bestRule = categoryRules
    .map((rule) => ({
      name: rule.name,
      score: rule.keywords.reduce(
        (count, keyword) => count + (haystack.includes(keyword) ? 1 : 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score)[0];

  return bestRule && bestRule.score > 0 ? bestRule.name : DEFAULT_CATEGORY_NAME;
}

async function assignCategoriesWithClaude(items, categoryNames) {
  if (!anthropic || items.length === 0 || categoryNames.length === 0) {
    return items.map(() => DEFAULT_CATEGORY_NAME);
  }

  const totalBatches = Math.ceil(items.length / CLAUDE_BATCH_SIZE);
  console.log(`[Claude] Start categorisatie: ${items.length} artikelen in ${totalBatches} batch(es), categorieën: ${categoryNames.join(", ")}`);

  const results = new Array(items.length).fill(DEFAULT_CATEGORY_NAME);
  const categoriesText = categoryNames.map((c, i) => `${i + 1}. ${c}`).join("\n");

  for (let start = 0; start < items.length; start += CLAUDE_BATCH_SIZE) {
    const batchNum = Math.floor(start / CLAUDE_BATCH_SIZE) + 1;
    const batch = items.slice(start, start + CLAUDE_BATCH_SIZE);
    console.log(`[Claude] Batch ${batchNum}/${totalBatches}: artikelen ${start}–${start + batch.length - 1} versturen...`);

    const articlesText = batch
      .map((item, i) => `[${start + i}] Titel: ${item.title}\nSamenvatting: ${(item.summary || "").slice(0, 250)}`)
      .join("\n\n");

    const message = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `Categoriseer elk artikel in precies één van de gegeven categorieën, of geef null als het nergens bij past.\n\nCATEGORIEËN:\n${categoriesText}\n\nARTIKELEN:\n${articlesText}\n\nGeef ALLEEN een JSON-array terug in dit formaat, zonder uitleg of code-blokken:\n[{"index": 0, "category": "exacte categorienaam of null"}, ...]`,
        },
      ],
    });

    const text = message.content[0]?.type === "text" ? message.content[0].text.trim() : "[]";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.warn(`[Claude] Batch ${batchNum}/${totalBatches}: geen geldige JSON ontvangen, batch overgeslagen.`);
      continue;
    }

    const assignments = JSON.parse(jsonMatch[0]);
    let matched = 0;
    for (const assignment of assignments) {
      if (
        typeof assignment.index === "number" &&
        assignment.category &&
        categoryNames.includes(assignment.category)
      ) {
        results[assignment.index] = assignment.category;
        matched++;
      }
    }
    console.log(`[Claude] Batch ${batchNum}/${totalBatches}: ${matched}/${batch.length} artikelen toegewezen aan een categorie.`);
  }

  const assigned = results.filter((c) => c !== DEFAULT_CATEGORY_NAME).length;
  console.log(`[Claude] Klaar: ${assigned}/${items.length} artikelen gecategoriseerd, ${items.length - assigned} als Overig.`);
  return results;
}

async function generateCategorySummariesWithClaude(categoryEntries, languageKey) {
  const language = SUMMARY_LANGUAGES.find((l) => l.key === languageKey) || SUMMARY_LANGUAGES[0];
  const languageLabel = SUMMARY_LANGUAGE_LABELS.nl[language.key] || language.key;
  console.log(`[Claude] Samenvattingen genereren voor ${categoryEntries.length} categorie(ën) in het ${languageLabel}...`);

  const categoriesText = categoryEntries
    .map(([category, items], i) => {
      const articlesText = items
        .slice(0, 15)
        .map((item) => `- ${item.title} (${item.source}): ${(item.summary || "").slice(0, 200)}`)
        .join("\n");
      return `[${i}] ${category}\n${articlesText}`;
    })
    .join("\n\n---\n\n");

  const message = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: `Schrijf per categorie een beknopte maar informatieve samenvatting in het ${languageLabel} op basis van de gegeven artikelen. Vat de belangrijkste ontwikkelingen samen in 2 tot 3 alinea's.\n\nCATEGORIEËN EN ARTIKELEN:\n${categoriesText}\n\nGeef ALLEEN een JSON-array terug, zonder uitleg of code-blokken:\n[{"index": 0, "summary": "..."}, ...]`,
      },
    ],
  });

  const text = message.content[0]?.type === "text" ? message.content[0].text.trim() : "[]";
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return new Map();

  const assignments = JSON.parse(jsonMatch[0]);
  const summaries = new Map();
  for (const assignment of assignments) {
    if (typeof assignment.index === "number" && assignment.summary) {
      const entry = categoryEntries[assignment.index];
      if (entry) summaries.set(entry[0], assignment.summary);
    }
  }
  console.log(`[Claude] Samenvattingen klaar: ${summaries.size}/${categoryEntries.length} gegenereerd.`);
  return summaries;
}

function isWithinDays(date, days) {
  const threshold = new Date();
  threshold.setDate(threshold.getDate() - days);
  return date >= threshold;
}

async function fetchFeed(feed, categoryRules = CATEGORY_RULES) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(feed.url, {
      headers: {
        "user-agent": "saaf-rss-weekly-briefing/1.0",
        accept: "application/rss+xml, application/xml, text/xml, application/atom+xml, text/plain;q=0.5",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xml = await response.text();
    return {
      feed,
      items: parseFeed(xml, feed.label, categoryRules),
      error: null,
    };
  } catch (error) {
    return {
      feed,
      items: [],
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function buildReport(feedResults, options = {}) {
  const timeWindow = getTimeWindow(options.timeWindowKey);
  const language = getAppLanguage(options.lang);
  const ui = getUiText(language.key);
  const timeWindowLabel = getTimeWindowLabel(timeWindow.key, language.key);
  const days = Number(options.days || timeWindow.days);
  const selectedCategories = uniqueByName(options.selectedCategories || []);
  const selectedFeeds = uniqueByName(options.selectedFeeds || []);

  const recentItems = feedResults
    .flatMap((result) => result.items)
    .filter((item) => isWithinDays(item.publishedAt, days))
    .filter((item) => selectedFeeds.length === 0 || selectedFeeds.includes(item.source))
    .filter((item) => item.category !== DEFAULT_CATEGORY_NAME)
    .filter((item) => selectedCategories.length === 0 || selectedCategories.includes(item.category))
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());

  const categoryMap = new Map();
  for (const item of recentItems) {
    const bucket = categoryMap.get(item.category) || [];
    bucket.push(item);
    categoryMap.set(item.category, bucket);
  }

  const categoryEntries = [...categoryMap.entries()].sort((a, b) => b[1].length - a[1].length);
  const sourceCounts = recentItems.reduce((accumulator, item) => {
    accumulator[item.source] = (accumulator[item.source] || 0) + 1;
    return accumulator;
  }, {});

  const failedSources = feedResults.filter(
    (result) => result.error && (selectedFeeds.length === 0 || selectedFeeds.includes(result.feed.label)),
  );
  const topCategories = categoryEntries
    .slice(0, 3)
    .map(([name, items]) => `${getCategoryDisplayName(name, language.key)} (${items.length})`)
    .join(", ");
  const intro = recentItems.length
    ? ui.introWithResults(timeWindowLabel, recentItems.length, topCategories)
    : ui.introWithoutResults(timeWindowLabel);

  return {
    generatedAt: new Date(),
    days,
    lang: language.key,
    timeWindowKey: timeWindow.key,
    timeWindowLabel,
    intro,
    totalItems: recentItems.length,
    sourceCounts,
    categories: categoryEntries,
    failedSources,
    selectedFeeds,
    selectedCategories,
    categorizedByClaude: options.categorizedByClaude ?? false,
  };
}

export function renderHtml(report) {
  const ui = getUiText(report.lang);
  const reportHeading = ui.overviewTitle(report.timeWindowLabel);
  const sourceSummary = FEEDS.filter(
    (feed) => report.selectedFeeds.length === 0 || report.selectedFeeds.includes(feed.label),
  ).map((feed) => {
    const count = report.sourceCounts[feed.label] || 0;
    const note = feed.note ? `<div class="feed-note">${escapeHtml(feed.note)}</div>` : "";
    return `<li><strong>${escapeHtml(feed.label)}</strong>: ${count} ${escapeHtml(ui.articleCount)}${note}</li>`;
  }).join("");

  const activeFilters = [
    report.selectedFeeds.length
      ? `${ui.feedsLabel}: ${report.selectedFeeds.join(", ")}`
      : `${ui.feedsLabel}: ${ui.feedsAll}`,
    report.selectedCategories.length
      ? `${ui.categoriesFilterLabel}: ${report.selectedCategories
          .map((category) => getCategoryDisplayName(category, report.lang))
          .join(", ")}`
      : `${ui.categoriesFilterLabel}: ${ui.categoriesAll}`,
    `${ui.categorizationUsed}: ${report.categorizedByClaude ? ui.categorizationAi : ui.categorizationKeywordsUsed}`,
  ].join(" | ");

  const failureHtml = report.failedSources.length
    ? `<section class="warnings"><h2>${ui.sourcesWithErrors}</h2><ul>${report.failedSources
        .map(
          (result) =>
            `<li><strong>${escapeHtml(result.feed.label)}</strong>: ${escapeHtml(result.error || ui.unknownError)}</li>`,
        )
        .join("")}</ul></section>`
    : "";

  const categoryHtml = report.categories.length
    ? report.categories
        .map(([category, items]) => {
          const summary = report.summaries?.get(category);
          if (report.displayMode === "summary" && summary) {
            const summaryParagraphs = summary
              .split(/\n+/)
              .filter(Boolean)
              .map((p) => `<p>${escapeHtml(p)}</p>`)
              .join("");
            return `<section class="category">
              <h2>${escapeHtml(getCategoryDisplayName(category, report.lang))} <span>${items.length}</span></h2>
              <div class="ai-summary">${summaryParagraphs}</div>
              <details class="sources">
                <summary class="sources-toggle">${ui.sourceArticles} (${items.length})</summary>
                <ul class="items">
                  ${items
                    .map(
                      (item) => `<li>
                        <a href="${escapeHtml(item.link)}">${escapeHtml(item.title)}</a>
                        <div class="meta">${escapeHtml(item.source)} | ${item.publishedAt.toLocaleString(getUiText(report.lang).locale)}</div>
                      </li>`,
                    )
                    .join("")}
                </ul>
              </details>
            </section>`;
          }

          const headline = items[0];
          return `<section class="category">
            <h2>${escapeHtml(getCategoryDisplayName(category, report.lang))} <span>${items.length}</span></h2>
            <p class="category-summary">${ui.topRecentItem}: <a href="${escapeHtml(headline.link)}">${escapeHtml(
              headline.title,
            )}</a> (${escapeHtml(headline.source)}).</p>
            <ul class="items">
              ${items
                .map(
                  (item) => `<li>
                    <a href="${escapeHtml(item.link)}">${escapeHtml(item.title)}</a>
                    <div class="meta">${escapeHtml(item.source)} | ${item.publishedAt.toLocaleString(getUiText(report.lang).locale)}</div>
                    <p>${escapeHtml(item.summary || ui.noSummaryAvailable)}</p>
                  </li>`,
                )
                .join("")}
            </ul>
          </section>`;
        })
        .join("")
    : `<section class="category"><h2>${ui.noResultsTitle}</h2><p>${ui.noResultsBody}</p></section>`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(ui.htmlLang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(reportHeading)} DNB, AFM en FD</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f4efe7;
        --panel: rgba(255, 252, 247, 0.88);
        --panel-strong: #fffaf2;
        --ink: #1d2a33;
        --muted: #566773;
        --accent: #0d6b5d;
        --accent-soft: #d9efe9;
        --border: rgba(29, 42, 51, 0.12);
        --shadow: 0 18px 50px rgba(18, 35, 43, 0.12);
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        font-family: Georgia, "Times New Roman", serif;
        color: var(--ink);
        background:
          radial-gradient(circle at top left, rgba(13, 107, 93, 0.18), transparent 30%),
          linear-gradient(180deg, #fbf8f2 0%, var(--bg) 100%);
      }

      main {
        max-width: 1100px;
        margin: 0 auto;
        padding: 40px 20px 72px;
      }

      .hero,
      .warnings,
      .category {
        background: var(--panel);
        backdrop-filter: blur(10px);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: var(--shadow);
      }

      .hero {
        position: relative;
        padding: 32px;
      }

      .topbar {
        position: absolute;
        top: 18px;
        right: 18px;
      }

      .language-switcher {
        display: inline-flex;
        gap: 6px;
        padding: 6px;
        border-radius: 999px;
        border: 1px solid var(--border);
        background: rgba(255, 255, 255, 0.82);
      }

      .language-button {
        width: 38px;
        height: 38px;
        padding: 0;
        border-radius: 999px;
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        cursor: pointer;
        font-size: 1.15rem;
      }

      .language-button.active {
        background: white;
        border-color: var(--border);
        box-shadow: 0 4px 12px rgba(18, 35, 43, 0.12);
      }

      h1,
      h2 {
        margin: 0 0 16px;
        line-height: 1.1;
      }

      h1 {
        font-size: clamp(2.2rem, 5vw, 4.4rem);
      }

      h2 {
        font-size: clamp(1.4rem, 2vw, 2rem);
        display: flex;
        justify-content: space-between;
        align-items: baseline;
      }

      h2 span,
      .meta,
      .feed-note {
        color: var(--muted);
        font-size: 0.95rem;
      }

      .lede {
        max-width: 70ch;
        font-size: 1.1rem;
      }

      .grid {
        display: grid;
        gap: 20px;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        margin-top: 28px;
      }

      .stat {
        background: var(--panel-strong);
        border-radius: 18px;
        padding: 18px;
        border: 1px solid var(--border);
      }

      .stat strong {
        display: block;
        font-size: 2rem;
      }

      .warnings {
        margin-top: 20px;
        padding: 24px;
      }

      .hero-actions {
        margin-top: 24px;
      }

      .button-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        padding: 12px 18px;
        background: var(--accent);
        color: white;
        text-decoration: none;
      }

      .category {
        margin-top: 20px;
        padding: 24px;
      }

      .items {
        list-style: none;
        padding: 0;
        margin: 18px 0 0;
        display: grid;
        gap: 16px;
      }

      .items li {
        padding-top: 16px;
        border-top: 1px solid var(--border);
      }

      .items li:first-child {
        padding-top: 0;
        border-top: 0;
      }

      a {
        color: var(--accent);
      }

      p {
        margin: 10px 0 0;
      }

      ul {
        padding-left: 20px;
      }

      .ai-summary p {
        margin: 0 0 12px;
        line-height: 1.7;
      }

      .ai-summary p:last-child {
        margin-bottom: 0;
      }

      .sources {
        margin-top: 20px;
        border-top: 1px solid var(--border);
        padding-top: 16px;
      }

      .sources-toggle {
        cursor: pointer;
        color: var(--accent);
        font-size: 0.95rem;
        list-style: none;
        user-select: none;
      }

      .sources-toggle::-webkit-details-marker {
        display: none;
      }

      .sources-toggle::before {
        content: "▶ ";
        font-size: 0.7em;
      }

      details[open] .sources-toggle::before {
        content: "▼ ";
      }

      @media (max-width: 640px) {
        main {
          padding: 20px 14px 48px;
        }

        .hero,
        .warnings,
        .category {
          border-radius: 18px;
          padding: 18px;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <section class="hero">
        <div class="topbar">
          ${renderLanguageSwitcher(report.lang)}
        </div>
        <h1>${escapeHtml(reportHeading)}</h1>
        <p class="lede">${escapeHtml(report.intro)}</p>
        <div class="grid">
          <div class="stat">
            <div>${ui.generatedAt}</div>
            <strong>${escapeHtml(report.generatedAt.toLocaleString(ui.locale))}</strong>
          </div>
          <div class="stat">
            <div>${ui.reportTimeWindow}</div>
            <strong>${escapeHtml(report.timeWindowLabel)}</strong>
          </div>
          <div class="stat">
            <div>${ui.totalItems}</div>
            <strong>${report.totalItems}</strong>
          </div>
        </div>
        <p class="meta" style="margin-top: 18px;">${escapeHtml(activeFilters)}</p>
        <h2 style="margin-top: 28px;">${ui.sourceBreakdown} <span>DNB, AFM, FD</span></h2>
        <ul>${sourceSummary}</ul>
        <div class="hero-actions">
          <a class="button-link" href="/?lang=${escapeHtml(report.lang)}">${ui.backToDashboard}</a>
        </div>
      </section>
      ${failureHtml}
      ${categoryHtml}
    </main>
    <script>
      (() => {
        const buttons = document.querySelectorAll("[data-language-button]");
        buttons.forEach((button) => {
          button.addEventListener("click", () => {
            const targetLang = button.dataset.langTarget;
            if (!targetLang) {
              return;
            }

            const params = new URLSearchParams(window.location.search);
            params.set("lang", targetLang);
            window.location.href = "/report?" + params.toString();
          });
        });
      })();
    </script>
  </body>
</html>`;
}

function renderFeedOptions(selectedFeedKeys = FEEDS.map((feed) => feed.key)) {
  return FEEDS.map((feed) => {
    const checked = selectedFeedKeys.includes(feed.key) ? "checked" : "";
    return `<label class="feed-option">
      <input type="checkbox" name="feeds" value="${escapeHtml(feed.key)}" ${checked} />
      <span>
        <strong>${escapeHtml(feed.label)}</strong>
        <small>${escapeHtml(feed.url)}</small>
      </span>
    </label>`;
  }).join("");
}

function renderCategorySuggestions(languageKey = "nl") {
  return getCategorySuggestions()
    .map((category) => `<option value="${escapeHtml(getCategoryDisplayName(category, languageKey))}"></option>`)
    .join("");
}

function renderSelectedCategoryInputs(selectedCategories = []) {
  return selectedCategories
    .map(
      (category) =>
        `<input type="hidden" name="categories" value="${escapeHtml(category)}" data-category-value="${escapeHtml(category)}" />`,
    )
    .join("");
}

function renderSelectedCategoryList(selectedCategories = [], languageKey = "nl") {
  const ui = getUiText(languageKey);
  if (selectedCategories.length === 0) {
    return `<li class="selected-categories-empty">${ui.noSelectedCategories}</li>`;
  }

  return selectedCategories
    .map(
      (category) => `<li class="selected-category-item" data-category-item="${escapeHtml(category)}">
        <span>${escapeHtml(getCategoryDisplayName(category, languageKey))}</span>
        <button type="button" class="selected-category-remove" data-remove-category="${escapeHtml(category)}" aria-label="${ui.removeCategory} ${escapeHtml(category)}">${ui.removeCategory}</button>
      </li>`,
    )
    .join("");
}

function renderTimeWindowOptions(selectedTimeWindowKey = DEFAULT_TIME_WINDOW_KEY, languageKey = "nl") {
  return TIME_WINDOWS.map((windowOption) => {
    const selected = windowOption.key === selectedTimeWindowKey ? "selected" : "";
    return `<option value="${escapeHtml(windowOption.key)}" ${selected}>${escapeHtml(getTimeWindowLabel(windowOption.key, languageKey))}</option>`;
  }).join("");
}

function renderAppLanguageOptions(selectedLanguageKey = "nl") {
  return APP_LANGUAGES.map((language) => {
    const selected = language.key === selectedLanguageKey ? "selected" : "";
    return `<option value="${escapeHtml(language.key)}" ${selected}>${escapeHtml(language.label)}</option>`;
  }).join("");
}

function renderSummaryLanguageOptions(summaryLanguageKey = "nl", interfaceLanguageKey = "nl") {
  const labels = SUMMARY_LANGUAGE_LABELS[getAppLanguage(interfaceLanguageKey).key] || SUMMARY_LANGUAGE_LABELS.nl;
  return SUMMARY_LANGUAGES.map((language) => {
    const selected = language.key === summaryLanguageKey ? "selected" : "";
    return `<option value="${escapeHtml(language.key)}" ${selected}>${escapeHtml(labels[language.key] || language.key)}</option>`;
  }).join("");
}

function renderLanguageSwitcher(currentLanguageKey = "nl") {
  return `<div class="language-switcher" aria-label="${escapeHtml(getUiText(currentLanguageKey).languageSwitcher)}">
    ${APP_LANGUAGES.map((language) => {
      const isActive = language.key === currentLanguageKey;
      return `<button
        type="button"
        class="language-button${isActive ? " active" : ""}"
        data-language-button
        data-lang-target="${escapeHtml(language.key)}"
        aria-pressed="${isActive ? "true" : "false"}"
        aria-label="${escapeHtml(language.label)}"
        title="${escapeHtml(language.label)}"
      >${LANGUAGE_FLAGS[language.key] || language.key.toUpperCase()}</button>`;
    }).join("")}
  </div>`;
}

function renderHomePage(options = {}) {
  const lang = getAppLanguage(options.lang).key;
  const ui = getUiText(lang);
  const selectedFeedKeys = options.selectedFeedKeys || FEEDS.map((feed) => feed.key);
  const selectedCategories = options.selectedCategories || [];
  const selectedTimeWindowKey = options.selectedTimeWindowKey || DEFAULT_TIME_WINDOW_KEY;
  const categorizationMode = options.categorizationMode || "ai";
  const displayMode = options.displayMode || "articles";
  const summaryLanguage = options.summaryLanguage || "nl";
  const initialCategoriesJson = JSON.stringify(selectedCategories);
  return `<!DOCTYPE html>
<html lang="${escapeHtml(ui.htmlLang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${ui.appTitle}</title>
    <style>
      :root {
        --bg: #f4efe7;
        --panel: rgba(255, 252, 247, 0.94);
        --ink: #1d2a33;
        --muted: #566773;
        --accent: #0d6b5d;
        --border: rgba(29, 42, 51, 0.12);
      }

      body {
        margin: 0;
        min-height: 100vh;
        background: linear-gradient(135deg, #f4efe7, #e0efe7);
        font-family: Georgia, "Times New Roman", serif;
        color: var(--ink);
      }

      main {
        max-width: 960px;
        margin: 0 auto;
        padding: 28px 16px 48px;
      }

      article {
        position: relative;
        width: 100%;
        background: var(--panel);
        border: 1px solid var(--border);
        border-radius: 24px;
        padding: 32px;
        box-shadow: 0 18px 50px rgba(18, 35, 43, 0.12);
      }

      .topbar {
        position: absolute;
        top: 18px;
        right: 18px;
      }

      .language-switcher {
        display: inline-flex;
        gap: 6px;
        padding: 6px;
        border-radius: 999px;
        border: 1px solid var(--border);
        background: rgba(255, 255, 255, 0.82);
      }

      .language-button {
        width: 38px;
        height: 38px;
        padding: 0;
        border-radius: 999px;
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        cursor: pointer;
        font-size: 1.15rem;
      }

      .language-button.active {
        background: white;
        border-color: var(--border);
        box-shadow: 0 4px 12px rgba(18, 35, 43, 0.12);
      }

      form {
        display: grid;
        gap: 28px;
        margin-top: 28px;
      }

      .section {
        display: grid;
        gap: 14px;
      }

      .feeds {
        display: grid;
        gap: 12px;
      }

      .feed-option {
        display: flex;
        gap: 12px;
        align-items: flex-start;
        padding: 14px 16px;
        border-radius: 16px;
        border: 1px solid var(--border);
        background: rgba(255, 255, 255, 0.6);
      }

      .feed-option small,
      .hint {
        display: block;
        color: var(--muted);
      }

      input[type="text"] {
        width: 100%;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid var(--border);
        font: inherit;
        background: white;
      }

      select {
        width: 100%;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid var(--border);
        font: inherit;
        background: white;
      }

      .category-picker {
        display: grid;
        gap: 12px;
      }

      .category-input-row {
        display: flex;
        gap: 10px;
      }

      .category-input-row input {
        flex: 1;
      }

      .selected-categories {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .selected-category-item,
      .selected-categories-empty {
        border-radius: 999px;
        border: 1px solid var(--border);
        background: rgba(255, 255, 255, 0.8);
        padding: 8px 12px;
      }

      .selected-category-item {
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }

      .selected-categories-empty {
        color: var(--muted);
      }

      .radio-group {
        display: grid;
        gap: 12px;
      }

      .radio-option {
        display: flex;
        gap: 12px;
        align-items: flex-start;
        padding: 14px 16px;
        border-radius: 16px;
        border: 1px solid var(--border);
        background: rgba(255, 255, 255, 0.6);
        cursor: pointer;
      }

      .radio-option small {
        display: block;
        color: var(--muted);
      }

      .selected-category-remove {
        border: 0;
        background: transparent;
        color: var(--accent);
        padding: 0;
        cursor: pointer;
        text-decoration: underline;
      }

      button {
        border: 0;
        border-radius: 999px;
        padding: 14px 20px;
        font: inherit;
        background: var(--accent);
        color: white;
        cursor: pointer;
        width: fit-content;
      }

      a {
        color: var(--accent);
      }

      @media (max-width: 640px) {
        article {
          padding: 20px;
          border-radius: 18px;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <article>
        <div class="topbar">
          ${renderLanguageSwitcher(lang)}
        </div>
        <h1>${ui.appTitle}</h1>
        <p>${ui.appIntro}</p>
        <form action="/report" method="get" id="dashboard-form">
          <input type="hidden" name="lang" value="${escapeHtml(lang)}" />
          <section class="section">
            <h2>${ui.feedsHeading}</h2>
            <div class="feeds">${renderFeedOptions(selectedFeedKeys)}</div>
          </section>
          <section class="section">
            <h2>${ui.timeWindowHeading}</h2>
            <label for="time-window">${ui.timeWindowLabel}</label>
            <select id="time-window" name="timeWindow">
              ${renderTimeWindowOptions(selectedTimeWindowKey, lang)}
            </select>
          </section>
          <section class="section">
            <h2>${ui.categoriesHeading}</h2>
            <label for="category-input">${ui.categoriesLabel}</label>
            <div class="category-picker" data-category-picker data-empty-state="${escapeHtml(ui.noSelectedCategories)}" data-remove-label="${escapeHtml(ui.removeCategory)}" data-initial-categories='${escapeHtml(initialCategoriesJson)}'>
              <div class="category-input-row">
                <input
                  id="category-input"
                  type="text"
                  list="category-suggestions"
                  placeholder="${escapeHtml(ui.categoryPlaceholder)}"
                  autocomplete="off"
                />
                <button type="button" data-add-category>${ui.addCategory}</button>
              </div>
              <div data-category-inputs>
                ${renderSelectedCategoryInputs(selectedCategories)}
              </div>
              <ul class="selected-categories" data-selected-categories>
                ${renderSelectedCategoryList(selectedCategories, lang)}
              </ul>
            </div>
            <datalist id="category-suggestions">
              ${renderCategorySuggestions(lang)}
            </datalist>
            <p class="hint">${ui.selectedCategoriesHint}</p>
            <p class="hint">${ui.customCategoriesHint}</p>
          </section>
          <section class="section">
            <h2>${ui.displayHeading}</h2>
            <div class="radio-group" id="display-mode-group">
              <label class="radio-option">
                <input type="radio" name="displayMode" value="articles" ${displayMode === "articles" ? "checked" : ""} />
                <span><strong>${ui.displayArticles}</strong><small>${ui.displayArticlesHint}</small></span>
              </label>
              <label class="radio-option">
                <input type="radio" name="displayMode" value="summary" ${displayMode === "summary" ? "checked" : ""} />
                <span><strong>${ui.displaySummary}</strong><small>${ui.displaySummaryHint}</small></span>
              </label>
            </div>
            <div id="language-picker" style="margin-top: 14px; display: ${displayMode === "summary" ? "block" : "none"};">
              <label for="summaryLanguage">${ui.summaryLanguage}</label>
              <select id="summaryLanguage" name="summaryLanguage" style="margin-top: 8px;">
                ${renderSummaryLanguageOptions(summaryLanguage, lang)}
              </select>
            </div>
          </section>
          <section class="section">
            <h2>${ui.categorizationHeading}</h2>
            <div class="radio-group">
              <label class="radio-option">
                <input type="radio" name="categorizationMode" value="ai" ${categorizationMode === "ai" ? "checked" : ""} />
                <span><strong>${ui.categorizationAi}</strong><small>${ui.categorizationAiHint}</small></span>
              </label>
              <label class="radio-option">
                <input type="radio" name="categorizationMode" value="keywords" ${categorizationMode === "keywords" ? "checked" : ""} />
                <span><strong>${ui.categorizationKeywords}</strong><small>${ui.categorizationKeywordsHint}</small></span>
              </label>
            </div>
          </section>
          <button type="submit">${ui.submit}</button>
        </form>
        <p class="hint">${ui.envHint}</p>
      </article>
    </main>
    <script>
      (() => {
        const picker = document.querySelector("[data-category-picker]");
        if (!picker) {
          return;
        }

        const input = picker.querySelector("#category-input");
        const addButton = picker.querySelector("[data-add-category]");
        const inputsContainer = picker.querySelector("[data-category-inputs]");
        const list = picker.querySelector("[data-selected-categories]");
        const emptyState = picker.dataset.emptyState;
        const removeLabel = picker.dataset.removeLabel;
        const initialCategories = JSON.parse(picker.dataset.initialCategories || "[]");
        const selectedCategories = new Map();

        const normalizeCategoryName = (value) => value.trim().replace(/\\s+/g, " ");

        const escapeHtml = (value) =>
          value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");

        const render = () => {
          inputsContainer.innerHTML = [...selectedCategories.values()]
            .map(
              (category) =>
                '<input type="hidden" name="categories" value="' +
                escapeHtml(category) +
                '" data-category-value="' +
                escapeHtml(category) +
                '" />',
            )
            .join("");

          if (selectedCategories.size === 0) {
            list.innerHTML = '<li class="selected-categories-empty">' + emptyState + "</li>";
            return;
          }

          list.innerHTML = [...selectedCategories.values()]
            .map(
              (category) =>
                '<li class="selected-category-item" data-category-item="' +
                escapeHtml(category) +
                '"><span>' +
                escapeHtml(category) +
                '</span><button type="button" class="selected-category-remove" data-remove-category="' +
                escapeHtml(category) +
                '" aria-label="' +
                escapeHtml(removeLabel) +
                " " +
                escapeHtml(category) +
                '">' +
                escapeHtml(removeLabel) +
                "</button></li>",
            )
            .join("");
        };

        const addCategory = (rawValue) => {
          const category = normalizeCategoryName(rawValue);
          if (!category) {
            return;
          }

          const key = category.toLowerCase();
          if (!selectedCategories.has(key)) {
            selectedCategories.set(key, category);
            render();
          }

          input.value = "";
          input.focus();
        };

        initialCategories.forEach((category) => {
          const normalized = normalizeCategoryName(category);
          if (normalized) {
            selectedCategories.set(normalized.toLowerCase(), normalized);
          }
        });

        render();

        addButton.addEventListener("click", () => addCategory(input.value));
        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            addCategory(input.value);
          }
        });

        list.addEventListener("click", (event) => {
          const button = event.target.closest("[data-remove-category]");
          if (!button) {
            return;
          }

          selectedCategories.delete(button.dataset.removeCategory.toLowerCase());
          render();
          input.focus();
        });
      })();

      (() => {
        const radios = document.querySelectorAll('input[name="displayMode"]');
        const languagePicker = document.getElementById("language-picker");
        radios.forEach((radio) => {
          radio.addEventListener("change", () => {
            languagePicker.style.display = radio.value === "summary" ? "block" : "none";
          });
        });
      })();

      (() => {
        const form = document.getElementById("dashboard-form");
        const buttons = document.querySelectorAll("[data-language-button]");
        buttons.forEach((button) => {
          button.addEventListener("click", () => {
            const targetLang = button.dataset.langTarget;
            if (!form || !targetLang) {
              return;
            }

            const formData = new FormData(form);
            formData.set("lang", targetLang);
            const params = new URLSearchParams();
            for (const [key, value] of formData.entries()) {
              params.append(key, value);
            }

            window.location.href = "/?" + params.toString();
          });
        });
      })();
    </script>
  </body>
</html>`;
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`);
  const lang = getAppLanguage(url.searchParams.get("lang")).key;
  const ui = getUiText(lang);

  if (request.method !== "GET") {
    response.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    response.end(ui.methodNotAllowed);
    return;
  }

  if (url.pathname === "/") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(renderHomePage({ lang }));
    return;
  }

  if (url.pathname === "/report") {
    const selectedFeedKeys = uniqueByName(url.searchParams.getAll("feeds"));
    const selectedFeeds = FEEDS.filter(
      (feed) => selectedFeedKeys.length === 0 || selectedFeedKeys.includes(feed.key),
    );
    const selectedTimeWindow = getTimeWindow(url.searchParams.get("timeWindow") || DEFAULT_TIME_WINDOW_KEY);
    const selectedCategories = getSelectedCategoriesFromSearchParams(url.searchParams);
    const useAi = (url.searchParams.get("categorizationMode") || "ai") === "ai";
    const categoryRules = buildCategoryRules(selectedCategories);
    const feedResults = await Promise.all(selectedFeeds.map((feed) => fetchFeed(feed, categoryRules)));

    // Filter eerst op tijdsvenster en geselecteerde feeds, zodat Claude alleen
    // relevante artikelen verwerkt.
    const selectedFeedLabels = selectedFeeds.map((feed) => feed.label);
    const candidateItems = feedResults
      .flatMap((result) => result.items)
      .filter((item) => isWithinDays(item.publishedAt, selectedTimeWindow.days))
      .filter((item) => selectedFeedLabels.length === 0 || selectedFeedLabels.includes(item.source));

    // Categoriseer alleen met de door de gebruiker gekozen categorieën.
    // Zonder keuze: gebruik alle ingebouwde categorieën.
    const categoryNames = selectedCategories.length > 0
      ? selectedCategories
      : CATEGORY_RULES.map((rule) => rule.name);

    let categorizedByClaude = false;
    if (useAi && anthropic) {
      try {
        const categories = await assignCategoriesWithClaude(candidateItems, categoryNames);
        candidateItems.forEach((item, i) => {
          item.category = categories[i];
        });
        categorizedByClaude = true;
      } catch (error) {
        console.error("Claude categorisatie mislukt, terugvallen op keyword-matching:", error.message);
      }
    }

    const displayMode = url.searchParams.get("displayMode") === "summary" ? "summary" : "articles";
    const summaryLanguage = SUMMARY_LANGUAGES.find((l) => l.key === url.searchParams.get("summaryLanguage"))?.key || "nl";

    const report = buildReport(feedResults, {
      days: selectedTimeWindow.days,
      lang,
      timeWindowKey: selectedTimeWindow.key,
      selectedFeeds: selectedFeeds.map((feed) => feed.label),
      selectedCategories,
      categorizedByClaude,
    });
    report.displayMode = displayMode;
    report.summaryLanguage = summaryLanguage;
    report.summaries = new Map();

    if (displayMode === "summary" && anthropic && report.categories.length > 0) {
      try {
        report.summaries = await generateCategorySummariesWithClaude(report.categories, summaryLanguage);
      } catch (error) {
        console.error("Samenvatting genereren mislukt, artikelen worden getoond:", error.message);
      }
    }

    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(renderHtml(report));
    return;
  }

  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  response.end(ui.notFound);
});

const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
const currentFile = fileURLToPath(import.meta.url);

if (entryFile === currentFile) {
  server.on("error", (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });

  server.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

export {
  buildCategoryRules,
  FEEDS,
  getCanonicalCategoryName,
  getCategorySuggestions,
  getCategoryDisplayName,
  server,
  splitCategoryInput,
};
