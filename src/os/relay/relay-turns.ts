// ── BOD 中继回执状态机+两级队列语义面（W2-4·C9/M-8/B10-1 §二 2.2）──
// 真源: B10-1 设计卷 §二 2.2（两级队列 L0 恒前 L1+E2 ≤5s 入队回执+显式打断→被打断自动件
// 同 msg_id 重新入队 journal 不丢不双投 Q-1/Q-2）+B10-2 v1.1 §二 M-7（msg_id 客户端生成·
// 同 msg_id 异内容 409·重投带「上次被打断」标记·requeue 与 F-N2 去重区分）+M-8（分级白名单
// env·清单外 fail-closed 挂 CEO 挂起队列·兜底三律形）+M-1 终形（C1 勘正形——cancel=client
// abort 本地面+中继队列面排·被打断件同 msg_id 重入队）。
// E2 回执面: accept 即回执（{queued:true,position,msg_id}）——帧面接线=relay WS 通道
// （queued update 判别 ACP_RELAY_QUEUED_UPDATE 客户端已锚·本文件=状态机+语义层）。
// Q-2 验收案内测: 显式打断 cancel→turn interrupted→同 msg_id 重入队（journal 不丢·
// results 零 set=零双投挡·H-1 修形 D1 语义承）。
export type TurnPhase = 'queued' | 'dispatched' | 'running' | 'result' | 'interrupted' | 'requeued' | 'perm-held';

export interface TurnRecord {
  msgId: string;
  seat: string;
  promptText: string;
  priority: 'ceo' | 'human' | 'task' | 'remind';
  phase: TurnPhase;
  /** 重投标记（M-7「上次被打断」·requeue 面·与 F-N2 去重区分——requeue=true 件完成时不入去重挡）。 */
  interruptedRetry?: boolean;
  at: string;
}

// ── M-8 分级白名单（env 形·兜底三律）──
export interface PermAllowlistConfig {
  /** 白名单类目清单（env TCOS_RELAY_PERM_ALLOWLIST JSON 数组——例 ["fs.read","net.get"]）。 */
  categories: string[];
}

export function resolvePermAllowlist(env: NodeJS.ProcessEnv = process.env): PermAllowlistConfig {
  const raw = env.TCOS_RELAY_PERM_ALLOWLIST?.trim();
  if (!raw) return { categories: [] }; // 未设=全拒形（fail-closed·M-8 唯一权限形——清单外挂起）
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch {
    throw new Error('TCOS_START_REFUSED: TCOS_RELAY_PERM_ALLOWLIST 坏 JSON——权限白名单 fail-closed 拒启（兜底三律）。');
  }
  if (!Array.isArray(parsed) || !parsed.every((c) => typeof c === 'string')) {
    throw new Error('TCOS_START_REFUSED: TCOS_RELAY_PERM_ALLOWLIST 须为字符串数组——fail-closed 拒启。');
  }
  return { categories: parsed as string[] };
}

/** 权限判（M-8 唯一权限形）: 白名单内=auto-allow·清单外=fail-closed 挂 CEO 挂起队列（知会面）。 */
export function permDecision(config: PermAllowlistConfig, category: string): { decision: 'allow' | 'hold-ceo' } {
  return config.categories.includes(category) ? { decision: 'allow' } : { decision: 'hold-ceo' };
}

/**
 * turn 状态机（relay 面·ArbiterQueue 消费语义层）。
 * 流转: queued→(pump dispatch)→running→(result)→result 终态｜(interrupt)→interrupted→
 * (requeue 同 msg_id)→queued〔interruptedRetry=true〕→...——journal 不丢不双投：
 * interrupted 面 results 零 set（H-1 D1 语义）·requeue 件完成时正常入 results（F-N2 去重区分=
 * 重投完成件去重合法·被打断未完成件零挡）。
 */
export class TurnStateMachine {
  private turns = new Map<string, TurnRecord>();
  private ceoSuspended: TurnRecord[] = []; // M-8 清单外挂起队列（CEO 知会面）

  record(turn: TurnRecord): void {
    this.turns.set(turn.msgId, turn);
  }

  get(msgId: string): TurnRecord | undefined {
    return this.turns.get(msgId);
  }

  /** E2 入队回执投影（accept 即回·≤5s 面=帧通道接线层担·本面=零延迟语义）。 */
  queuedReceipt(msgId: string): { queued: true; position: number; msg_id: string } | { queued: false; reason: string } {
    const t = this.turns.get(msgId);
    if (!t || t.phase !== 'queued') return { queued: false, reason: t ? `phase=${t.phase}` : 'not_found' };
    return { queued: true, position: 0, msg_id: msgId }; // position 精值=ArbiterQueue accept 回执（对表面）
  }

  /** 同 msg_id 异内容 409 面（M-7）：重投内容校验（零覆盖已录内容）。 */
  contentConflict(msgId: string, promptText: string): boolean {
    const t = this.turns.get(msgId);
    return Boolean(t && t.promptText !== promptText);
  }

  /** 打断→重入队（C1 勘正形+M-7 重投标记·journal 不丢不双投）。 */
  requeueInterrupted(msgId: string): TurnRecord | null {
    const t = this.turns.get(msgId);
    if (!t || (t.phase !== 'running' && t.phase !== 'dispatched')) return null;
    t.phase = 'requeued';
    t.interruptedRetry = true;
    t.at = new Date().toISOString();
    this.turns.set(msgId, t);
    return t;
  }

  /** M-8 挂起队列: 清单外权限件挂 CEO 面零静默拒（知会面=journal/事件谱）。 */
  suspendForCeo(msgId: string, category: string): void {
    const t = this.turns.get(msgId);
    if (!t) return;
    t.phase = 'perm-held';
    this.ceoSuspended.push(t);
    void category;
  }

  suspendedForCeo(): TurnRecord[] { return [...this.ceoSuspended]; }
}
