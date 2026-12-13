// ── BOD 中继 L1 输入租约（W2-3·M-5 两层租约·B10 面）──
// 真源: B10-2 v1.1 §一 M-5（B10 先实现输入租约·TOS 现役无 lease/epoch 实锚不候 J7·
// **两层不混用铁律**: L2 写主租约=J7 面·L1 输入租约=B10 面）+M-5 补节（m5-lease-state-
// machine-supplement.md·状态机四态 free/held/relinquishing/transferred+CEO 抢笔规则）
// +W2-3 派工令（CEO token 请求即夺 L1+relinquish 通知+只读降级+只读试用挂接分级 env 形:
// 缺省 7 运营日 TTL 机械门+72h 加速通道〔三条件全绿或 CEO 明示即转〕+零越权一票否决·
// 产品语义面候 CPO 对齐注）。
// J7 epoch 同套 API 族: acquire/renew/release（形对表——L1 面 id=lease epoch 计数·
// 零协议面共享·两层零混用照铁律）。
// 兜底三律: env 供值（TCOS_RELAY_TRIAL_DAYS/TCOS_RELAY_TRIAL_FASTTRACK_H）·非法值=
// 拒启 fail-closed（零静默缺省）·零越权一票否决=机械判据（CEO 身份=反查 seat==ceo·
// W1-5① 反查形·头自报无效）。

export type LeaseState = 'free' | 'held' | 'relinquishing' | 'transferred';

export interface LeaseHolder {
  seat: string;
  /** 挂接连接标识（WS 连接面·断连=release 触发面）。 */
  connId: string;
  /** 是否只读试用态挂接（trial 面·零输入租约竞争资格）。 */
  trial: boolean;
}

export interface LeaseTrialConfig {
  /** 试用 TTL（运营日·机械门——缺省 7）。 */
  trialDays: number;
  /** 加速通道窗（小时·三条件全绿或 CEO 明示即转——缺省 72）。 */
  fasttrackHours: number;
}

export interface LeaseTrialMetrics {
  /** 加速通道三条件（真传输实测/UX 硬门过/自动派工在跑——语义面候 CPO 对齐·机械判据=布尔三联）。 */
  condRealTransport: boolean;
  condUxHardGates: boolean;
  condAutoDispatchLive: boolean;
}

export function resolveTrialConfig(env: NodeJS.ProcessEnv = process.env): LeaseTrialConfig {
  const daysRaw = env.TCOS_RELAY_TRIAL_DAYS?.trim();
  const fastRaw = env.TCOS_RELAY_TRIAL_FASTTRACK_H?.trim();
  const days = daysRaw ? Number(daysRaw) : 7;
  const fast = fastRaw ? Number(fastRaw) : 7 * 24;
  if (!Number.isFinite(days) || days <= 0) {
    throw new Error('TCOS_START_REFUSED: TCOS_RELAY_TRIAL_DAYS 非法（须正数·运营日）——试用分级 fail-closed 拒启（兜底三律零静默缺省）。');
  }
  if (!Number.isFinite(fast) || fast <= 0) {
    throw new Error('TCOS_START_REFUSED: TCOS_RELAY_TRIAL_FASTTRACK_H 非法（须正数·小时）——试用分级 fail-closed 拒启。');
  }
  return { trialDays: days, fasttrackHours: fast };
}

export interface LeaseEvent {
  type: 'acquired' | 'renewed' | 'released' | 'ceo-seized' | 'relinquish-notify' | 'transferred' | 'trial-denied';
  seat: string;
  epoch: number;
  at: string;
  extra?: Record<string, unknown>;
}

/**
 * L1 输入租约管理器（B10 面·单 relay 一实例）。
 * 状态机: free→(acquire)→held→(release|ceo 抢笔)→free|relinquishing→(确认)→transferred→free。
 * CEO 抢笔: 反查 seat==ceo 请求即夺（不等待 relinquish 确认·held/relinquishing 皆可夺·
 * 现持有者收 relinquish-notify+只读降级——M-5 补节 CEO 优先硬门落地形）。
 * 试用挂接: trial=true=零租约竞争资格（acquire 拒·trial-denied）——零越权一票否决=
 * ceo 身份强制 held（trial 不可挂 ceo 位——机械判据）。
 */
export class LeaseManager {
  private state: LeaseState = 'free';
  private holder: LeaseHolder | null = null;
  private epoch = 0;
  private readonly trialConfig: LeaseTrialConfig;
  private readonly events: LeaseEvent[] = [];

  constructor(trialConfig?: LeaseTrialConfig, private readonly journal?: { append(event: LeaseEvent): void }) {
    this.trialConfig = trialConfig ?? resolveTrialConfig();
  }

  current(): { state: LeaseState; holder: LeaseHolder | null; epoch: number } {
    return { state: this.state, holder: this.holder, epoch: this.epoch };
  }

  /** 挂接态判（W2-5 扇出分级面）: trial 挂接=只读跟随·非 trial=租约资格。 */
  isReadOnlySeat(seat: string): boolean {
    return this.holder?.seat === seat ? false : true; // 非持有者=只读跟随（W1 readOnlyFollow 承）
  }

  /** acquire（J7 同套 API 族·L1 面）: free→held·trial=拒（零竞争资格）·held=非 ceo 拒（busy 面）。 */
  acquire(seat: string, connId: string, opts: { trial?: boolean } = {}): { ok: boolean; epoch?: number; reason?: string } {
    const trial = opts.trial ?? false;
    if (trial) {
      this.record({ type: 'trial-denied', seat, epoch: this.epoch, at: new Date().toISOString() });
      return { ok: false, reason: 'trial_readonly_no_lease' }; // 零租约竞争资格（机械判据）
    }
    if (this.state === 'held' || this.state === 'relinquishing') {
      if (seat === 'ceo') return this.ceoSeize(seat, connId); // CEO 抢笔硬门（held 皆可夺）
      return { ok: false, reason: 'lease_held_by_other' };
    }
    this.epoch += 1;
    this.state = 'held';
    this.holder = { seat, connId, trial: false };
    this.record({ type: 'acquired', seat, epoch: this.epoch, at: new Date().toISOString() });
    return { ok: true, epoch: this.epoch };
  }

  /** renew（J7 同套 API 族）: 持有者续期面（epoch 不变·活性对表）。 */
  renew(seat: string): { ok: boolean; epoch?: number; reason?: string } {
    if (this.state !== 'held' || this.holder?.seat !== seat) return { ok: false, reason: 'not_holder' };
    this.record({ type: 'renewed', seat, epoch: this.epoch, at: new Date().toISOString() });
    return { ok: true, epoch: this.epoch };
  }

  /** release（J7 同套 API 族）: held→free（断连/主动释放面）。 */
  release(seat: string): { ok: boolean; reason?: string } {
    if (this.state !== 'held' || this.holder?.seat !== seat) return { ok: false, reason: 'not_holder' };
    this.state = 'free';
    this.holder = null;
    this.record({ type: 'released', seat, epoch: this.epoch, at: new Date().toISOString() });
    return { ok: true };
  }

  /** CEO 抢笔（M-5 补节硬门）: 即夺+现持有者 relinquish-notify+只读降级+transferred 面落痕。 */
  private ceoSeize(seat: string, connId: string): { ok: boolean; epoch?: number; reason?: string } {
    const prior = this.holder;
    this.epoch += 1;
    const seizedEpoch = this.epoch;
    if (prior) {
      this.record({ type: 'relinquish-notify', seat: prior.seat, epoch: seizedEpoch, at: new Date().toISOString(), extra: { by: 'ceo-seize', prior_conn: prior.connId } });
    }
    this.state = 'transferred';
    this.holder = { seat, connId, trial: false };
    this.record({ type: 'ceo-seized', seat, epoch: seizedEpoch, at: new Date().toISOString(), extra: { prior_seat: prior?.seat ?? null } });
    // transferred→held（CEO 即持有·转移落痕留 journal）
    this.state = 'held';
    return { ok: true, epoch: seizedEpoch };
  }

  /** 试用转正判（加速通道·机械判据三联+TTL 门——产品语义面候 CPO 对齐注）。 */
  trialPromotionEligible(startedAt: Date, metrics: LeaseTrialMetrics, ceoExplicit: boolean): boolean {
    const hours = (Date.now() - startedAt.getTime()) / 3_600_000;
    if (ceoExplicit) return true; // CEO 明示即转（零越权判据=ceo 身份面·调用方守）
    const threeCond = metrics.condRealTransport && metrics.condUxHardGates && metrics.condAutoDispatchLive;
    if (threeCond && hours >= this.trialConfig.fasttrackHours) return true; // 三条件全绿+加速窗满
    return hours >= this.trialConfig.trialDays * 24; // TTL 机械门（运营日）
  }

  eventsLog(): LeaseEvent[] { return [...this.events]; }

  private record(e: LeaseEvent): void {
    this.events.push(e);
    this.journal?.append(e);
  }
}
