// ── COS_HANDLE 单源（B1 批 P1-1·TOS 写入面统一鉴权同批）──
// 之前双处定义（native-first-router/task-supervisor 各内嵌一表·task-supervisor 旧表缺
// r-local=r-local 任务催办 COS_HANDLE['r-local'] undefined→employeeId=undefined→
// URL /agents/undefined/（TC-F6 实锚））——单源化四域全表·两处 import。
export const COS_HANDLE: Record<string, string> = {
  'r-hy': 'r-duty-cos',
  'm-sg': 'm-duty-cos',
  'm-local': 'm-cos',
  'r-local': 'r-cos',
};

/** 域键→域 COS 席（未路由域=undefined·调用方须显式报错禁回落——P1-2）。 */
export function cosHandleFor(domain: string): string | undefined {
  return COS_HANDLE[domain];
}
