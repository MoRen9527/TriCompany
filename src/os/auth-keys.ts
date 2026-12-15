// ── TD-024 D3 鉴权身份键正形（CEO 2026-12-15 21:12 令增·21:24 统一批）──
// 三道门身份语义：caller 表=派单权 5 席键（ceo/m-duty-cos/r-duty-cos/r-cos/m-cos）；
// daemon 表=4 域键（mmc/mlc/rmc/rlc·与 D1 同源）；board 身份表=ceo（bod 动作入此身份）
// +四域 COS（board-store kind 'bod'=机制面保留·relay 写面门照旧）。
// 兼容窗：env 侧新旧键并存双读≥1 release 窗（只写新键）——窗控=env 旧键条目存在性
// （查表按原样键·旧键条目在=窗内通；SDE 随下一 release 窗清=窗闭·旧键自然 401 拒）；
// 身份透出（journal/audit/读数）一律归一标准新键。dev 键退役（git 仓名不进产品概念·
// 「bod 借 dev 键形」身份错位同清）；trimmc/trirlc 主控名键退役（主控名不冒充调用方
// 身份——不赋新席身份映射，双读窗内 token 仍通·身份如实透出原键名，env 随窗清即拒）。
// 中继 ceo 键先例=relay/relay-server.ts（token→seat 反查·唯一匹配=身份真源）。

/**
 * caller 表旧键→标准席键归一（bod 动作=CEO 身份·转形预留：董事会成立前 bod 动作视为
 * CEO 作出，成立后=董事会决议——身份语义容纳转形）。
 */
export const CALLER_KEY_ALIASES: Record<string, string> = {
  bod: 'ceo',
  dev: 'ceo',
};

/** daemon 表旧键→4 域标准键归一（tri- 前缀与 r-local 混形同清·与 D1 同窗）。
 *  逐键依据（TD-024 返修 2026-12-15·CTO 裁决卷 §二证据链收录）：字面同构 tri+域短名
 *  ——trirmc=TriRMC→rmc·trimmc=TriMMC→mmc·trirlc=TriRLC→rlc·trimlc=TriMLC→mlc；
 *  现役探针 scripts/ops/liveness-probes.ps1 L84-85 对表（trirlc=8711 TriRLC·trimlc=8713
 *  TriMLC）；RLC/MLC 两仓零上报实现=零行为证据·归一只认字面+同构。 */
export const DAEMON_KEY_ALIASES: Record<string, string> = {
  trirmc: 'rmc',
  trimmc: 'mmc',
  trirlc: 'rlc',
  trimlc: 'mlc',
  'r-local': 'rlc',
};

/** caller 键→标准席键归一（未知名原样透出·不发明身份）。 */
export function canonicalCallerKey(key: string): string {
  return CALLER_KEY_ALIASES[key] ?? key;
}

/** daemon 键→标准域键归一（未知名原样透出·不发明身份）。 */
export function canonicalDaemonKey(key: string): string {
  return DAEMON_KEY_ALIASES[key] ?? key;
}
