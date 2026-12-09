export default defineEventHandler(() => {
  return ok({
    site: getSiteSettings(),
    author: getAuthor(),
    stats: getSiteStats(),
    categories: getCategoryTree(),
    tags: listTags(),
    archives: getArchives(),
  });
});
