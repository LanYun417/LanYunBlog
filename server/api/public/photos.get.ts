/** 前台相册：单相册模式，直接返回全部照片（不再区分相册） */
export default defineEventHandler(() => {
  return ok(listAllPhotos());
});