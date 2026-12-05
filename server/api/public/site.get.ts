export default defineEventHandler(() => {
  return {
    site: getSiteSettings(),
    author: getAuthor(),
    stats: getSiteStats(),
    categories: getCategoryTree(),
    tags: listTags(),
    archives: getArchives(),
  };
});
