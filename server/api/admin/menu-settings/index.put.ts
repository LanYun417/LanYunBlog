/** 保存后台菜单自定义设置：只接受已知菜单项的排序/命名/图标覆盖，未知项静默丢弃 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const body = await readBody<unknown>(event);
  return ok(writeAdminMenuSettings(body));
});
