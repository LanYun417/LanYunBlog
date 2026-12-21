/**
 * 启用运行日志采集：把 console 输出同时写入 data/logs/runtime-YYYY-MM-DD.log。
 * 文件名前缀 00- 让它最先注册，尽早捕获后续插件的启动日志。
 */
import { installRuntimeLogConsole } from '../utils/runtimeLog';

export default defineNitroPlugin(() => {
  installRuntimeLogConsole();
  console.info('[runtime-log] 运行日志已启用（data/logs/runtime-YYYY-MM-DD.log）');
});
