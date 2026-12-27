/** FADE-008 路由打标器纯函数族（§1279 一期·零依赖 core 件——防 workflow→router→score-cli
 * →workflow 循环 import：fade008-workflow 的 createCharter 增量打标面 import 本件·
 * fade008-router.ts（auto-dispatch/auto-score 面）重导出对表·同值同源单点）。
 *
 * 内容=机械闸四道打标器码面化（§11.4 现役规则）+打标序四层拼装——判定序/打标序/
 * 信号面语义详见 fade008-router.ts 头注（正身承载件）。
 */

export type RoutingType = 'minimal' | 'agile' | 'ipd';

/** 机械闸四道输入信号面（§11.4 判据·打标实例输入形） */
export interface RoutingSignals {
  entries_count?: number;
  semantic_new?: boolean;
  interface_change?: boolean;
  dependency_change?: boolean;
  touches_production_release_security?: boolean;
  cross_module_or_commercial?: boolean;
  config_docs_scripts_only?: boolean;
}

export interface GateHit {
  gate: string;
  hit: boolean;
  detail: string;
}

export interface ClassifyResult {
  type: RoutingType | null;
  hits: GateHit[];
  machine_type: RoutingType | null;
  note: string;
}

/** 机械闸四道判定（③④ 强判先→①→②·逐道命中读数·全不命中=none 留 COS 兜底）。 */
export function machineGateClassify(signals: RoutingSignals): ClassifyResult {
  const s = signals ?? {};
  const entries = typeof s.entries_count === 'number' && s.entries_count >= 0 ? s.entries_count : undefined;
  const semanticNew = s.semantic_new === true;
  const interfaceChange = s.interface_change === true;
  const dependencyChange = s.dependency_change === true;
  const threeGate = semanticNew || interfaceChange || dependencyChange;
  const prod = s.touches_production_release_security === true;
  const crossModule = s.cross_module_or_commercial === true;
  const configOnly = s.config_docs_scripts_only === true;

  const hits: GateHit[] = [
    { gate: '④跨模块/商业面', hit: crossModule, detail: crossModule ? '跨模块或商业面边界命中→ipd（强判）' : '未命中' },
    { gate: '③production/release/安全面', hit: prod, detail: prod ? '触 production/release/安全面命中→ipd（强判）' : '未命中' },
    { gate: '①三类闸/多条目', hit: threeGate || (entries !== undefined && entries > 1), detail: `三类闸=${threeGate ? '命中(' + [semanticNew && '语义新增', interfaceChange && '接口变更', dependencyChange && '依赖变更'].filter(Boolean).join('/') + ')' : '未命中'}·多条目=${entries !== undefined && entries > 1 ? `命中(${entries}条)` : '未命中'}→agile` },
    { gate: '②单条目+非三类+纯配置族', hit: (entries === undefined || entries === 1) && !threeGate && configOnly, detail: `单条目=${entries === undefined || entries === 1 ? '是' : '否'}·非三类=${!threeGate}·纯配置族=${configOnly ? '是' : '否'}→minimal` },
  ];

  let machine_type: RoutingType | null = null;
  if (prod || crossModule) machine_type = 'ipd';
  else if (threeGate || (entries !== undefined && entries > 1)) machine_type = 'agile';
  else if ((entries === undefined || entries === 1) && !threeGate && configOnly) machine_type = 'minimal';

  return {
    type: machine_type,
    hits,
    machine_type,
    note: machine_type
      ? `机械闸四道判=type:${machine_type}（§11.4 码面化·打标序第三层）`
      : '机械闸四道零命中（none）→COS 打标兜底层（§11.4 第四层）',
  };
}

export interface TypePrecedenceResult {
  type: RoutingType | null;
  source: 'ceo' | 'recommended' | 'machine' | 'none';
  machine: ClassifyResult;
  detail: string;
}

/** 打标序四层拼装：CEO 明示＞recommended_type 初标＞机械闸＞COS 兜底（none）。 */
export function applyTypePrecedence(
  ceoType: unknown,
  recommendedType: unknown,
  signals: RoutingSignals,
  CHARTER_TYPES: readonly string[],
): TypePrecedenceResult {
  const machine = machineGateClassify(signals);
  const valid = (v: unknown): v is RoutingType => typeof v === 'string' && (CHARTER_TYPES as readonly string[]).includes(v);
  if (valid(ceoType)) {
    return { type: ceoType, source: 'ceo', machine, detail: `打标序①CEO 明示=type:${ceoType}（机械闸读数随附不覆盖）` };
  }
  if (valid(recommendedType)) {
    return { type: recommendedType, source: 'recommended', machine, detail: `打标序②recommended_type 初标=${recommendedType}（机械闸读数随附不覆盖）` };
  }
  if (machine.type) {
    return { type: machine.type, source: 'machine', machine, detail: machine.note };
  }
  return { type: null, source: 'none', machine, detail: '打标序走完零标（CEO/初标/机械闸全缺）→COS 打标兜底（§11.4）' };
}
