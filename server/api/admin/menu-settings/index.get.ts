/** 后台菜单自定义设置：分组内排序 / 重命名 / 更换图标（不支持新增删除与修改路径） */
export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(getAdminMenuSettings());
});
