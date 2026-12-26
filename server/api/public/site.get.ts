import { getPublicTaxonomy } from '../../utils/content';

export default defineEventHandler(() => {
  const taxonomy = getPublicTaxonomy();
  return ok({
    site: getSiteSettings(),
    author: getAuthor(),
    stats: getSiteStats(taxonomy),
    categories: getCategoryTree(taxonomy.categories),
    tags: taxonomy.tags,
    archives: getArchives(),
  });
});
