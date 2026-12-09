import { BraveWebResult, NormalizedSearchResult } from '../interfaces/search-result.interface.js';

const PRIORITY_DOMAINS = [
  'who.int',
  'escardio.org',
  'heart.org',
  'aha.org',
  'nice.org.uk',
  'cdc.gov',
  'nih.gov',
  'ncbi.nlm.nih.gov',
  'pubmed.ncbi.nlm.nih.gov',
  'europepmc.org',
  'ebi.ac.uk',
  'acc.org',
  'medlineplus.gov',
  'hopkinsmedicine.org',
  'clevelandclinic.org',
  'cochranelibrary.com',
  'bmj.com',
  'nejm.org',
  'jamanetwork.com',
  'thelancet.com',
  'mayoclinic.org',
  'nhs.uk',
];

const EXCLUDED_DOMAINS = [
  'reddit.com',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'twitter.com',
  'x.com',
  'quora.com',
  'pinterest.com',
  'amazon.',
  'ebay.',
];

const MEDICAL_TERMS = [
  'chest pain',
  'thoracic',
  'cardiac',
  'cardiology',
  'emergency',
  'clinical',
  'guideline',
  'assessment',
  'medical',
  'health',
  'douleur thoracique',
  'urgence',
  'clinique',
  'recommandation',
  'infirm',
];

const isString = (value: unknown): value is string => typeof value === 'string';

const parsePublishedAt = (value: unknown): Date | null => {
  if (!isString(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const hasDomain = (hostname: string, domain: string): boolean =>
  hostname === domain || hostname.endsWith(`.${domain}`);

export const filterAndRankSources = (
  rawResults: BraveWebResult[],
  query: string,
  limit = 8,
): NormalizedSearchResult[] => {
  const queryTerms = query.toLowerCase().split(/\s+/).filter((term) => term.length >= 4);
  const normalized: NormalizedSearchResult[] = [];

  for (const raw of rawResults) {
    if (!isString(raw.title) || !raw.title.trim() || !isString(raw.url)) continue;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(raw.url);
    } catch {
      continue;
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) continue;
    const hostname = parsedUrl.hostname.toLowerCase();
    if (EXCLUDED_DOMAINS.some((domain) => hasDomain(hostname, domain))) continue;

    const title = raw.title.trim();
    const snippet = isString(raw.description) && raw.description.trim() ? raw.description.trim() : null;
    const searchableText = `${title} ${snippet ?? ''}`.toLowerCase();
    const isPriorityDomain = PRIORITY_DOMAINS.some((domain) => hasDomain(hostname, domain));
    const medicalTermMatches = MEDICAL_TERMS.filter((term) => searchableText.includes(term)).length;
    const queryTermMatches = queryTerms.filter((term) => searchableText.includes(term)).length;

    if (!isPriorityDomain && medicalTermMatches === 0) continue;

    const relevanceScore = Math.min(100, 30 + (isPriorityDomain ? 40 : 0) + medicalTermMatches * 8 + queryTermMatches * 3);
    const sourceName = isString(raw.profile?.long_name)
      ? raw.profile.long_name
      : isString(raw.profile?.name)
        ? raw.profile.name
        : hostname;

    normalized.push({
      title,
      url: parsedUrl.toString(),
      snippet,
      sourceName,
      publishedAt: parsePublishedAt(raw.published_at),
      relevanceScore,
    });
  }

  return normalized.sort((a, b) => b.relevanceScore - a.relevanceScore).slice(0, limit);
};
