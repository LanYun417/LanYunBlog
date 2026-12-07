/** 图形验证码：公开接口，供友链申请等表单使用 */
export default defineEventHandler(async () => {
  return createCaptcha();
});
