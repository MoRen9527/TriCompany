// ── 启动面薄壳（T1 systemd ExecStart 直跑形·部署窗代补 2026-12-29·候 FSD 复认）──
// trial-server.ts=工厂库件（createTrialServer 导出·零 main 面——ExecStart 直跑=加载即静默退实锚）
// 本件=薄壳：工厂实例化+listen 常驻——零业务逻辑（护栏/边界全在工厂件·零第二事实源）
import { createTrialServer } from './trial-server.js';

const { server, port } = createTrialServer();
server.listen(port, () => {
  console.log(`[trial] listening on :${port}`);
});
