// ── M4: unified TOS board members, motions, decisions and board_event_log ──
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface BoardMember {
  member_id: string;
  kind: 'ceo' | 'cos' | 'director' | 'bod';
  seat_ref: string;
  auth_level: 'full' | 'consult';
  token_hash: string;
  enabled: boolean;
}

// D-39 裁决分级动议类别（B3·G2 设计形）：前三类=CEO 保留三类（resolve approved 须 ceo approve 票）
export type D39Class = 'ceo_reserved' | 'irreversible' | 'hard_constraint' | 'cos_domain';
export const D39_CLASSES: readonly D39Class[] = ['ceo_reserved', 'irreversible', 'hard_constraint', 'cos_domain'];
export const CEO_GATED_CLASSES: readonly D39Class[] = ['ceo_reserved', 'irreversible', 'hard_constraint'];

export interface BoardMotion {
  motion_id: string;
  title: string;
  description: string;
  d39_class: D39Class;
  raised_by: string;
  status: 'open' | 'voting' | 'resolved' | 'withdrawn';
  deadline?: string;
  created_at: string;
  updated_at: string;
  votes: Array<{ member_id: string; vote: 'approve' | 'reject' | 'abstain'; reason?: string; at: string }>;
}

export interface BoardDecision {
  decision_id: string;
  motion_id: string;
  verdict: 'approved' | 'rejected' | 'tabled';
  decided_by: string;
  decided_at: string;
  reason?: string;
  implementation_ref?: string;
  provenance: { input_refs: string[]; discussion_ref: string };
}

interface BoardEvent {
  at: string;
  event: string;
  payload: any;
}

export class BoardStore {
  /** B5-2①（T-15）：成员档加载降级标志——坏 JSON 不拖垮启动（空表+degraded·healthz 消费）。 */
  degraded = false;
  private members = new Map<string, BoardMember>();
  private motions = new Map<string, BoardMotion>();
  private decisions: BoardDecision[] = [];
  private present = new Set<string>();
  private sessionCreatedAt = new Date().toISOString();

  constructor(
    private membersPath: string,
    private eventLogPath: string,
    private transcriptRef = process.env.TCOS_BOARD_TRANSCRIPT ?? 'board-main',
  ) {
    this.loadMembers();
    this.loadEvents();
  }

  private loadMembers(): void {
    if (!existsSync(this.membersPath)) return;
    // B5-2①（T-15）：坏 JSON 降级（空表+degraded 标志）——照常启动不拖垮派发（T-15「坏 board 文件不拖垮」）
    try {
      const doc = JSON.parse(readFileSync(this.membersPath, 'utf-8'));
      for (const member of doc.members ?? []) this.members.set(member.member_id, member);
    } catch {
      this.degraded = true;
      this.members.clear();
    }
  }

  private loadEvents(): void {
    if (!existsSync(this.eventLogPath)) return;
    for (const line of readFileSync(this.eventLogPath, 'utf-8').split('\n')) {
      if (!line.trim()) continue;
      try { this.apply(JSON.parse(line) as BoardEvent); } catch { /* torn tail ignored */ }
    }
  }

  private apply(entry: BoardEvent): void {
    const p = entry.payload;
    if (entry.event === 'member_joined') this.present.add(p.member_id);
    else if (entry.event === 'motion_created') this.motions.set(p.motion_id, p);
    else if (entry.event === 'vote_recorded') {
      const motion = this.motions.get(p.motion_id);
      if (!motion) return;
      motion.votes = motion.votes.filter((vote) => vote.member_id !== p.member_id);
      motion.votes.push({ member_id: p.member_id, vote: p.vote, reason: p.reason, at: entry.at });
      motion.updated_at = entry.at;
      if (motion.status === 'open') motion.status = 'voting';
    } else if (entry.event === 'motion_resolved') {
      const decision = p.decision as BoardDecision;
      this.decisions.push(decision);
      const motion = this.motions.get(decision.motion_id);
      if (motion) { motion.status = 'resolved'; motion.updated_at = entry.at; }
    }
  }

  private record(event: string, payload: any): void {
    const entry: BoardEvent = { at: new Date().toISOString(), event, payload };
    mkdirSync(dirname(this.eventLogPath), { recursive: true });
    appendFileSync(this.eventLogPath, `${JSON.stringify(entry)}\n`, 'utf-8');
    this.apply(entry);
  }

  authenticate(memberId: string, token: string): BoardMember {
    const member = this.members.get(memberId);
    if (!member || !member.enabled) throw new Error('board_member_unauthorized');
    const supplied = createHash('sha256').update(token).digest();
    const expected = Buffer.from(member.token_hash, 'hex');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      throw new Error('board_member_unauthorized');
    }
    return member;
  }

  join(memberId: string): void {
    const member = this.members.get(memberId);
    if (!member || !member.enabled) throw new Error('board_member_unauthorized');
    this.record('member_joined', { member_id: memberId });
  }

  createMotion(memberId: string, input: { title: string; description: string; d39_class?: string; deadline?: string }): BoardMotion {
    const member = this.members.get(memberId);
    if (!member || member.auth_level !== 'full') throw new Error('motion_create_forbidden');
    if (!input.title?.trim() || !input.description?.trim()) throw new Error('motion_content_required');
    // B3-1③：d39_class 必填（G2 设计形四枚举·缺/非法拒）
    if (!D39_CLASSES.includes(input.d39_class as D39Class)) throw new Error('motion_d39_class_required');
    const now = new Date().toISOString();
    const motion: BoardMotion = {
      motion_id: randomUUID(),
      title: input.title.trim(),
      description: input.description.trim(),
      d39_class: input.d39_class as D39Class,
      raised_by: memberId,
      status: 'open',
      ...(input.deadline ? { deadline: input.deadline } : {}),
      created_at: now,
      updated_at: now,
      votes: [],
    };
    this.record('motion_created', motion);
    return motion;
  }

  vote(memberId: string, motionId: string, input: { vote: 'approve' | 'reject' | 'abstain'; reason?: string }): BoardMotion {
    const member = this.members.get(memberId);
    if (!member || member.auth_level !== 'full') throw new Error('consultation_only');
    const motion = this.motions.get(motionId);
    if (!motion) throw new Error('motion_not_found');
    if (motion.status === 'resolved' || motion.status === 'withdrawn') throw new Error('motion_already_closed');
    if (!['approve', 'reject', 'abstain'].includes(input.vote)) throw new Error('invalid_vote');
    this.record('vote_recorded', {
      motion_id: motionId,
      member_id: memberId,
      vote: input.vote,
      ...(input.reason ? { reason: input.reason } : {}),
    });
    return this.motions.get(motionId)!;
  }

  resolve(memberId: string, motionId: string, input: {
    verdict: 'approved' | 'rejected' | 'tabled';
    reason?: string;
    implementation_ref?: string;
  }): BoardDecision {
    const member = this.members.get(memberId);
    if (!member || member.auth_level !== 'full') throw new Error('resolution_forbidden');
    const motion = this.motions.get(motionId);
    if (!motion) throw new Error('motion_not_found');
    if (motion.status === 'resolved' || motion.status === 'withdrawn') throw new Error('motion_already_closed');
    // B3-1②：禁自提自决（TC-F3a·CEO 终裁①未成立期=机械拒·不做第二名 full 例外——投票机制不入本批）
    if (motion.raised_by === memberId) throw new Error('self_resolution_forbidden');
    if (input.verdict === 'approved') {
      // B3-1①：reject 计入（T3）——任一 full reject 票阻 approved（vote 门已限 full 可投）
      if (motion.votes.some((vote) => vote.vote === 'reject')) {
        throw new Error('reject_vote_blocks_approval');
      }
      // B3-1④：D-39 三类 CEO 机械闸（T-G2-neg/TC-F3b·J4 正身码）
      if (CEO_GATED_CLASSES.includes(motion.d39_class)) {
        const ceoApproved = motion.votes.some((vote) => vote.vote === 'approve'
          && this.members.get(vote.member_id)?.kind === 'ceo');
        if (!ceoApproved) throw new Error('ceo_vote_required');
      }
      const approved = motion.votes.some((vote) => vote.vote === 'approve'
        && this.members.get(vote.member_id)?.auth_level === 'full');
      if (!approved) throw new Error('approval_vote_required');
    }
    const decision: BoardDecision = {
      decision_id: randomUUID(),
      motion_id: motionId,
      verdict: input.verdict,
      decided_by: memberId,
      decided_at: new Date().toISOString(),
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.implementation_ref ? { implementation_ref: input.implementation_ref } : {}),
      provenance: {
        input_refs: [motion.motion_id, ...motion.votes.map((vote) => `${vote.member_id}:${vote.vote}@${vote.at}`)],
        discussion_ref: this.transcriptRef,
      },
    };
    this.record('motion_resolved', { decision });
    return decision;
  }

  // B3-2：bod 成员 relay 面（M4.5 成员面对齐形=consult+relay·不持 approve）
  // TD-024 D3（CEO 2026-12-15 21:12 令）：board 身份表按 ceo（bod 动作入此身份）+四域 COS
  // （m-duty-cos/r-duty-cos/r-cos/m-cos）立；bod kind=机制面保留（relay 写面门照旧·T-L2 非
  // bod 拒）——转形预留：董事会成立前 bod 动作视为 CEO 作出·成立后=董事会决议。TriMLC 侧
  // bod=暂态（未来统一 TOS 设 bod·本窗只预留注记不建席不迁移·2026-12-15 勘正同义）。
  // relay 事件=board_event_log 落痕（design2 §一.2 写面④）；仅 kind='bod' 可写（T-L2 非 bod 拒）
  relay(memberId: string, input: { relay_type: string; ref?: string; payload?: any }): { at: string; event: string; payload: any } {
    const member = this.members.get(memberId);
    if (!member || !member.enabled) throw new Error('board_member_unauthorized');
    if (member.kind !== 'bod') throw new Error('relay_forbidden_for_kind');
    if (!input.relay_type?.trim()) throw new Error('relay_type_required');
    const payload: any = { member_id: memberId, relay_type: input.relay_type.trim() };
    if (input.ref) payload.ref = input.ref;
    if (input.payload !== undefined) payload.payload = input.payload;
    this.record('relay_event', payload);
    return { at: new Date().toISOString(), event: 'relay_event', payload };
  }

  getMotion(motionId: string): BoardMotion | undefined {
    return this.motions.get(motionId);
  }

  state(): any {
    return {
      entity: { kind: 'board', deployment: 'os-central', singleton: true },
      session: {
        session_id: 'board-main',
        members_present: [...this.present].sort(),
        mode: 'deliberation',
        transcript_ref: this.transcriptRef,
        created_at: this.sessionCreatedAt,
      },
      members: [...this.members.values()]
        .map(({ token_hash: _secret, ...member }) => member)
        .sort((a, b) => a.member_id.localeCompare(b.member_id)),
      motions: [...this.motions.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      decisions: this.decisions,
    };
  }
}

export function resolveBoardPaths(env: NodeJS.ProcessEnv = process.env): { members: string; events: string } {
  const root = env.TCOS_BOARD_DATA_DIR ?? join(process.cwd(), 'data', 'os');
  return {
    members: join(root, 'board-members.json'),
    events: join(root, 'board-event-log.jsonl'),
  };
}
