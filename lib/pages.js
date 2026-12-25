// The public pages of the site: which ones are counted in analytics, and what they are called in the admin panel.
// A new top-level page must be added here (and to public/_routes.json if it shows prices).
export const PAGE_RE = /^\/(?:(?:privacy|terms|business-software|industries(?:\/[a-z-]{2,40})?)\/)?$/;

const NAMES = {
  '/': 'Home page', '/privacy/': 'Privacy policy', '/terms/': 'Terms of Service',
  '/business-software/': 'Business software', '/industries/': 'All industries',
  '/industries/realestate/': 'Industry: Real estate',
};
export const pageName = (p) => {
  if (Object.hasOwn(NAMES, p)) return NAMES[p];
  const slug = /^\/industries\/([a-z-]+)\/$/.exec(p)?.[1]?.replace(/-/g, ' ');
  return slug ? `Industry: ${slug[0].toUpperCase()}${slug.slice(1)}` : p;
};
