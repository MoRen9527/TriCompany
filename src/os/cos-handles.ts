// ── COS_HANDLE 单源（B1 批 P1-1·TOS 写入面统一鉴权同批；TD-024 D1 标准域键 2026-12-15）──
// 之前双处定义（native-first-router/task-supervisor 各内嵌一表·task-supervisor 旧表缺 R 面
// 本地域条目→催办 COS_HANDLE 未命中→employeeId=undefined→URL /agents/undefined/（TC-F6 实锚））
// ——单源化四域全表·两处 import。
// TD-024 D1（CEO 2026-12-15 令·两面四域标准键）：键=标准四域键（rmc/mmc/mlc/rlc）——
// M 面 Tri-Meta（元虚拟）=mmc/mlc·R 面 Tri-Reality（元现实）=rmc/rlc；值=对应域 COS 席不动。
// 机器名/本地描述符派生旧键（r-hy 等退役）经 DOMAIN_KEY_ALIASES 读入归一（下方），写面只写新键。
export const COS_HANDLE: Record<string, string> = {
  rmc: 'r-duty-cos',
  mmc: 'm-duty-cos',
  mlc: 'm-cos',
  rlc: 'r-cos',
};

/** 域键→域 COS 席（未路由域=undefined·调用方须显式报错禁回落——P1-2）。 */
export function cosHandleFor(domain: string): string | undefined {
  return COS_HANDLE[domain];
}

/**
 * TD-024 D1 读入别名归一表（旧键→标准四域键）——唯一例外清单位（src/os 域键面 grep
 * 旧键字面量仅此一处+auth-keys.ts daemon 别名表）：历史 journal append-only 不改写，
 * 读面归一（dispatch 读面/seats 读面）·请求读入归一（target_domain 旧键兼容）·
 * 写面只写新键。兼容窗≥1 release（窗控=调用方残余·旧键退役=下一 release 窗随窗清）。
 */
export const DOMAIN_KEY_ALIASES: Record<string, string> = {
  'r-hy': 'rmc',     // 旧键=机器名派生（R 面·河源机位语境）
  'r-local': 'rlc',  // 旧键=本地描述符派生（R 面）
  'm-sg': 'mmc',     // 旧键=机器名派生（M 面·新加坡机位语境）
  'm-local': 'mlc',  // 旧键=本地描述符派生（M 面）
};

/** 旧域键/标准域键→标准四域键归一（未知名原样透出·不发明）。 */
export function canonicalDomainKey(domain: string | undefined | null): string {
  if (!domain) return domain as string;
  return DOMAIN_KEY_ALIASES[domain] ?? domain;
}
