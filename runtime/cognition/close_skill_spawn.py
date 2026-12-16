"""Close skill spawn 段（P3·段 8 close_skill 的 spawn cos 化形·CTO 定谳 7c389cac3 §一·2026-11-21）。

形照 score_skill_spawn.py 模板：单席（cos）dsh headless spawn + overlay 同源 + F4 上限 +
absent 存 raw_out。**灰度形**：与 CLI 形 close_skill.py 并存——chain_runner 侧
env FADE_CLOSE_SPAWN=1 切换（回滚=去 flag 即回 CLI 形）。

产物：run_dir/close.json——spawn 败=exit 2 拒产替身（fail-closed）。

rc 语义表（CTO 附条一·2026-11-21）：
  0=pass（产物落卷）·2=spawn absent/schema invalid（零替身）·
  3=cost-guard 暂停（CFO 护栏 b/c）·-2=单席 spawn 不可执行（dsh 缺失/OSError·与 rc=2 全 absent 区分）。

CFO 护栏四件同 P2 形（余额门/累计门/轮级读数行/告警+null 三连升级）。
"""
from __future__ import annotations

import argparse
import json as _json
import os
import re
import subprocess
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:  # noqa: BLE001
    pass
from pathlib import Path

_DEFAULT_SEATS = ("cos",)
SEATS = tuple(s.strip() for s in os.environ.get(
    "CLOSE_SKILL_SEATS", ",".join(_DEFAULT_SEATS)).split(",") if s.strip())

_CLOSE_PROMPT_HEAD = (
    "你是 TriCompany close skill 席（%s席·轮收口）。对以下 run-dir 材料做收口归集，产出"
    "**一个 JSON 对象**（零多余文本）作为 close.json：\n"
    "{\"close_version\": \"1.0.0\", \"run_id\": \"<原样>\", \"from_week\": \"<W..>\", "
    "\"to_week\": \"<W..>\", \"upgrade_list_state\": \"extracted|none\", "
    "\"upgrade_list\": [{\"item\": \"...\", \"source\": \"<run-dir 内路径>\", \"kind\": \"...\"}], "
    "\"check_time\": \"<UTC ISO>\"}\n"
    "纪律：**run_state 由 TC 权威判定·席不输出该键**（六旗语义=TC 判非席自判·SDE 定谳）；**upgrade_list_state 必载显式二值**（extracted=有升级项；none=无·禁缺省禁第三值）；"
    "只读材料零写入（**禁创建/修改/删除任何文件**——产物=回复 JSON·DP-019）·source 指 run-dir 内件（材料读取一律用 run_dir **绝对路径**·cwd 为隔离沙盒·DP-019）·禁裸结论。\n"
)

_DS_BALANCE_URL = "https://api.deepseek.com/user/balance"
_COST_LOG_NAME = "cost-log.jsonl"
# CTO 2026-12-06 7008b0559 §二（版本层成本门·正式）：两账隔离——mock run 写 mock-cost.jsonl
# （物理文件隔离·CFO 记账读真面 cost-log 仅真 run 写）
_MOCK_COST_LOG_NAME = "mock-cost.jsonl"
_COST_PREAUTH_NAME = "cost-preauth.json"
_SINGLE_RUN_CAP_CNY = 10.0   # 单次 ≤10 CNY 版本层闸（超=即停等批 cost_cap_exceeded）
_ROUND_CAP_CNY = 1.0
_TOTAL_CAP_CNY = 10.0
_BALANCE_FLOOR_CNY = 20.0


def _deepseek_balance_cny():
    key = os.environ.get("DEEPSEEK_API_KEY", "")
    if not key:
        # CFO 2026-12-06（cost-guard escalate 根因修）：spawn 面 env 无 DEEPSEEK_API_KEY 时
        # 回退读 settings.json 的 ANTHROPIC_AUTH_TOKEN（现役 DS key 位）——仅当 BASE_URL
        # 指向 deepseek 时才取（防在位面切 GLM 时误取 GLM key 打 DS 端点=401 假阴性）。
        # **测试环境不回退**（PYTEST_CURRENT_TEST 存在时跳过）：防单测 mock 空 env 期望
        # None 时读到宿主真实 settings.json → 断言失败（本席 2026-12-06 实测回归教训）。
        if not os.environ.get("PYTEST_CURRENT_TEST"):
            try:
                import json as _j
                import pathlib as _pl
                _sj = _pl.Path.home() / ".claude" / "settings.json"
                _sd = _j.loads(_sj.read_text(encoding="utf-8"))
                _senv = _sd.get("env") or {}
                _sbase = str(_senv.get("ANTHROPIC_BASE_URL") or "")
                if "deepseek" in _sbase:
                    key = str(_senv.get("ANTHROPIC_AUTH_TOKEN") or "")
            except Exception:
                key = ""
    if not key:
        return None
    try:
        import urllib.request
        req = urllib.request.Request(_DS_BALANCE_URL, headers={"authorization": "Bearer " + key})
        with urllib.request.urlopen(req, timeout=10) as r:
            d = _json.loads(r.read().decode())
        for b in d.get("balance_infos", []):
            if b.get("currency") == "CNY":
                return float(b.get("total_balance", "0"))
    except Exception:
        return None
    return None


def _count_trigger_runs(run_dir: Path, trigger: str) -> int:
    """v8 item7：统计 cost-log 中 trigger 匹配行数（auto fail-safe 判据：>=1 即已跑过一轮）。"""
    p = run_dir / _COST_LOG_NAME
    if not p.is_file():
        return 0
    n = 0
    for line in p.read_text(encoding="utf-8").splitlines():
        try:
            rec = _json.loads(line)
        except Exception:
            continue
        if str(rec.get("trigger") or "") == trigger:
            n += 1
    return n


def _total_spent_cny(run_dir: Path) -> float:
    p = run_dir / _COST_LOG_NAME
    if not p.is_file():
        return 0.0
    tot = 0.0
    for line in p.read_text(encoding="utf-8").splitlines():
        try:
            tot += float(_json.loads(line).get("delta_cny") or 0)
        except Exception:
            continue
    return tot


def _consecutive_null_balance(run_dir: Path) -> int:
    p = run_dir / _COST_LOG_NAME
    if not p.is_file():
        return 0
    n = 0
    for line in reversed(p.read_text(encoding="utf-8").splitlines()):
        try:
            rec = _json.loads(line)
        except Exception:
            break
        if rec.get("balance_before_cny") is None:
            n += 1
        else:
            break
    return n


def assert_cost_preauth(run_dir: Path, run_id: str = "") -> dict:
    """CTO 2026-12-06 7008b0559 §二+16:26 对齐（CFO 件形 3f386717e）：预授权面**四态判**——
    missing（件缺/approved_by 缺）／expired（expires_at 过期）／run_id_mismatch（件 run_id 与 run 不符）／
    cap_exceeded（run 累计 > cap_cny·单次 ≤10 CNY 版本层闸不可放大）。金额字段统一读 cap_cny。
    DP-第二轮 C6（kickoff 2026-12-07·P10 CFO 口径）补三面：
    ①run 累计读键修真缺陷——产线 cost 行写 **delta_cny**（spawn writer 形）·原读 cost_cny/cost
      两键=累计恒 0=cap_exceeded 永不触发；现读 delta_cny→cost_cny→cost 三键序。
    ②version_tier=prerelease 必填（P10②·缺=preauth_version_tier_missing 具名）。
    ③cap_cny 坏形=cap_field_mismatch 具名（缺省=10 clamp 形照 CTO 16:26·>10=cap_over_hard_limit
      具名+clamp 照旧·「≤10 硬上限不可放大」）。"""
    fp = run_dir / _COST_PREAUTH_NAME
    if not fp.is_file():
        return {"ok": False, "code": "cost_preauth_missing",
                "detail": f"{_COST_PREAUTH_NAME} 缺（预发布 run 须 CFO 预授权面）"}
    try:
        doc = _json.loads(fp.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "code": "cost_preauth_missing", "detail": f"预授权件不可解析: {e}"}
    # CTO 2026-12-06 18:09 裁（形差假拒闭环）：兼容嵌套 {cost_preauth:{…}}/平铺两形
    _inner = doc.get("cost_preauth")
    if isinstance(_inner, dict):
        doc = _inner
    if not isinstance(doc, dict) or not str(doc.get("approved_by") or "").strip():
        return {"ok": False, "code": "cost_preauth_missing", "detail": "预授权面 approved_by 缺"}
    # DP-第二轮 C6/P10②：version_tier=prerelease 必填
    if str(doc.get("version_tier") or "").strip() != "prerelease":
        return {"ok": False, "code": "preauth_version_tier_missing",
                "detail": f"version_tier={doc.get('version_tier')!r} ≠ prerelease（P10② 必填）"}
    # expired 态（expires_at ISO 形·坏形保守=mismatch 面拒）
    _exp = str(doc.get("expires_at") or "").strip()
    if _exp:
        try:
            from datetime import datetime as _dtt, timezone as _tz
            _e = _dtt.fromisoformat(_exp.replace("Z", "+00:00"))
            if _e.tzinfo is None:
                _e = _e.replace(tzinfo=_tz.utc)
            if _e < _dtt.now(_tz.utc):
                return {"ok": False, "code": "cost_preauth_expired", "detail": f"预授权已过期（{_exp}）"}
        except Exception:
            return {"ok": False, "code": "cost_preauth_missing", "detail": f"expires_at 坏形: {_exp!r}"}
    # run_id_mismatch 态（件面 run_id 在且与传入不符）
    _prid = str(doc.get("run_id") or "").strip()
    if _prid and str(run_id or "").strip() and _prid != str(run_id).strip():
        return {"ok": False, "code": "cost_preauth_run_id_mismatch",
                "detail": f"预授权 run_id={_prid!r} ≠ {run_id!r}"}
    total = 0.0
    try:
        for name in (_COST_LOG_NAME, _MOCK_COST_LOG_NAME):
            lf = run_dir / name
            if not lf.is_file():
                continue
            for line in lf.read_text(encoding="utf-8").splitlines():
                try:
                    rec = _json.loads(line)
                except Exception:
                    continue
                try:
                    # DP-第二轮 C6 真缺陷修：产线行键=delta_cny（spawn writer 形）——
                    # 原读 cost_cny/cost 两键=累计恒 0（cap_exceeded 永不触发）·三键序兼容旧 mock 面
                    total += float(rec.get("delta_cny") or rec.get("cost_cny") or rec.get("cost") or 0)
                except Exception:
                    pass
    except Exception:  # noqa: BLE001
        total = 0.0
    _cap_v = doc.get("cap_cny")   # CTO 16:26：金额字段统一 cap_cny
    if _cap_v is not None and not isinstance(_cap_v, (int, float)):
        # DP-第二轮 C6/P10②：cap_cny 坏形（含 max_cny 错名族——件面无 cap_cny 键=缺省形；
        # 有 cap_cny 键但非数值=具名拒）
        return {"ok": False, "code": "cap_field_mismatch",
                "detail": f"cap_cny={_cap_v!r} 非数值（P10② cap 对齐 cap_cny·错名/坏形族）"}
    cap = float(_cap_v if isinstance(_cap_v, (int, float)) else _SINGLE_RUN_CAP_CNY)
    _over_hard = cap > _SINGLE_RUN_CAP_CNY
    cap = min(cap, _SINGLE_RUN_CAP_CNY)   # 版本层闸不可由预授权面放大超 10
    if total > cap:
        return {"ok": False, "code": "cost_cap_exceeded",
                "detail": f"run 累计 {total:.4f} CNY > 上限 {cap:.2f}（即停等批）",
                "total_cny": total, "cap_over_hard_limit": _over_hard}
    return {"ok": True, "code": "ok", "total_cny": total, "cap_cny": cap,
            "cap_over_hard_limit": _over_hard,
            **({"note": "cap_cny 缺省=10（CTO 16:26 clamp 形）"} if _cap_v is None else {})}


def _write_cost_line(run_dir: Path, rec: dict) -> None:
    """DP-033 cfo-1: cost-log related fields auto-fill.

    Adds run_id/trigger/task_id/seat_count/cost_channel. Call sites untouched:
    env/run_dir derivation as fallback, explicit rec values win (meta.update).
    run_id+task_id make cost-log rows joinable with session-level transcript
    readout (CFO cfo-token-meter.py) by time window / run id.
    """
    import datetime as _dt
    import os as _os
    _trig = str(_os.environ.get("FADE_TRIGGER", "")).lower()
    if _trig in ("auto", "manual"):
        _trigger = _trig
    else:
        _autod = str(_os.environ.get("FADE_AUTO_DISPATCH", "")).lower() in ("1", "true", "yes")
        _trigger = "auto" if _autod else "manual"
    _task = _os.environ.get("FADE_TASK_ID", "").strip()
    if not _task:
        _mf = run_dir / "manifest.json"
        if _mf.is_file():
            try:
                _task = str((_json.loads(_mf.read_text(encoding="utf-8")) or {}).get("task_id") or "")
            except Exception:
                _task = ""
    _runid = _os.environ.get("FADE_RUN_ID", "").strip() or run_dir.name
    _sha16 = None
    _k16 = _os.environ.get("DEEPSEEK_API_KEY", "")
    if _k16:
        import hashlib as _hl16
        _sha16 = _hl16.sha256(_k16.encode("utf-8")).hexdigest()[:16]   # P10⑤ sha256_16 全仓统一
    meta = {
        "ts": _dt.datetime.now(_dt.timezone.utc).isoformat(),
        "run_id": _runid,
        "trigger": _trigger,
        "task_id": _task or _runid,
        "seat_count": len(rec.get("seats") or []),
        "cost_channel": "ok" if _os.environ.get("DEEPSEEK_API_KEY") else "unavailable",
        "sha16_of_key": _sha16,   # DP-第二轮 C6/P10①⑤：计费账户对账键（DS 面·行含 sha16）
    }
    meta.update(rec)
    rec = meta
    # 两账隔离（CTO 7008b0559 §二）：mock run→mock-cost.jsonl；真 cost-log 仅真 run 写
    _is_mock = str(_os.environ.get("FADE_MOCK", "")) in ("1", "true", "yes") or str(_runid).startswith("devmock-")
    _log_name = _MOCK_COST_LOG_NAME if _is_mock else _COST_LOG_NAME
    with (run_dir / _log_name).open("a", encoding="utf-8") as f:
        f.write(_json.dumps(rec, ensure_ascii=False) + "\n")


_SEAT_SANDBOX_ROOT_ENV = "FADE_SEAT_SANDBOX_ROOT"


def _seat_sandbox() -> Path:
    """DP-20261123-019（CTO 规格①b·seat 工具面治理）：席进程 cwd 限 sandbox 目录——
    席侧任何写入不落链 run_dir（产物只由 stage 写·防自检件污染）。env 可指定根。"""
    import tempfile
    root = os.environ.get(_SEAT_SANDBOX_ROOT_ENV) or tempfile.gettempdir()
    return Path(tempfile.mkdtemp(prefix="fade-seat-sandbox-", dir=root))


def _spawn_seat(seat: str, run_dir: Path, run_id: str, timeout_s: int = 900,
                prompt_override: str | None = None) -> dict:
    prompt = (prompt_override if prompt_override
              else _CLOSE_PROMPT_HEAD % seat.upper() + f"run_id={run_id} run_dir={run_dir}\n")
    dsh_bin = os.environ.get("DSH_BIN", "/srv/fleet/dsh/node_modules/.bin/dsh")
    overlay = os.environ.get(
        "DSH_PRESET_OVERLAY", "/home/fleet/.dsh/patches/headless-agentpresets-overlay.yml")
    cmd = [dsh_bin, "--profile", "headless"]
    if overlay and os.path.isfile(overlay):
        cmd += ["--patch", overlay]
    cmd.append(prompt)
    try:
        r = subprocess.run(cmd, capture_output=True, text=True,
                           timeout=timeout_s, cwd=str(run_dir))
        out = (r.stdout or "")[-60000:]
        return {"rc": r.returncode, "out": out, "err": (r.stderr or "")[:400]}
    except subprocess.TimeoutExpired:
        return {"rc": -1, "out": "", "err": f"spawn timeout {timeout_s}s"}
    except (FileNotFoundError, OSError) as e:  # dsh 缺失/不可执行=absent 不崩溃（健壮性）
        return {"rc": -2, "out": "", "err": f"dsh spawn failed: {e}"}


def _extract_json(out: str):
    try:
        return _json.loads(out)
    except Exception:
        i, j = out.find("{"), out.rfind("}")
        if 0 <= i < j:
            try:
                return _json.loads(out[i:j + 1])
            except Exception:
                return None
    return None


def run(args: argparse.Namespace) -> tuple[int, dict]:
    run_dir = Path(args.run_dir).resolve()
    out: dict = {"close_skill_spawn_version": "1.0.0", "run_id": args.run_id, "seats": list(SEATS)}

    import datetime as _dt
    t0 = _dt.datetime.now(_dt.timezone.utc)
    b0 = _deepseek_balance_cny()
    if b0 is not None and b0 < _BALANCE_FLOOR_CNY:
        out["cost_guard"] = {"paused": True, "balance_cny": b0, "guard": "c",
                             "reason": "balance < %.0f CNY floor (CFO guard c)" % _BALANCE_FLOOR_CNY}
        return 3, out
    if b0 is None:
        # v8 item7（CEO 批）：余额不可得场景分流——auto=无人值守 fail-safe（跑过 1 轮即停）·manual=fail-open 保留
        _trig7 = str(os.environ.get("FADE_TRIGGER", "")).lower()
        if _trig7 not in ("auto", "manual"):
            _trig7 = "auto" if str(os.environ.get("FADE_AUTO_DISPATCH", "")).lower() in ("1", "true", "yes") else "manual"
        if _trig7 == "auto" and _count_trigger_runs(run_dir, "auto") >= 1:
            out["cost_guard"] = {"paused": True, "guard": "c",
                                 "reason": ("v8 item7 fail-safe: balance unavailable (no DEEPSEEK_API_KEY) "
                                            "+ auto trigger with >=1 prior auto round -> stop (manual would fail-open)")}
            return 3, out
    spent = _total_spent_cny(run_dir)
    if spent >= _TOTAL_CAP_CNY:
        out["cost_guard"] = {"paused": True, "total_cny": spent, "guard": "b",
                             "reason": "accumulated spend >= %.0f CNY cap (CFO guard b)" % _TOTAL_CAP_CNY}
        return 3, out

    seat = SEATS[0]
    r = _spawn_seat(seat, run_dir, args.run_id, timeout_s=args.spawn_timeout)
    sheet = _extract_json(r["out"]) if r["rc"] == 0 else None

    # ── 产物校验（upgrade_list_state 契约硬项·fail-closed 零替身）──
    ok = (
        sheet is not None
        and sheet.get("upgrade_list_state") in ("extracted", "none")
        and isinstance(sheet.get("upgrade_list"), list)
    )
    out["spawn"] = {"seat": seat, "rc": r["rc"],
                    "schema_ok": ok, "err": r["err"],
                    **({"raw_out": r["out"][-60000:]} if not ok else {})}

    # ── CFO ⓓ 读数行+ⓐ 告警+null 升级 ──
    t1 = _dt.datetime.now(_dt.timezone.utc)
    b1 = _deepseek_balance_cny()
    delta = (b0 - b1) if (b0 is not None and b1 is not None) else None
    _write_cost_line(run_dir, {
        "stage": "close_skill", "seats": list(SEATS), "seat_count": len(SEATS),
        "started": t0.isoformat(), "finished": t1.isoformat(),
        "duration_s": round((t1 - t0).total_seconds(), 1),
        "balance_before_cny": b0, "balance_after_cny": b1, "delta_cny": delta,
        "delta_scope": "period_total_all_ds_consumption (CFO note: upper-bound only, NOT pure review cost)",
        "token_fields": "unavailable: dsh headless does not project API usage",
    })
    if _consecutive_null_balance(run_dir) >= 3:
        _msg = ("[cost-guard][ESCALATE CFO+COO] balance unavailable for >=3 consecutive rounds - "
                "fail-open persisted (investigate DEEPSEEK_API_KEY/env in spawn face)")
        out["cost_guard_warning_balance"] = _msg
        print(_msg, file=sys.stderr)
    if delta is not None and delta > _ROUND_CAP_CNY:
        out["cost_guard_warning"] = ("round cost %.2f CNY > %.1f cap - investigate "
                                     "(CFO guard a)" % (delta, _ROUND_CAP_CNY))

    if not ok:
        out["verdict"] = "fail: spawn absent or upgrade_list_state invalid (no substitute artifact)"
        return 2, out

    close_path = run_dir / "close.json"
    # coo-1（COO 卡·497c307e8）：**终卷前重读 manifest 红面**——防 close 早于 manifest 落
    # （首读与终卷间 manifest 更新=漏读最新红面·此处再读一次·红=拒产 close.json）。
    try:
        _mf3 = run_dir / "manifest.json"
        if _mf3.is_file():
            _m3 = _json.loads(_mf3.read_text(encoding="utf-8"))
            _cc3 = _m3.get("close_contract")
            if isinstance(_cc3, dict) and _cc3.get("ok") is False:
                out["verdict"] = "fail: coo-1 终卷前重读 manifest 红面（close_contract.ok=False·拒产 close.json）"
                print("[close][coo-1] 终卷前 manifest 红面：拒产 close.json", file=sys.stderr)
                return 2, out
    except Exception:  # noqa: BLE001
        pass
    close_path.write_text(_json.dumps(sheet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    out["written"] = str(close_path)
    # DP-057a 残项已撤（CTO 注记1·057b 落地）：close 收尾段 charter_ref 补写删除——
    # 时序缺口（收尾跑时清单未写·链尾写时任务书未生成→恒空+续跑记旧值）；
    # charter_ref 正形=任务书生成器（round_runner charter hook）写完 charter 后补。
    # DP-20261123-018 item7（CFO·charter-060521Z）：close.json 增可结算 cost_settlement 块
    try:
        sheet["cost_settlement"] = _build_cost_settlement(run_dir, out)
        out["cost_settlement"] = sheet["cost_settlement"]
    except Exception as e:  # noqa: BLE001 — 结算面零阻断（fail-open·读数缺不拦 close）
        out["cost_settlement_error"] = f"{type(e).__name__}: {e}"
    # v8 item4（CEO 批）：close 前七席强制——缺一席 run_state=partial（chain 不发 notify_done）
    try:
        _ss = _check_seven_seats(run_dir)
        sheet["seven_seats"] = _ss
        out["seven_seats"] = _ss
        # CPO10（B3）：七席作用域可观测——本轮优先（current）／prev 降级（BOD 裁 e0a2f32）
        _srcv = str(_ss.get("source") or "")
        sheet["seven_seat_scope"] = ("current" if _srcv == "current"
                                     else ("prev-degraded" if _srcv else "unavailable"))
        if _ss.get("degraded"):
            # v8 item4 根修：时序错位降级——WARN 留痕·不判施工件失败
            print(f"[close][WARN] 七席门降级（{_ss.get('reason')}）", file=sys.stderr)
        # v8 run_state 权威化（①）：TC 判定覆盖席自判（degraded 亦 ok·覆盖 partial/failed）
        _apply_run_state_authority(sheet, out, _ss)
        # CTO 12-06 13:39 裁：run_state_source 接源（score 派生面·manifest/pending 两值）
        sheet["run_state_source"] = _derive_run_state_source(run_dir, sheet)
        if not _ss["ok"]:
            print(f"[close][WARN] 七席未齐（{_ss['detail']}）→ run_state=partial·不发 notify_done",
                  file=sys.stderr)
    except Exception as e:  # noqa: BLE001
        out["seven_seats_error"] = f"{type(e).__name__}: {e}"
    # dp018 item#7（CFO 2026-12-02）：close 两段式——本轮 joint 未生成/不完整 → partial 禁发
    # 开关 FADE_CLOSE_JOINT_GATE=0 可关（默认开）
    if os.environ.get("FADE_CLOSE_JOINT_GATE", "1") != "0":
        try:
            _jr = _check_joint_review(run_dir)
            sheet["joint_review"] = _jr
            out["joint_review"] = _jr
            if not _jr["ok"]:
                sheet["run_state"] = "partial"
                out["joint_partial"] = True
                print(f"[close][WARN] joint 未生成/不完整（{_jr['reason']}）→ run_state=partial·禁发",
                      file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            out["joint_review_error"] = f"{type(e).__name__}: {e}"
    # B4（CAO1/CFO6/CHO2）：升级项三件套 + 消费台账
    try:
        _ul = _enrich_upgrade_list(sheet, args.run_id)
        sheet["upgrade_ledger"] = _ul["upgrade_ledger"]
        sheet["upgrade_missing"] = _ul["upgrade_missing"]
        out["upgrade_ledger_count"] = _ul["count"]
    except Exception as e:  # noqa: BLE001
        out["upgrade_ledger_error"] = f"{type(e).__name__}: {e}"
    # 四件②（CTO 令 2026-11-26）：refill 摘要真值 + divergence 明细（|Δ|≥2 席对）
    try:
        _jr = {}
        try:
            _jr = _json.loads((run_dir / "joint-review.json").read_text(encoding="utf-8"))
        except Exception:
            _jr = {}
        _rf = _jr.get("refill") or {}
        _items = _rf.get("items") or []
        _by = {}
        for _it in _items:
            if isinstance(_it, dict):
                _by[str(_it.get("status"))] = _by.get(str(_it.get("status")), 0) + 1
        _consumed = sum(v for k, v in _by.items() if k in ("done", "deferred", "dropped", "fixed"))
        _tot = len(_items)
        # coo-9（COO 卡）：joint-review 未生成→refill 不得记 0（结构性 0 防护·CHO cho-2 同族）
        _joint_absent = not _jr
        if _joint_absent and _tot == 0:
            sheet["refill_summary"] = {"total": None, "by_status": {},
                                       "items_consumed": None, "digest_rate": None,
                                       "items_ok": None, "missing": [],
                                       "joint_absent": True,
                                       "note": "joint-review 未生成→结构性 0 不记（coo-9）"}
            out["refill_summary"] = sheet["refill_summary"]
        else:
            sheet["refill_summary"] = {"total": _tot, "by_status": _by,
                                       "items_consumed": _consumed,
                                       "digest_rate": round(_consumed / _tot, 3) if _tot else None,
                                       "items_ok": _rf.get("items_ok"), "missing": _rf.get("missing") or []}
        # divergence 明细：每席 A/B 均值对·|Δ|≥2 列（非仅 seats=2 泛注）
        _ab2 = _jr.get("ab_columns") or {}
        _pairs: list = []
        _seats2 = sorted(_ab2.keys())
        for i_ in range(len(_seats2)):
            for j_ in range(i_ + 1, len(_seats2)):
                s1, s2 = _seats2[i_], _seats2[j_]
                for _ob in ("a", "b"):
                    v1 = (_ab2.get(s1) or {}).get(_ob)
                    v2 = (_ab2.get(s2) or {}).get(_ob)
                    if isinstance(v1, (int, float)) and isinstance(v2, (int, float)) and abs(v1 - v2) >= 2:
                        _pairs.append({"pair": [s1, s2], "object": _ob, "delta": round(abs(v1 - v2), 2)})
        sheet["divergence_detail"] = {"pairs_ge2": _pairs[:12], "count": len(_pairs)}
        # A 组 cto-10（CTO 09:34 转派·dp020）：items_consumed 与 upgrade_ledger consumed=true 条数
        # 对表（互斥断言·不一致=显式 mismatch 不静默·两源同一事实两面）
        try:
            _uled = sheet.get("upgrade_ledger") or {}
            _entries = _uled.get("entries") if isinstance(_uled, dict) else _uled
            _consumed_n = sum(1 for e in (_entries or []) if isinstance(e, dict) and e.get("consumed") is True)
            sheet["refill_summary"]["upgrade_consumed_ledger"] = _consumed_n
            sheet["refill_summary"]["items_consumed_vs_ledger"] = (
                "mismatch" if _consumed_n != _consumed else "consistent")
            # cfo-2（dp021 树·CFO 2026-12-02）：三计数同源——refill.items_consumed /
            # upgrade_ledger consumed / opinions_in 三者对表（树 verify: items_consumed==
            # count(state=consumed)==opinions_in）。opinions_in 缺=只报两面对表·
            # 有值则三面全对；任一不等=显式 mismatch 不静默。
            _opin_n = sheet.get("opinions_in")
            if isinstance(_opin_n, list):
                _opin_n = len(_opin_n)
            sheet["refill_summary"]["opinions_in_count"] = _opin_n
            if _opin_n is None:
                sheet["refill_summary"]["three_count_same_source"] = "no-opinions_in"
            elif _opin_n == _consumed == _consumed_n:
                sheet["refill_summary"]["three_count_same_source"] = "consistent"
            else:
                sheet["refill_summary"]["three_count_same_source"] = (
                    "mismatch(items_consumed=%s,ledger=%s,opinions_in=%s)"
                    % (_consumed, _consumed_n, _opin_n))
        except Exception as _e10:  # noqa: BLE001
            sheet["refill_summary"]["upgrade_consumed_ledger"] = None
        out["refill_summary"] = sheet["refill_summary"]
        out["divergence_detail"] = sheet["divergence_detail"]
    except Exception as e:  # noqa: BLE001
        out["refill_summary_error"] = f"{type(e).__name__}: {e}"
    # A6（CEO 架构令）：close 引用段 7 的 wrong_order 判读（评分依据面）
    try:
        _wov = {"ref": "score-skill.json", "present": (run_dir / "score-skill.json").is_file()}
        try:
            _dce6 = _json.loads((run_dir / "dce.json").read_text(encoding="utf-8"))
            _wo6 = ((_dce6.get("execution_diff") or {}).get("wrong_order") or []) if isinstance(_dce6, dict) else []
            _wov["wrong_order_count"] = len(_wo6)
        except Exception:
            _wov["wrong_order_count"] = None
            # A 组 cto-9（CTO 09:34 转派·dp020）：ref 指向件存在时——4 项逐项 verdict 非空校验+
            # 与 dce 侧 count 对表（不一致=marks 显式·不静默）
        _ss9 = run_dir / "score-skill.json"
        if _ss9.is_file():
            try:
                _skd = _json.loads(_ss9.read_text(encoding="utf-8"))
                _wo9 = _skd.get("wrong_order") or []
                _with_v = sum(1 for x in _wo9 if isinstance(x, dict) and x.get("verdict"))
                _wov["sk_wrong_order_n"] = len(_wo9)
                _wov["verdict_present_n"] = _with_v
                _wov["dce_ok"] = (isinstance(_wov.get("wrong_order_count"), int)
                                  and _wov["wrong_order_count"] == len(_wo9))
            except Exception as _e9:  # noqa: BLE001
                _wov["validation_error"] = f"{type(_e9).__name__}"
        sheet["wrong_order_verdict_ref"] = _wov
        out["wrong_order_verdict_ref"] = _wov
    except Exception as e:  # noqa: BLE001
        out["wrong_order_verdict_ref_error"] = f"{type(e).__name__}: {e}"
    # B5 批：closure_rate/closure_chain/anchor/dispositions/requirement_trace/evidence_hashes/round_count
    try:
        _b5 = _build_b5_bundle(run_dir, args.run_id, sheet)
        sheet.update(_b5)
        out["b5_bundle"] = {k: (v if not isinstance(v, dict) else "…") for k, v in _b5.items()}
        _unf = (_b5.get("requirement_trace") or {}).get("unfulfilled") or []
        if _unf and os.environ.get("REQ_TRACE_STRICT", "0") == "1":
            sheet["run_state"] = "failed"
            out["verdict"] = f"fail: requirement_trace 未兑现 {len(_unf)} 条（CPO2 strict）"
            return 2, out
    except Exception as e:  # noqa: BLE001
        out["b5_bundle_error"] = f"{type(e).__name__}: {e}"
    # S5（r36 任务书·CTO 令 2026-11-25）：交接清单 + FUSE 三态逐轮变化面
    try:
        _ho = _build_handoff(run_dir, args.run_id)
        sheet["handoff_items"] = _ho
        out["handoff_items"] = len(_ho)
    except Exception as e:  # noqa: BLE001
        out["handoff_error"] = f"{type(e).__name__}: {e}"
    try:
        _ft = _build_fuse_trace(run_dir)
        sheet["fuse_trace"] = _ft
        out["fuse_trace"] = _ft
    except Exception as e:  # noqa: BLE001
        out["fuse_trace_error"] = f"{type(e).__name__}: {e}"
    # S4（r36 任务书 df3e2d419·CTO 令 2026-11-25）：红面即停/空证不得 pass/run_state 与 contract 同源
    try:
        _man = {}
        _mp = run_dir / "manifest.json"
        if _mp.is_file():
            try:
                _man = _json.loads(_mp.read_text(encoding="utf-8"))
            except Exception:
                _man = {}
        _cc = _man.get("close_contract") if isinstance(_man.get("close_contract"), dict) else None
        # A 组 cto-2（CTO 09:34 转派·dp020）：**close_contract=false 禁 notify/禁 run_state=ok**
        # 已由下方 reds→run_state=failed→return 2 主分支覆盖；此处补**缺席形**（None）同样
        # fail-closed（空证不得 pass 精神·防 manifest 无 close_contract 时静默 ok）。
        if _cc is None:
            _reds.append("close_contract 缺席（fail-closed·cto-2）")
        _reds: list[str] = []
        if _cc is not None and _cc.get("ok") is False:
            _bad = [c.get("check") for c in (_cc.get("checks") or [])
                    if isinstance(c, dict) and c.get("ok") is False]
            _reds.append(f"close_contract.ok=False（fail checks={_bad[:4]}）")
        _ul = sheet.get("upgrade_list") or []
        _no_src = [i.get("item") for i in _ul if isinstance(i, dict)
                   and not str(i.get("source") or "").strip()]
        if _no_src:
            _reds.append(f"空证 upgrade_list {len(_no_src)} 条无 source（示例 {_no_src[:2]}）")
        try:
            _vfy = _json.loads((run_dir / "verify.json").read_text(encoding="utf-8"))
            _ve = [i for i in (_vfy.get("items") or []) if isinstance(i, dict)]
            _no_ev = [i.get("entry") for i in _ve if "evidence_ref" in i
                      and not str(i.get("evidence_ref") or "").strip()]
            if _no_ev:
                _reds.append(f"空证 verify items {len(_no_ev)} 条 evidence_ref 空（示例 {_no_ev[:2]}）")
        except Exception:
            pass
        # P-cos-3（fe2-4 施工·119 本体五条·写序修正）：**contract_ok=null 时红面必须落卷**——
        # manifest 无 close_contract 块=contract 面不可见，不得静默判绿（红面可见·先门后写语义）。
        if _cc is None:
            _reds.append("contract_ok=null（manifest 无 close_contract 块·红面可见性·P-cos-3）")
        _sync = {"contract_ok": (None if _cc is None else bool(_cc.get("ok"))),
                 "reds": list(_reds), "ok": not _reds}
        sheet["contract_sync"] = _sync
        out["contract_sync"] = _sync
        # ── C 组（CTO 18:07 复工令）：close 面三校验（cto-12/13/5）─────────────────
        # cto-12：joint-review 先于 close 并回填 A/B/分歧——opinions_total>=7+ab_columns 七席非 null
        try:
            _jr12p = run_dir / "joint-review.json"
            if not _jr12p.is_file():
                _reds.append("close_before_joint: joint-review.json 缺席（joint 未先于 close·cto-12 链序锁）")
            else:
                _jr12 = _json.loads(_jr12p.read_text(encoding="utf-8"))
                _op12 = _jr12.get("opinions_total")
                if not isinstance(_op12, int) or _op12 < 7:
                    _reds.append(f"cto-12: opinions_total={_op12!r} <7")
                _ab12 = _jr12.get("ab_columns") or {}
                _null_seats = [s3 for s3, v3 in _ab12.items() if not isinstance(v3, dict) or v3.get("a") is None or v3.get("b") is None]
                if _null_seats:
                    _reds.append(f"cto-12: ab_columns 空值席 {_null_seats[:4]}")
        except Exception as _e12:  # noqa: BLE001
            _reds.append(f"cto-12 check error: {type(_e12).__name__}")
        # cto-13：三绑入卷——close.round_count 非 null+charter_ref 非 null（三绑=D-88 回执锚）
        try:
            _rc13 = sheet.get("round_count")
            _cr13 = sheet.get("charter_ref")
            if _rc13 is None:
                _reds.append("cto-13: close.round_count null（三绑缺）")
            if _cr13 is None:
                # CTO 2026-12-06 14:31 软化：close（段 9）跑在 charter-hook（loop 尾）前=结构时序——
                # charter 未生成时=pending 观察（候 hook 回填面补·具名 pending 不判死·同 extra 软化族）
                sheet["charter_ref_pending"] = ("pending: charter-hook 后回填（close 段 9 先于 loop 尾 hook 结构时序·D-88 回执锚候补）")
        except Exception as _e13:  # noqa: BLE001
            _reds.append(f"cto-13 check error: {type(_e13).__name__}")
        # cto-5：测试执行证据入 run-dir 挂 runId/hash——test-report.json 可解析+run_id 同串+exit_code=0
        try:
            _tr5p = run_dir / "test-report.json"
            if not _tr5p.is_file():
                _reds.append("cto-5: test-report.json 缺席（测试证据未入卷·close 门拒）")
            else:
                _tr5 = _json.loads(_tr5p.read_text(encoding="utf-8"))
                if str(_tr5.get("run_id") or "") != str(args.run_id or ""):
                    _reds.append(f"cto-5: test-report run_id={_tr5.get('run_id')!r} ≠ {args.run_id!r}")
                if _tr5.get("exit_code") != 0:
                    _reds.append(f"cto-5: test exit_code={_tr5.get('exit_code')!r} ≠ 0")
        except Exception as _e5:  # noqa: BLE001
            _reds.append(f"cto-5 check error: {type(_e5).__name__}")
        # cto-7：回滚演练生产形锚必须入卷——rollback-drill.json 缺席=门拒（演练锚断）
        try:
            _rd7 = run_dir / "rollback-drill.json"
            if not _rd7.is_file():
                _reds.append("cto-7: rollback-drill.json 缺席（回滚演练生产形锚未入卷）")
            else:
                _dd7 = _json.loads(_rd7.read_text(encoding="utf-8"))
                if _dd7.get("pending") not in (False, None):
                    _reds.append("cto-7: drill.pending 非 false")
        except Exception as _e7:  # noqa: BLE001
            _reds.append(f"cto-7 check error: {type(_e7).__name__}")
        # DP-第二轮 C1（Gate A·P1③/P6/P7）：真消费/owner 定名/三绑跨源红面入列（拒因具名）
        for _rga in _c1_consumption_gates(sheet):
            _reds.append(_rga)
        for _rgb in _c1_three_bind_gates(run_dir, sheet):
            _reds.append(_rgb)
        if _reds:
            sheet["run_state"] = "failed"
            # COS4（B2）：升级链——reds→六项回呈字段+BOD→CEO 升级位（notify 失败零阻断）
            _esc = {"to": "CEO(via BOD)", "items": _reds[:6],
                    "six_piece_back": {"run_state": "failed", "reds": _reds[:6],
                                       "contract": _sync.get("contract_ok")}}
            try:
                from runtime.cognition.weekly_plane_shift import _notify_blocking as _np
                _esc["notify_failures"] = _np(subject="[close] S4 红面升级 CEO",
                                              body="；".join(_reds[:3]), to=["BOD"])
            except Exception as e:  # noqa: BLE001
                _esc["notify_error"] = f"{type(e).__name__}: {e}"
            sheet["escalation"] = _esc
            out["escalation"] = _esc
            out["verdict"] = "fail: S4 红面（" + "；".join(_reds[:2]) + "）"
            print("[close][S4] 红面即停：" + "；".join(_reds[:2]), file=sys.stderr)
            return 2, out
        elif _cc is not None and _cc.get("ok") is True and str(sheet.get("run_state") or "") != "succeeded":
            # 同源：contract 绿 → run_state 随 contract（authority 面之后仍一致）
            sheet["run_state"] = "succeeded"
    except Exception as e:  # noqa: BLE001
        out["contract_sync_error"] = f"{type(e).__name__}: {e}"
    # I 族判卷卷链内化（CTO 令 ②c·段 8 前置）：缺卷→spawn 补判；失败=WARN 降级非 fail
    try:
        _jud = _ensure_subjective_score(run_dir, args.run_id)
        out["subjective_judge"] = _jud
        if not _jud.get("ok"):
            print("[close][WARN] I 族判卷兜底降级：" + str(_jud.get("reason")), file=sys.stderr)
    except Exception as e:  # noqa: BLE001
        out["subjective_judge_error"] = f"{type(e).__name__}: {e}"
    # v8 item10/11（CEO 批·CTO 字段底线）：close-acceptance 复算 + 值守计划对表——fail-closed
    _v8_gate_fail = []
    try:
        if os.environ.get("FADE_CLOSE_ACCEPTANCE", "1") != "0":
            _ca = _build_close_acceptance(run_dir)
            sheet["close_acceptance"] = _ca
            _ca_v = _verify_close_acceptance(run_dir)
            sheet["close_acceptance_check"] = _ca_v
            if not _ca_v.get("ok"):
                _v8_gate_fail.append(f"close-acceptance 复算拒：{_ca_v.get('reason')}")
    except Exception as e:  # noqa: BLE001
        _v8_gate_fail.append(f"close-acceptance 面异常：{type(e).__name__}: {e}")
    try:
        if os.environ.get("FADE_PATROL_CHECK", "1") != "0":
            _pc = _check_patrol_plan(run_dir, sheet)
            if not _pc.get("ok"):
                _v8_gate_fail.append(f"值守计划对表拒：{_pc.get('reason')}")
    except Exception as e:  # noqa: BLE001
        _v8_gate_fail.append(f"patrol 面异常：{type(e).__name__}: {e}")
    if _v8_gate_fail:
        out["v8_gate_fail"] = _v8_gate_fail[:4]
    # T1③（CTO 裁落点 b）：结构出口门（upgrade_list 复用·双机械形+1/2 上限+债务表）
    try:
        sheet["structure_export"] = _apply_structure_export_gate(sheet, run_dir)
        out["structure_export"] = sheet["structure_export"]
    except Exception as e:  # noqa: BLE001
        out["structure_export_error"] = f"{type(e).__name__}: {e}"
    # R10-COS-01/CHO-02（CEO 批讫 2026-11-23 19:51:38）：runid_origin/charter_ref + 意见消化率
    try:
        _cf = _build_close_fields(run_dir, args.run_id)
        sheet.update(_cf)
        out["close_fields"] = _cf
    except Exception as e:  # noqa: BLE001
        out["close_fields_error"] = f"{type(e).__name__}: {e}"
    # coo-11（COO 卡·497c307e8）：close_evidence_bundle 在 **close_fields 之后**装配+approve 面
    # （原装配序早于 close_fields=取不到三引·移位修正；approve 面=cao_approval/manifest 批准块摘要）
    try:
        _cf2 = sheet.get("runid_origin") or sheet.get("charter_ref") or {}
        _ac2 = None
        try:
            for _ln2 in (run_dir / "chain-journal.jsonl").read_text(encoding="utf-8").splitlines():
                _r2 = _json.loads(_ln2)
                if _r2.get("event") == "approval_chain":
                    _ac2 = _r2
        except Exception:
            _ac2 = None
        _ap2 = None
        try:
            _mf2 = run_dir / "manifest.json"
            if _mf2.is_file():
                _m2b = _json.loads(_mf2.read_text(encoding="utf-8"))
                _ca2 = _m2b.get("cao_approval") if isinstance(_m2b.get("cao_approval"), dict) else None
                _ap2 = {"approved": bool((_ca2 or {}).get("approved")), "by": (_ca2 or {}).get("approver")} if _ca2 else None
        except Exception:
            _ap2 = None
        sheet["close_evidence_bundle"] = {
            "runid_origin": sheet.get("runid_origin"),
            "charter_ref": sheet.get("charter_ref"),
            "opinions_in": sheet.get("opinions_in"),
            "approval_chain": _ac2,
            "approve": _ap2,
            # DP-第二轮 C1/P1②（cto-3/cto-14 同向）：三件 ok 由字段派生禁硬写单键——
            # 三件=runid_origin/charter_ref/opinions_in 全在才 ok（假绿根修）
            "three_pieces_ok": bool(sheet.get("runid_origin") is not None
                                    and sheet.get("charter_ref") is not None
                                    and (sheet.get("opinions_in") is not None)),
            "assembled_after_close_fields": True,
        }
        out["close_evidence_bundle"] = sheet["close_evidence_bundle"]
    except Exception as e:  # noqa: BLE001
        out["close_evidence_error"] = f"{type(e).__name__}: {e}"
    # DP-第二轮 C1（Gate B·终写前判面·P1②/P4 断言 3/CHO C 留痕四件套 ③②④）：
    # 签名面先入 sheet（随终写留痕入卷·CHO C ③）→红面即不写（fail-closed·拒因具名）
    try:
        sheet["close_signing"] = _c1_build_close_signing(run_dir) or {}
        _gb = _c1_pre_write_gates(run_dir, sheet)
        if _gb:
            sheet["run_state"] = "failed"
            out["c1_pre_write_gates"] = _gb[:6]
            out["verdict"] = "fail: C1 pre-write gate（" + "；".join(_gb[:2]) + "）"
            print("[close][C1] 终写前红面即停：" + "；".join(_gb[:2]), file=sys.stderr)
            return 2, out
        out["c1_pre_write_gates"] = []
    except Exception as e:  # noqa: BLE001
        out["c1_pre_write_gate_error"] = f"{type(e).__name__}: {e}"
    try:
        close_path.write_text(_json.dumps(sheet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        out["close_write_error"] = f"{type(e).__name__}: {e}"
    # DP-第二轮 C1（P5+P1①+CHO C ①②）：**终写后全卷复算**（含 close.json——终写后哈希稳定）
    # fail-closed：coverage/mismatch 任一非零→run_state=failed（收口卷已落但判红·树不得 closed）
    try:
        _pca = _post_close_evidence_audit(run_dir, sheet)
        out["post_close_evidence_audit"] = {"checked": _pca.get("checked"),
                                            "json_files_total": _pca.get("json_files_total"),
                                            "coverage_ok": _pca.get("coverage_ok"),
                                            "reject_reason": _pca.get("reject_reason"),
                                            "mismatch_n": len(_pca.get("mismatch") or [])}
        if not _pca.get("coverage_ok"):
            sheet["run_state"] = "failed"
            out["verdict"] = ("fail: post-close evidence audit（"
                              + str(_pca.get("reject_reason")) + "·P5/CHO C fail-closed）")
            print("[close][C1] 终写后审计红面：" + str(_pca.get("reject_reason")), file=sys.stderr)
            return 2, out
    except Exception as e:  # noqa: BLE001
        out["post_close_audit_error"] = f"{type(e).__name__}: {e}"
    if _v8_gate_fail:
        out["verdict"] = "fail: v8 close gate（" + "；".join(_v8_gate_fail[:2]) + "）"
        return 2, out
    out["verdict"] = "pass"
    return 0, out


_STRUCT_KINDS = ("structural_defect", "architecture_gap", "protocol_defect")   # 白名单（双机械形①·语义判读禁入）
_STRUCT_EVIDENCE_PREFIXES = ("tree-facts.json", "plan.json", "joint-review.json",
                             "verify.json", "score.json", "score-skill.json")     # 锚共识机械证据②




def _post_close_evidence_audit(run_dir: Path, sheet: dict) -> dict:
    """DP-第二轮 C1（P5+P1①·终写后复算面）：close.json 终写后全卷复算——
    覆盖 run dir 全部 JSON 件（**含 close.json**·终写后哈希已稳定）+逐件 sha256_16/size。
    P5 断言：evidence_hashes 条目数==run dir JSON 件数；全件复算匹配；size==实存。
    拒因：hash_coverage_incomplete/hash_mismatch。零 throw（审计面不破 close 主流程）。"""
    import hashlib as _hl
    out: dict = {"checked": 0, "mismatch": [], "missing": [], "files": {}}
    try:
        json_files = sorted(p.name for p in run_dir.glob("*.json") if p.is_file())
        out["json_files_total"] = len(json_files)
        for fn in json_files:
            fp = run_dir / fn
            try:
                raw = fp.read_bytes()
                full = _hl.sha256(raw).hexdigest()
                rec = {"sha256_16": full[:16], "sha256": full, "size": len(raw)}
                try:
                    rec["run_id"] = _json.loads(raw.decode("utf-8")).get("run_id")
                except Exception:
                    rec["run_id"] = None
                out["files"][fn] = rec
                out["checked"] += 1
            except Exception as e:
                out["missing"].append({"file": fn, "err": type(e).__name__})
        # P1①：close.json 自哈希=终写后复算（"close.json" 必在 files——刚写毕）
        if "close.json" not in out["files"]:
            out["missing"].append("close.json")
        # P5 全件复算对表：close.json 内 evidence_hashes 逐条重算（破环面不含 self——
        # self 由本审计终写后复算载出）·hash+size 双同比（改一字节=断言失败）
        _evh2 = sheet.get("evidence_hashes") if isinstance(sheet.get("evidence_hashes"), dict) else {}
        for _fn2, _rec2 in (_evh2 or {}).items():
            if not isinstance(_rec2, dict):
                continue
            _fp2 = run_dir / _fn2
            if not _fp2.is_file():
                out["missing"].append(_fn2)
                continue
            try:
                _raw2 = _fp2.read_bytes()
            except Exception as _e2:
                out["missing"].append({"file": _fn2, "err": type(_e2).__name__})
                continue
            _got2 = _hl.sha256(_raw2).hexdigest()
            if _rec2.get("sha256_16") and _rec2["sha256_16"] != _got2[:16]:
                out["mismatch"].append({"file": _fn2, "reason": "hash_mismatch",
                                        "rec": _rec2["sha256_16"], "now": _got2[:16]})
            if _rec2.get("size") is not None and _rec2["size"] != len(_raw2):
                out["mismatch"].append({"file": _fn2, "reason": "size_mismatch",
                                        "rec": _rec2["size"], "now": len(_raw2)})
        # P1① rc.1 伪影检测：终写后 close.json 自卷若含 legacy 自哈希条目（破环违规族）——
        # 与本审计终写实算比对·不等=close_self_hash_mismatch（去字段破环定义后自卷不该再有）
        try:
            _cj2 = _json.loads((run_dir / "close.json").read_bytes().decode("utf-8"))
            _lh2 = _cj2.get("evidence_hashes") if isinstance(_cj2.get("evidence_hashes"), dict) else {}
            _legacy2 = _lh2.get("close.json")
            if isinstance(_legacy2, dict) and "close.json" in out["files"]:
                _now_self = out["files"]["close.json"].get("sha256_16")
                if _legacy2.get("sha256_16") and _legacy2["sha256_16"] != _now_self:
                    out["mismatch"].append({"file": "close.json", "reason": "close_self_hash_mismatch",
                                            "rec": _legacy2.get("sha256_16"), "now": _now_self,
                                            "note": "自卷含自哈希（P1① 破环违规）且与终写实算不等"})
        except Exception:  # noqa: BLE001
            pass
        out["coverage_ok"] = (not out["missing"]) and (not out["mismatch"]) and (
            out["checked"] == out["json_files_total"])
        # P5/P1 拒因具名面（优先序：coverage>self_hash>mismatch·fail-closed 由调用方 consume）
        if out["missing"]:
            out["reject_reason"] = "hash_coverage_incomplete"
        elif any(_m.get("reason") == "close_self_hash_mismatch" for _m in out["mismatch"]):
            out["reject_reason"] = "close_self_hash_mismatch"
        elif out["mismatch"]:
            out["reject_reason"] = "hash_mismatch"
    except Exception as e:  # noqa: BLE001
        out["audit_error"] = f"{type(e).__name__}: {e}"
    return out


# ── DP-第二轮 C1 门族（kickoff 2026-12-07·断言源 PRD P1③④/P4/P6/P7/CHO C·可测形模块级抽函数）──

_C1_OWNER_RE = re.compile(r"^m-(duty-)?[a-z]+$")   # P6：ledger.owner m- 定名规则


def _c1_consumption_gates(sheet: dict) -> list[str]:
    """DP-第二轮 C1（P1③/P6·S4 红面 Gate A·可测形）：closure_rate 真消费禁 1.0 假闭合
    +consumed 与 items_consumed 同源对表+ledger owner m- 定名必填。
    拒因具名：closure_rate_overstated／consumed_ledger_mismatch／owner_unassigned。零 throw。"""
    reasons: list[str] = []
    try:
        cr = sheet.get("closure_rate") or {}
        if isinstance(cr, dict) and cr.get("committed"):
            _committed = cr.get("committed")
            _closed = cr.get("closed")
            _rate = cr.get("rate")
            if isinstance(_closed, int) and _closed > _committed:
                reasons.append(f"closure_rate_overstated:closed={_closed}>committed={_committed}（真消费禁·P1③）")
            if isinstance(_rate, (int, float)) and not isinstance(_rate, bool):
                if _rate > 1.0:
                    reasons.append(f"closure_rate_overstated:rate={_rate}>1（禁 1.0 假闭合·P1③）")
                elif isinstance(_closed, int):
                    _expect = round(_closed / _committed, 3)
                    if abs(float(_rate) - _expect) > 1e-9:
                        reasons.append(f"closure_rate_overstated:rate={_rate}≠closed/committed={_expect}（派生失真·P1③）")
        rs = sheet.get("refill_summary") or {}
        _ic, _ulg = rs.get("items_consumed"), rs.get("upgrade_consumed_ledger")
        if _ic is not None and _ulg is not None and _ic != _ulg:
            reasons.append(f"consumed_ledger_mismatch:items_consumed={_ic} vs ledger_consumed={_ulg}（P1⑥ 同源）")
        _bad_owner = [str(_it.get("clause_no")) for _it in (sheet.get("upgrade_ledger") or [])
                      if isinstance(_it, dict) and not _C1_OWNER_RE.match(str(_it.get("owner") or ""))]
        for _no in _bad_owner[:3]:
            reasons.append(f"owner_unassigned:{_no}（owner 非 m- 定名·P6 必填）")
    except Exception:  # noqa: BLE001
        pass
    return reasons


def _c1_three_bind_gates(run_dir: Path, sheet: dict) -> list[str]:
    """DP-第二轮 C1（P7·S4 红面 Gate A）：三绑跨源逐字对表+task_book_sha 实勘。
    拒因具名：three_bind_divergent／task_book_sha_mismatch。源缺席=不判（C5 preflight
    落位后自动咬合）。零 throw。"""
    reasons: list[str] = []
    try:
        _tb = sheet.get("three_bindings") or {}
        for _src in ("preflight.json", "plan.json"):
            _fp = run_dir / _src
            if not _fp.is_file():
                continue
            try:
                _d = _json.loads(_fp.read_text(encoding="utf-8"))
            except Exception:  # noqa: BLE001
                continue
            _src_tb = _d.get("three_bind") if isinstance(_d.get("three_bind"), dict) else {}
            for _k in ("round_count", "task_book_sha"):
                _sv = _src_tb.get(_k) or (_d.get(_k) if isinstance(_d, dict) else None)
                if _sv is not None and _tb.get(_k) is not None and _sv != _tb.get(_k):
                    reasons.append(f"three_bind_divergent:{_src}.{_k}={_sv!r}≠close={_tb.get(_k)!r}（P7 逐字同值）")
        _tbk = _tb.get("task_book_sha")
        if _tbk is not None:
            if not str(_tbk).strip():
                reasons.append("task_book_sha_mismatch:载录空串（P7 非空断言）")
            else:
                _tbr = None
                try:
                    _mf = run_dir / "manifest.json"
                    if _mf.is_file():
                        _tbr = _json.loads(_mf.read_text(encoding="utf-8")).get("task_book_ref")
                except Exception:  # noqa: BLE001
                    _tbr = None
                if _tbr:
                    _tp = Path(_tbr)
                    if not _tp.is_absolute():
                        _tp = run_dir / _tbr
                    if _tp.is_file():
                        import hashlib as _hl4
                        _got4 = _hl4.sha256(_tp.read_bytes()).hexdigest()[:16]
                        if _got4 != str(_tbk):
                            reasons.append(f"task_book_sha_mismatch:载录={_tbk}≠实算={_got4}（P7==任务书件 sha16）")
    except Exception:  # noqa: BLE001
        pass
    return reasons


def _c1_build_close_signing(run_dir: Path) -> dict | None:
    """DP-第二轮 C1（CHO C 留痕 minimum set ③责任席签名·时点现查）：
    seat=close spawn 执行席（SEATS[0]）·signed_at=现查 UTC ISO（D-47 形）。
    入 close.json 终写面（留痕入卷）。零 throw。"""
    try:
        import datetime as _dt3
        return {"seat": SEATS[0], "signed_at": _dt3.datetime.now(_dt3.timezone.utc).isoformat(),
                "basis": "close spawn 执行席（CHO C 留痕 minimum set ③·责任席签名时点现查）"}
    except Exception:  # noqa: BLE001
        return None


def _c1_pre_write_gates(run_dir: Path, sheet: dict) -> list[str]:
    """DP-第二轮 C1（Gate B·close_evidence_bundle 装配后·终写前判面·可测形）：
    P1② three_pieces_false_green（禁硬写防御）/P4 断言 3 p4_handoff_inconsistent/
    CHO C 留痕 minimum set（①收口卷=至本门即达终写 ②证据 path+hash ③责任席签名
    时点现查 ④断点零声明——stage_fail 无锚=未声明断点）。拒因具名返回·零 throw。"""
    reasons: list[str] = []
    try:
        _derive = (sheet.get("runid_origin") is not None and sheet.get("charter_ref") is not None
                   and sheet.get("opinions_in") is not None)
        if bool(sheet.get("three_pieces_ok")) != _derive:
            reasons.append(f"three_pieces_false_green:three_pieces_ok={sheet.get('three_pieces_ok')!r}"
                           f"≠三键派生={_derive}（P1② 禁硬写）")
        _cc = (sheet.get("closure_chain") or {}).get("handoff") or {}
        if bool(_cc.get("present")) != (_cc.get("receipt_ref") is not None):
            reasons.append(f"p4_handoff_inconsistent:present={_cc.get('present')!r}"
                           f" receipt_ref={_cc.get('receipt_ref')!r}（P4 断言 3 present==receipt_ref 非空）")
        # cho-10 false-pass 阻断（rc1-B1 n3·映射表语义落形）：三绑缺绑=不得绿——P1② 防硬写假绿
        # 之外的正向缺绑红面（round_count/charter_ref/runid_origin 任一缺=红·照 all_bound 同域）
        _unbound = [k for k in ("round_count", "charter_ref", "runid_origin") if sheet.get(k) is None]
        if _unbound:
            reasons.append(f"three_bindings_unbound:missing={_unbound}（cho-10 三绑缺绑阻断）")
        # cao-6 时点倒挂判读（rc1-B1 n3·CEO v0.4 勘正链）：close 侧签发时点早于上游批时点=
        # 倒挂红（D-47 现查形·signed_at 跨源 ISO 对表·源缺席=不判照三绑 gates 族形）
        try:
            _rul6 = run_dir / "ceo-ruling.json"
            _cs6 = (sheet.get("close_signing") or {}).get("signed_at") if isinstance(sheet.get("close_signing"), dict) else None
            if _rul6.is_file() and _cs6:
                _rs6 = _json.loads(_rul6.read_text(encoding="utf-8")).get("signed_at")
                if _rs6:
                    import datetime as _dtb6
                    _cdt6 = _dtb6.datetime.fromisoformat(str(_cs6).replace("Z", "+00:00"))
                    _rdt6 = _dtb6.datetime.fromisoformat(str(_rs6).replace("Z", "+00:00"))
                    if _cdt6 < _rdt6:
                        reasons.append(f"cao6_signed_at_backwards:close={_cs6}<ruling={_rs6}（cao-6 时点倒挂）")
        except Exception:  # noqa: BLE001
            pass
        _evh = sheet.get("evidence_hashes") or {}
        _bad_ev = [k for k, v in _evh.items()
                   if not (isinstance(v, dict) and str(v.get("evidence_ref") or "").strip()
                           and str(v.get("sha256_16") or "").strip())]
        if _bad_ev:
            reasons.append(f"cho_c_evidence_incomplete:{_bad_ev[:3]}（CHO C minimum set ②证据 path+hash）")
        if not _c1_build_close_signing(run_dir):
            reasons.append("cho_c_signing_missing:签名面不可构造（CHO C minimum set ③责任席签名）")
        _jp = run_dir / "chain-journal.jsonl"
        if _jp.is_file():
            try:
                for _ln in _jp.read_text(encoding="utf-8").splitlines():
                    try:
                        _r4 = _json.loads(_ln)
                    except Exception:  # noqa: BLE001
                        continue
                    if _r4.get("event") == "stage_fail" and not any(
                            _r4.get(k) for k in ("retry_of", "retry_seq", "resolved_ref", "next_anchor")):
                        reasons.append("cho_c_breakpoint_unanchored:stage_fail 无锚（CHO C ④断点零声明·销项有锚）")
                        break   # 具名一条即红·防刷屏
            except Exception:  # noqa: BLE001
                pass
    except Exception:  # noqa: BLE001
        pass
    return reasons


def _apply_structure_export_gate(sheet: dict, run_dir: Path) -> dict:
    """T1③/DP-040（CTO 裁落点 b·2026-11-24）：结构缺陷出口=**复用 upgrade_list**（零新机制）。
    双机械形：①kind 白名单②evidence 指机械证据（语义判读禁入）·标注值「结构性缺陷·非单条改进可解」
    上限=每轮 structural ≤ 总条目 1/2（超出标 rejected）·债务表<run_dir>/structure-export-debt.json
    （前两轮均挂出口且无 action_taken→escalate 升级）。"""
    upl = sheet.get("upgrade_list")
    if not isinstance(upl, list):
        return {"checked": False, "detail": "upgrade_list 缺/非数组"}
    struct: list = []
    for it in upl:
        if not isinstance(it, dict):
            continue
        kind = str(it.get("kind") or "")
        if not (it.get("structural") is True or kind in _STRUCT_KINDS):
            continue
        ev = str(it.get("source") or it.get("evidence_ref") or "")
        it["structural"] = True
        it["structure_label"] = "结构性缺陷·非单条改进可解"
        it["evidence_mechanical"] = any(ev.startswith(pf) for pf in _STRUCT_EVIDENCE_PREFIXES)
        struct.append(it)
    total = len(upl)
    cap = max(1, total // 2) if total else 0
    for extra in struct[cap:]:
        extra["structure_export_rejected"] = "cap_exceeded(1/2)"
    debt: dict = {"structural_count": len(struct), "cap": cap,
                  "cap_ok": len(struct) <= cap, "escalate": False,
                  "entries": [str(x.get("item") or x.get("title") or "")[:80] for x in struct]}
    try:
        import glob as _glob
        prevs = sorted(_glob.glob(str(run_dir.parent / "*" / "structure-export-debt.json")))[-2:]
        carried = 0
        for pf in prevs:
            try:
                d = _json.loads(Path(pf).read_text(encoding="utf-8"))
            except Exception:
                continue
            if int(d.get("structural_count") or 0) > 0 and not d.get("action_taken"):
                carried += 1
        debt["prev_carry_rounds"] = carried
        debt["escalate"] = carried >= 2
    except Exception:
        pass
    try:
        (run_dir / "structure-export-debt.json").write_text(
            _json.dumps(debt, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    except Exception as e:  # noqa: BLE001
        debt["write_error"] = f"{type(e).__name__}: {e}"
    if debt.get("escalate"):
        print("[close][WARN] structure-export debt：连续≥2 轮挂结构出口无动作 → 升级（T1③ 债务表）",
              file=sys.stderr)
    return debt


_SEVEN_SEATS = ("cos", "coo", "cao", "cpo", "cto", "cho", "cfo")


def _seats_in_dir(d: Path) -> set:
    """目录内联审席位集：opinions.json seats ∪ joint-review.json faces keys。"""
    seats: set = set()
    op = d / "opinions.json"
    if op.is_file():
        try:
            for o in (_json.loads(op.read_text(encoding="utf-8")).get("opinions") or []):
                if isinstance(o, dict):
                    s = o.get("seat") or o.get("owner_seat")
                    if isinstance(s, str) and s.strip():
                        seats.add(s.strip().lower())
        except Exception:
            pass
    jr = d / "joint-review.json"
    if jr.is_file():
        try:
            faces = _json.loads(jr.read_text(encoding="utf-8")).get("faces") or {}
            for k in faces:
                if isinstance(k, str) and k.strip():
                    seats.add(k.strip().lower())
        except Exception:
            pass
    # 四件①（CTO 令）：本轮 per-seat 卷 opinions-*.json 亦为 joint 读源
    try:
        for pf_ in d.glob("opinions-*.json"):
            try:
                _sd = _json.loads(pf_.read_text(encoding="utf-8"))
                _s = str(_sd.get("seat") or "").strip().lower()
                if _s:
                    seats.add(_s)
            except Exception:
                continue
    except Exception:
        pass
    return seats


def _find_prev_run(run_dir: Path) -> Path | None:
    """prev run 解析面（与 item9/10/11 同源策略）：env FADE_PREV_RUN_DIR 优先；
    否则 run_dir 父目录兄弟 dir 按 mtime 降序，取首个含 joint-review/opinions 的（≠当前）。"""
    env = os.environ.get("FADE_PREV_RUN_DIR")
    if env and Path(env).is_dir() and Path(env).resolve() != run_dir.resolve():
        return Path(env)
    parent = run_dir.parent
    try:
        cands = [d for d in parent.iterdir()
                 if d.is_dir() and d.resolve() != run_dir.resolve()
                 and ((d / "joint-review.json").is_file() or (d / "opinions.json").is_file())]
        if not cands:
            return None
        cands.sort(key=lambda d: d.stat().st_mtime, reverse=True)
        return cands[0]
    except Exception:
        return None


def _check_seven_seats(run_dir: Path) -> dict:
    """v8 item4 根修 + 四件①（CTO 令 2026-11-26）：close 读源改 joint——
    **本轮 joint-review.json / opinions-*.json 七席齐 → ok(source="joint")**；
    仅 joint 缺时才降级：prev 借=source=prev-borrow（degraded 显式）/ 全无=joint-missing。"""
    cur = _seats_in_dir(run_dir)
    missing_cur = [s for s in _SEVEN_SEATS if s not in cur]
    if not missing_cur:
        return {"ok": True, "present": sorted(cur), "missing": [], "source": "joint",
                "detail": "七席齐（本轮 joint-review/opinions-*）"}
    prev = _find_prev_run(run_dir)
    if prev is not None:
        ps = _seats_in_dir(prev)
        missing_prev = [s for s in _SEVEN_SEATS if s not in ps]
        if not missing_prev:
            return {"ok": True, "present": sorted(ps), "missing": [], "source": "prev-borrow",
                    "degraded": True,
                    "reason": ("本轮 joint 缺（close 早于链后联审〔轮末钩〕）·借 prev 联审："
                               f"{prev.name}（joint-missing→prev-borrow）")}
        return {"ok": True, "degraded": True, "present": sorted(ps), "missing": missing_prev,
                "source": "prev-borrow",
                "reason": (f"本轮 joint 缺·prev({prev.name}) 七席未齐 {','.join(missing_prev)}"
                           "·门降级留痕（WARN·非施工失败）")}
    return {"ok": True, "degraded": True, "present": sorted(cur), "missing": missing_cur,
            "source": "joint-missing",
            "reason": "本轮 joint 缺且 prev 不可得（joint-missing·门降级留痕 WARN·非施工失败）"}


_ALERT_LOG_NAME = "alerts.jsonl"


def _build_close_acceptance(run_dir: Path) -> dict:
    """CTO 2026-12-06 12:52 终裁 a（**源改**）：复算源由 alerts.jsonl 告警日志→**score/verify 段产物**
    （设计悖论：零告警正常链→空卷→否决；评分/核验读数才是过程数据正源）。
    派生面：total=families 条目数·by_family={family_id: score}·max_latency=timing 面（缺=0.0）。
    L864 空卷禁判 ok **不动**（两源皆缺=source null→no_acceptance_source fail-closed 照拦）。"""
    import datetime as _dt
    src = None
    total = 0
    by_family: dict = {}
    max_latency = 0.0
    for cand in ("score.json", "verify.json"):
        fp = run_dir / cand
        if not fp.is_file():
            continue
        try:
            doc = _json.loads(fp.read_text(encoding="utf-8"))
        except Exception:
            continue
        # CTO 12-06 13:12 修（SDE 实读）：score.json 结构={..., score:{families}}——families 在 score 子 dict
        _root = (doc.get("score") or doc) if isinstance(doc, dict) else {}
        fams = _root.get("families") if isinstance(_root, dict) else None
        if not isinstance(fams, list) or not fams:
            continue
        src = str(fp)
        total = len(fams)
        for f in fams:
            if not isinstance(f, dict):
                continue
            fid = str(f.get("family_id") or f.get("id") or "unknown")
            sc = f.get("score")
            by_family[fid] = sc if isinstance(sc, (int, float)) else by_family.get(fid, 0) + 1
        tm = (_root or {}).get("timing") if isinstance(_root, dict) else None
        if isinstance(tm, dict):
            try:
                max_latency = max(float(v) for v in tm.values() if isinstance(v, (int, float)))
            except Exception:
                max_latency = 0.0
        break
    doc = {"schema_version": "1.0.0",
           "generated_at": _dt.datetime.now(_dt.timezone.utc).isoformat(),
           "source": src,
           "total": total, "by_family": by_family, "max_latency": max_latency}
    (run_dir / "close-acceptance.json").write_text(
        _json.dumps(doc, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    return doc


def _verify_close_acceptance(run_dir: Path) -> dict:
    """v8 item10 复算：重读告警日志复算三值对表声明——不一致=fail（两侧值入 reason）；声明缺席=fail-closed。"""
    fp = run_dir / "close-acceptance.json"
    if not fp.is_file():
        return {"ok": False, "reason": "close-acceptance.json 缺席（fail-closed·v8 item10）"}
    try:
        doc = _json.loads(fp.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "reason": f"close-acceptance.json unparsable: {e}"}
    fresh = _build_close_acceptance(run_dir)   # 复算（同源重建·对表两侧）
    # A 组 cto-8+cto-4（CTO 09:34 转派·dp020）：**空卷不得判 ok**——total=0 或 source=null
    # （告警日志缺席）时两侧一致≠验收成立：无验收源=禁判 ok（reason 含 no_acceptance_source）。
    if int(doc.get("total") or 0) == 0 or doc.get("source") is None:
        return {"ok": False, "reason": "no_acceptance_source（total=0/source=null·空卷禁判 ok·cto-8/cto-4）"}
    bad = []
    for k in ("total", "by_family", "max_latency"):
        if doc.get(k) != fresh.get(k):
            bad.append(f"{k}: 声明={doc.get(k)!r} vs 复算={fresh.get(k)!r}")
    return {"ok": not bad, "reason": "; ".join(bad[:4]) if bad else "复算一致"}


_JUDGE_I_PROMPT = """你是 TriCompany I 族判卷席（cos）。按 COS 形面（cos-judging-prompt-shape-20261125·f374595f9）评 I 族三判据。

【§一 输入三段】①判卷对象=本 run_dir 事务域 ②锚文=36bf14a1d L44 ②读卷：I1←plan.json+r12 数据件+区台账／I2←dce.json+ignite.log+manifest.json／I3←collection/collection-*.json+close.json+plan-freeze.json。
【§二 分制】I1 满分 **4**／I2 满分 **3**／I3 满分 **3**（总 10）——**judge 不自行换算 35 权**（engine 消费时等比例换算）。
【§三 输出形】只输出一个 JSON 对象（零多余文本）：{"run_id": "%s", "criterion": [{"id": "I1", "score": <0-4>, "rationale": "非空≤30字"}, {"id": "I2", "score": <0-3>, "rationale": "非空"}, {"id": "I3", "score": <0-3>, "rationale": "非空"}], "judge_notes": {"anchor_read": "…", "missing_cases": "…", "dual_role_faces": "…", "weight_note": "未预换算"}}（**无 evidence_ref**）
【§四 四注意】①锚文判读先行 ②**缺件不判 0**（collection 缺=pending 非 0）③一人两角留痕 ④权重勿预换算。
纪律：只读材料零写入·禁创建/修改/删除任何文件（DP-019）。
run_dir=%s
"""


def _extract_json(text: str):
    """从回复文本提取首个 JSON 对象（尾截断容忍：取首 { 至末 }）。"""
    if not isinstance(text, str):
        return None
    i = text.find("{")
    j = text.rfind("}")
    if i < 0 or j <= i:
        return None
    try:
        return _json.loads(text[i:j + 1])
    except Exception:
        return None


def _build_b5_bundle(run_dir: Path, run_id: str, sheet: dict) -> dict:
    """B5 四件（COO3/COO4/COS1/COS2/CPO1/CPO2/CPO3/CFO12/CHO12）的卷面装配面：
    closure_rate / closure_chain / verification_anchor / dispositions / requirement_trace / evidence_hashes + round_count。"""
    import hashlib as _hl
    import datetime as _dtb
    _now_b5 = _dtb.datetime.now(_dtb.timezone.utc).isoformat()   # 时点现查（D-47 形·P7 signed_at close 侧签发时刻）
    out: dict = {}
    plan: dict = {}
    try:
        plan = _json.loads((run_dir / "plan.json").read_text(encoding="utf-8"))
    except Exception:
        plan = {}
    # CFO12：round_count（runner-state 读）+三引在位
    _rc = None
    try:
        _st = _json.loads((run_dir.parent / "state" / "runner-state.json").read_text(encoding="utf-8"))
        _rc = _st.get("round_count")
    except Exception:
        _rc = None
    out["round_count"] = _rc
    # CHO12→DP-第二轮 C1/P5：evidence hashes **扩全卷**——run dir 全部 JSON 件逐件
    # sha256_16/sha256/size/evidence_ref（path+hash）。**close.json 破环排除**
    # （P1① 修法「去字段破环定义」：自哈希不入自卷——终写后由 _post_close_evidence_audit
    # 复算载出·防 rc.1 自指伪影 404dda4e≠a8a63769 型缺陷复发）。
    _evh: dict = {}
    for _fp0 in sorted(run_dir.glob("*.json")):
        _fn = _fp0.name
        if _fn == "close.json":
            continue
        if not _fp0.is_file():
            continue
        try:
            _raw = _fp0.read_bytes()
            try:
                _rid = _json.loads(_raw.decode("utf-8")).get("run_id")
            except Exception:
                _rid = None
            _full5 = _hl.sha256(_raw).hexdigest()
            _evh[_fn] = {"sha256_16": _full5[:16],
                         "sha256": _full5,   # coo-5: 全量 64 hex（证据 hash 面）
                         "size": len(_raw),   # P5：size==实存（逐件）
                         "run_id": _rid, "run_id_match": (str(_rid or "") == run_id) if _rid else None,
                         "evidence_ref": f"{_fn}@sha256:{_full5}",   # coo-5/P5：件级证据引用（path+hash·CHO C ②）
                         }
        except Exception:
            continue
    out["evidence_hashes"] = _evh
    # cfo-3（dp021 树·CFO 2026-12-02）：sha256_16 复算校验——重算全部索引件与记录对表
    # （树 verify: 重算与索引全等·missing=[]）。close.json 破环排除面照上（P1① 去字段破环
    # 定义——自哈希终写后由 _post_close_evidence_audit 全卷复算含 self）。P5 扩：size 同比。
    try:
        _rc3 = {"ok": True, "mismatch": [], "missing": [], "checked": 0, "excluded": ["close.json"]}
        for _fn3, _rec3 in (_evh or {}).items():
            if _fn3 == "close.json":
                continue
            _fp3 = run_dir / _fn3
            if not _fp3.is_file():
                _rc3["missing"].append(_fn3)
                continue
            _raw3 = _fp3.read_bytes()
            _got3 = _hl.sha256(_raw3).hexdigest()[:16]
            _rc3["checked"] += 1
            if isinstance(_rec3, dict) and _rec3.get("sha256_16") != _got3:
                _rc3["mismatch"].append({"file": _fn3, "rec": _rec3.get("sha256_16"), "now": _got3})
            if isinstance(_rec3, dict) and _rec3.get("size") is not None and _rec3.get("size") != len(_raw3):
                _rc3["mismatch"].append({"file": _fn3, "kind": "size", "rec": _rec3.get("size"),
                                         "now": len(_raw3)})   # P5：size==实存同比
        _rc3["ok"] = not (_rc3["missing"] or _rc3["mismatch"])
        out["evidence_hash_recheck"] = _rc3
    except Exception as _e3:  # noqa: BLE001 — 复算失败不阻断 close（如实标）
        out["evidence_hash_recheck_error"] = "%s: %s" % (type(_e3).__name__, _e3)
    # COO3：恢复承诺闭环率（plan.carry_over 承诺 vs close 处置）
    _committed = len([c for c in (plan.get("carry_over") or []) if isinstance(c, dict)])
    _closed = len([c for c in (sheet.get("upgrade_ledger") or [])
                   if isinstance(c, dict) and c.get("consumed")])
    out["closure_rate"] = {"committed": _committed, "closed": min(_closed, _committed) if _committed else _closed,
                           "rate": round((min(_closed, _committed) / _committed), 3) if _committed else None}
    # coo-2（COO 卡·497c307e8）：**closure_rate 意见消费派生**（refill items_consumed/opinions_in）
    # +复盘闭环（retro 件在位面）——原形仅 carry_over 面·补意见消费维度（两维并列不混）。
    _rs2 = sheet.get("refill_summary") or {}
    out["closure_rate"]["by_opinions"] = {
        "opinions_in": sheet.get("opinions_in"),
        "items_consumed": _rs2.get("items_consumed"),
        "digest_rate": _rs2.get("digest_rate"),
        "basis": "opinions(refill items_consumed/opinions_in)·coo-2",
    }
    _retro2 = run_dir / "retro.json"
    out["closure_rate"]["retro_closure"] = {"present": _retro2.is_file(),
                                            "ref": "retro.json" if _retro2.is_file() else None}
    # COS1：order→ledger 五段闭链（件在位面）
    # DP-第二轮 C1/P4 断言 3：closure_chain.handoff.present==(receipt_ref 非空)——handoff 以
    # receipt_ref 指向 notify 回执（notify_done.json）。close 时点 notify 通常未落=present False
    # 一致形；hand 写 present=True 而 receipt_ref 空→_c1_pre_write_gates 判 p4_handoff_inconsistent。
    _receipt_ref = "notify_done.json" if (run_dir / "notify_done.json").is_file() else None
    out["closure_chain"] = {k: {"present": (run_dir / fn).is_file(), "ref": fn} for k, fn in (
        ("order", "plan.json"), ("dispatch", "opinions.json"), ("score", "score.json"),
        ("close", "close.json"))}
    out["closure_chain"]["handoff"] = {"present": _receipt_ref is not None,
                                       "receipt_ref": _receipt_ref,
                                       "ref": "close.json#handoff_items"}
    # coo-7（COO 卡）：**三绑补齐+D-91 审批链接通**——close.json 落三个绑定字段（round_count/
    # charter_ref/runid_origin·null=缺绑显式）与审批链接通面（chain-journal approval_chain 回链）。
    _ap7 = None
    try:
        for _ln7 in (run_dir / "chain-journal.jsonl").read_text(encoding="utf-8").splitlines():
            _r7 = _json.loads(_ln7)
            if _r7.get("event") == "approval_chain":
                _ap7 = {"ruling_state": _r7.get("ruling_state"), "refusal": _r7.get("refusal"),
                        "prev_run": _r7.get("prev_run")}
    except Exception:  # noqa: BLE001
        _ap7 = None
    # DP-第二轮 C1/P7：三绑派生扩形——三绑（round_count/signed_at/task_book_sha）由
    # preflight/plan/close 三处同源写（P7 修法）。close 侧=派生（round_count←runner-state·
    # signed_at←时点现查·task_book_sha←manifest 载录）；跨源对表面=_c1_three_bind_gates
    # （preflight.json/plan.json 三绑在位时逐字比对·divergent→three_bind_divergent 红面；
    # 源缺席=不判·C5 preflight 落位后自动咬合）。signed_at 跨源不可比（各侧签发时刻）→仅 close 侧记录。
    _tb_task_sha = None
    try:
        _mf3 = run_dir / "manifest.json"
        if _mf3.is_file():
            _tb_task_sha = _json.loads(_mf3.read_text(encoding="utf-8")).get("task_book_sha")
    except Exception:  # noqa: BLE001
        _tb_task_sha = None
    out["three_bindings"] = {
        "round_count": sheet.get("round_count"),
        "charter_ref": sheet.get("charter_ref"),
        "runid_origin": sheet.get("runid_origin"),
        "signed_at": _now_b5,
        "task_book_sha": _tb_task_sha,
        "all_bound": all(sheet.get(k) is not None for k in ("round_count", "charter_ref", "runid_origin")),
    }
    out["approval_link"] = {"chain": _ap7, "linked": _ap7 is not None, "source": "chain-journal.approval_chain"}
    # COS2：四账同源 verification_anchor（composite sha16）
    _h = _hl.sha256()
    for _fn in ("plan.json", "score.json", "opinions.json", "close.json"):
        _fp = run_dir / _fn
        if _fp.is_file():
            _h.update(_fp.read_bytes())
    out["verification_anchor"] = {"composite_sha256_16": _h.hexdigest()[:16],
                                  "ordering": "plan→score→opinions→close"}
    # CPO1：dispositions 全集+双域计数
    _disp: dict = {}
    _dual = {"a": 0, "b": 0}
    for o in (_json.loads((run_dir / "opinions.json").read_text(encoding="utf-8")).get("opinions") or [])             if (run_dir / "opinions.json").is_file() else []:
        if isinstance(o, dict):
            _s = str(o.get("disposition") or "open")
            _disp[_s] = _disp.get(_s, 0) + 1
            for _d in ("a", "b"):
                if isinstance(o.get("scores"), dict) and any(True for _k in o["scores"]):
                    pass
    for c in (sheet.get("upgrade_ledger") or []):
        if isinstance(c, dict):
            _disp[c.get("disposition") or "open"] = _disp.get(c.get("disposition") or "open", 0) + 1
    out["dispositions"] = {"by_status": _disp, "dual_domain": _dual}
    # CPO2→DP-第二轮 C1/P6：requirement_trace fulfilled 由 landed_commit 派生
    # （断言 trace.fulfilled_count==count(landed_commit!=null)·"pending" 占位=未兑现；
    # evidence_ref 指 commit/件〔P6 修法〕·缺 landed 时退 clause_no）
    rt: list = []
    for c in (sheet.get("upgrade_ledger") or []):
        if isinstance(c, dict):
            _lc = c.get("landed_commit")
            _ful = bool(_lc and str(_lc).strip() and str(_lc) != "pending")
            rt.append({"requirement": c.get("item"), "fulfilled": _ful,
                       "evidence_ref": _lc if _ful else c.get("clause_no")})
    out["requirement_trace"] = {"items": rt,
                                "fulfilled_count": sum(1 for x in rt if x["fulfilled"]),
                                "unfulfilled": [x["requirement"] for x in rt if not x["fulfilled"]]}
    return out


def _enrich_upgrade_list(sheet: dict, run_id: str) -> dict:
    """CAO1+CFO6+CHO2（B4）：升级项三件套补全（条款号/入册 commit/生效时点）+ 消费台账
    （逐条主责席/责任面/处置态）——缺字段显式标 missing（非静默）。"""
    import datetime as _dt
    _now = _dt.datetime.now(_dt.timezone.utc).isoformat()
    ul = sheet.get("upgrade_list") or []
    ledger: list = []
    missing: list = []
    for i, it in enumerate(ul):
        if not isinstance(it, dict):
            continue
        it.setdefault("clause_no", f"U-{i + 1:02d}")
        it.setdefault("landed_commit", os.environ.get("FADE_LANDED_COMMIT", "pending"))
        it.setdefault("effective_at", _now)
        # DP-第二轮 C4（CHO A 规则表 owner 指派机械面消费·表正身=plan_enricher.CHO_A_OWNER_RULES）：
        # owner 缺失时规则表 pattern 命中→机械指派；未命中=unassigned（C1 P6 owner 门 fail-closed 把住）
        _owner = str(it.get("owner") or it.get("owner_seat") or "")
        if not _owner:
            try:
                from runtime.cognition.plan_enricher import _cho_a_owner_for as _cho_of
                _owner = str(_cho_of(str(it.get("item") or "")) or "")
            except Exception:  # noqa: BLE001 — 规则表面异常=如实回落 unassigned（门照红）
                _owner = ""
        if not _owner:
            _owner = "unassigned"
        _face = str(it.get("responsibility_face") or "close")
        _disp = str(it.get("disposition") or ("consumed" if str(it.get("source") or "").strip() else "open"))
        ledger.append({"item": it.get("item"), "clause_no": it["clause_no"],
                       "owner": _owner, "responsibility_face": _face,
                       "consumed": bool(str(it.get("source") or "").strip()), "disposition": _disp,
                       "effective_at": it["effective_at"]})
        _miss = [k for k in ("clause_no", "landed_commit", "effective_at")
                 if not str(it.get(k) or "").strip()]
        if _miss:
            missing.append({"item": it.get("item"), "missing": _miss})
    return {"upgrade_ledger": ledger, "upgrade_missing": missing, "count": len(ledger)}


def _build_handoff(run_dir: Path, run_id: str) -> list[dict]:
    """S5（r36 任务书 df3e2d419·CTO 令 2026-11-25）：交接清单——本轮产物责任交接面
    {item, target, owner_seat, receipt}：charter items owner_seat 优先（T1a 溯源衔接）→
    opinions owner_seat 兜底；plan.unassigned_items 以 owner='unassigned' 列（候认领）。"""
    items: list[dict] = []
    charter = None
    try:
        cands = sorted(run_dir.glob("charter-*.json"))
        if cands:
            charter = _json.loads(cands[-1].read_text(encoding="utf-8"))
    except Exception:
        charter = None
    if isinstance(charter, dict) and charter.get("items"):
        for it in charter["items"]:
            if isinstance(it, dict):
                items.append({"item": it.get("title") or it.get("opinion_id"),
                              "target": it.get("target"),
                              "owner_seat": it.get("owner_seat"),
                              "receipt": f"charter:{charter.get('charter_id')}"})
    else:
        try:
            ops = _json.loads((run_dir / "opinions.json").read_text(encoding="utf-8")).get("opinions") or []
        except Exception:
            ops = []
        for o in ops:
            if isinstance(o, dict) and o.get("title"):
                items.append({"item": o.get("title"), "target": o.get("target"),
                              "owner_seat": o.get("owner_seat") or o.get("seat"),
                              "receipt": "opinions"})
    try:
        plan = _json.loads((run_dir / "plan.json").read_text(encoding="utf-8"))
        for u in plan.get("unassigned_items") or []:
            if isinstance(u, dict):
                items.append({"item": u.get("item_id"), "target": u.get("target"),
                              "owner_seat": "unassigned", "receipt": "plan.unassigned_items（候认领）"})
    except Exception:
        pass
    return items


def _fuse_state_of(run_dir: Path) -> str | None:
    """读 run 的 chain-journal 首行 chain_start.d91_marker.state（absent/running/stale/unknown）。"""
    try:
        jp = run_dir / "chain-journal.jsonl"
        if not jp.is_file():
            return None
        for line in jp.read_text(encoding="utf-8").splitlines():
            try:
                rec = _json.loads(line)
            except Exception:
                continue
            if rec.get("event") == "chain_start":
                d = rec.get("d91_marker") or {}
                return d.get("state")
        return None
    except Exception:
        return None


def _build_fuse_trace(run_dir: Path) -> dict:
    """S5：FUSE（D-91）三态逐轮变化面——本 run vs 上一 run 的 chain_start.d91_marker.state。"""
    cur = _fuse_state_of(run_dir)
    prev_state = None
    prev_run = None
    try:
        parent = run_dir.parent
        cands = [d for d in parent.iterdir()
                 if d.is_dir() and d.resolve() != run_dir.resolve()
                 and (d / "chain-journal.jsonl").is_file()]
        if cands:
            cands.sort(key=lambda d: d.stat().st_mtime, reverse=True)
            prev_run = cands[0].name
            prev_state = _fuse_state_of(cands[0])
    except Exception:
        pass
    return {"cur": cur, "prev": prev_state, "prev_run": prev_run,
            "changed": (prev_state is not None and cur is not None and prev_state != cur)}


def _ensure_subjective_score(run_dir: Path, run_id: str) -> dict:
    """I 族判卷卷链内化（CTO 令 2026-11-25·②c 兜底·段 8 前置·COS 形面 f374595f9）：
    subjective-score.json 缺→spawn 一次判卷（COS 形 prompt·I1≤4/I2≤3/I3≤3·无 evidence_ref）→解析落卷；
    spawn/解析失败=**门降级 WARN（非 fail）**。卷在（entries 有效）→present 直过。"""
    fp = run_dir / "subjective-score.json"
    if fp.is_file():
        try:
            doc = _json.loads(fp.read_text(encoding="utf-8"))
            if isinstance(doc, dict) and doc.get("entries"):
                return {"ok": True, "state": "present"}
        except Exception:
            pass
    prompt = _JUDGE_I_PROMPT % (run_id, run_dir)
    try:
        r = _spawn_seat("cos", run_dir, run_id, timeout_s=int(
            os.environ.get("FADE_JUDGE_TIMEOUT_S", "600")))
        sheet = _extract_json(r["out"]) if r.get("rc") == 0 else None
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "state": "degraded-warn",
                "reason": f"判卷 spawn 异常（{type(e).__name__}: {e}）→ WARN 降级"}
    crit = (sheet or {}).get("criterion") if isinstance(sheet, dict) else None
    _caps = {"I1": 4.0, "I2": 3.0, "I3": 3.0}
    entries = []
    for c in crit or []:
        if not isinstance(c, dict):
            continue
        _id = str(c.get("id") or "")
        if _id not in _caps:
            continue
        try:
            _sc = float(c.get("score"))
        except (TypeError, ValueError):
            continue
        _rat = str(c.get("rationale") or "").strip()
        if not _rat:
            continue
        entries.append({"criterion": _id, "score": min(max(_sc, 0), _caps[_id]), "rationale": _rat})
    if not entries:
        return {"ok": False, "state": "degraded-warn",
                "reason": "判卷 spawn 无有效 criterion（WARN 降级·非 fail）"}
    import datetime as _dt
    fp.write_text(_json.dumps({
        "score_version": "1.0.0", "run_id": run_id, "entries": entries,
        "judge_faces": {"fallback": "close-stage8_inline"},
        "check_time": _dt.datetime.now(_dt.timezone.utc).isoformat(),
    }, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
    return {"ok": True, "state": "spawned", "entries": len(entries)}


def _check_patrol_plan(run_dir: Path, sheet: dict) -> dict:
    """v8 item11（close 侧·CTO 字段底线）：读 patrol log 重数拍频对表计划 {who,cadence,window}——
    缺 plan.patrol_plan 或 patrol log=fail-closed；拍频偏差>1min=不一致。"""
    import re as _re
    plan_p = run_dir / "plan.json"
    declared = None
    try:
        plan_doc = _json.loads(plan_p.read_text(encoding="utf-8"))
        declared = plan_doc.get("patrol_plan")
    except Exception:
        declared = None
    # 两形漂移双修（CTO 令 2026-11-25）：旧形 {who,cadence,window} 照过；新形 cadence_layers
    # 无顶层 cadence → 取 cadence_layers.duty_patrol.cadence 兜底（H 的 bod 层归 judge 面·此处对表为 duty）。
    if isinstance(declared, dict) and not declared.get("cadence"):
        _layers = declared.get("cadence_layers")
        if isinstance(_layers, dict):
            for _k in ("duty_patrol", "bod_patrol"):
                _lv = _layers.get(_k)
                if isinstance(_lv, dict) and _lv.get("cadence"):
                    declared = {**declared, "cadence": _lv["cadence"]}
                    break
    if not isinstance(declared, dict) or not all(declared.get(k) for k in ("who", "cadence", "window")):
        return {"ok": False,
                "reason": "plan.patrol_plan 缺/不齐（{who,cadence|cadence_layers,window}·fail-closed）"}
    log = Path(os.environ.get("FADE_PATROL_LOG") or (run_dir / "patrol-log.jsonl"))
    if not log.is_file():
        # BOD 裁准（CTO 令 2026-11-25）：patrol-log 无产出机制=设计缺口 → 门降级 WARN 非 fail·留痕不静默
        _w = {"ok": True, "degraded": True,
              "reason": "patrol-log 无产出机制（设计缺口）·门降级留痕（WARN·非施工失败）"}
        sheet["patrol_check"] = _w
        print("[close][WARN] patrol-log 缺（设计缺口·门降级留痕·BOD 裁准）：" + str(log),
              file=sys.stderr)
        return _w
    ts: list = []
    for line in log.read_text(encoding="utf-8").splitlines():
        try:
            rec = _json.loads(line)
        except Exception:
            continue
        v = rec.get("ts") or rec.get("time")
        if isinstance(v, str):
            ts.append(v)
    ticks = len(ts)
    measured = None
    if ticks >= 2:
        try:
            from datetime import datetime as _dtm
            parsed = sorted(_dtm.fromisoformat(x.replace("Z", "+00:00")) for x in ts)
            gaps = [(b - a).total_seconds() / 60 for a, b in zip(parsed, parsed[1:])]
            gaps.sort()
            measured = round(gaps[len(gaps) // 2], 1)
        except Exception:
            measured = None
    m = _re.match(r"^(\d+)\s*m$", str(declared.get("cadence")))
    declared_min = float(m.group(1)) if m else None
    ok = (declared_min is not None and measured is not None and abs(measured - declared_min) <= 1.0)
    res = {"ok": bool(ok), "declared": declared, "ticks": ticks,
           "measured_median_min": measured,
           "reason": "对表一致" if ok else
           (f"拍频对表败：声明={declared.get('cadence')!r} 实测中位={measured}min ticks={ticks}" if measured is not None
            else "patrol log 有效拍<2（不可重数）")}
    sheet["patrol_check"] = res
    return res


def _check_joint_review(run_dir: Path) -> dict:
    """CFO 2026-12-02 (dp018 item#7): close 两段式——本轮 joint 未生成即 partial 禁发.

    判据（COS 定）: joint-review.json 存在 且 opinions_in == 7。
    absent / 不可解析 / opinions_in<7 → ok=False（close 记 partial·chain 不发 notify_done）。
    """
    p = run_dir / "joint-review.json"
    if not p.is_file():
        return {"ok": False, "reason": "joint-review.json absent", "opinions_in": None}
    try:
        d = _json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "reason": "joint-review.json unparsable: %s" % (type(e).__name__,),
                "opinions_in": None}
    if not isinstance(d, dict):
        return {"ok": False, "reason": "joint-review.json not an object", "opinions_in": None}
    ops = d.get("opinions_in")
    if isinstance(ops, list):
        n = len(ops)
    elif isinstance(ops, int):
        n = ops
    else:
        n = None
    if n != 7:
        return {"ok": False, "reason": "opinions_in=%r != 7" % (n,), "opinions_in": n}
    return {"ok": True, "reason": None, "opinions_in": n}


def _derive_run_state_source(run_dir: Path, sheet: dict) -> str:
    """CTO 2026-12-06 13:39 裁：run_state_source 接源——从 score.json 的 run_state 派生面赋值。
    值域照 close_cli 断言 ∈{manifest,pending}（单值源强制）：score 面 run_state 与 close 面一致
    →manifest；缺失（score 未及/写序未达）→pending（合法序·write-order 承认面）；异面→pending。"""
    try:
        fp = run_dir / "score.json"
        if fp.is_file():
            doc = _json.loads(fp.read_text(encoding="utf-8"))
            root = (doc.get("score") or doc) if isinstance(doc, dict) else {}
            rs = str((root or {}).get("run_state") or "") if isinstance(root, dict) else ""
            cur = str(sheet.get("run_state") or "")
            if rs and rs == cur:
                return "manifest"
    except Exception:  # noqa: BLE001 — 派生面零阻断（缺=pending 合法序）
        pass
    return "pending"


def _apply_run_state_authority(sheet: dict, out: dict, seven: dict) -> dict:
    """v8 run_state 权威化（SDE 定谳·CTO 令 2026-11-25）：六旗语义=TC 判非席自判——
    seven_seats.ok（含 degraded）→ **覆盖席输出为 succeeded**；ok=False→partial（真缺场景·chain 停）。"""
    if seven.get("ok"):
        sheet["run_state"] = "succeeded"
        out["run_state_authority"] = "tc_override_ok"
    elif os.environ.get("FADE_CLOSE_SEVEN_SEATS", "1") != "0":
        sheet["run_state"] = "partial"
        out["seven_seats_partial"] = True
    return sheet


def _runid_origin(run_id: str) -> str:
    """R10-COS-01（CEO 批讫 19:51:38）：run_id 形→来源分类（号类型贯通）。"""
    import re as _re
    rid = run_id or ""
    m = _re.search(r"-resume(\d*)-", rid)
    if m:
        return "resume" + (m.group(1) or "")
    for k in ("loop", "ignite", "official"):
        if f"-{k}-" in rid:
            return k
    return "bare"


def _build_opinion_dispositions(run_dir: Path, ops: list, consumed_ids: dict) -> list:
    """DP-033 cho-1（CEO 批 2026-11-23T22:21:43）：意见逐条处置表，堵 FUSE 静默丢弃。
    优先级：run_dir/opinion_dispositions.json 覆盖 > charter 收录(consumed) > 默认 deferred。
    """
    override = {}
    o_path = run_dir / "opinion_dispositions.json"
    if o_path.is_file():
        try:
            doc = _json.loads(o_path.read_text(encoding="utf-8"))
            for d in (doc.get("dispositions") or []):
                if isinstance(d, dict) and d.get("opinion_id"):
                    override[str(d["opinion_id"])] = d
        except Exception:
            pass
    rows = []
    for o in ops:
        oid = str(o.get("opinion_id") or "")
        seat = str(o.get("seat") or "")
        row = {"opinion_id": oid, "seat": seat}
        if oid and oid in consumed_ids:
            it = consumed_ids[oid]
            row.update({"state": "consumed",
                        "owner_seat": str(it.get("owner_seat") or seat),
                        "reason": "charter 收录·item=" + oid,
                        "evidence_ref": str(it.get("__evidence__") or "")})
        elif oid and oid in override:
            d = override[oid]
            row.update({"state": str(d.get("state") or "deferred"),
                        "owner_seat": str(d.get("owner_seat") or seat),
                        "reason": str(d.get("reason") or ""),
                        "evidence_ref": str(d.get("evidence_ref") or "opinion_dispositions.json")})
        else:
            row.update({"state": "deferred",
                        "owner_seat": seat,
                        "reason": "未入本轮 charter（候补件·五字段缺口面见 charter-hook 回退记录）",
                        "evidence_ref": "opinions.json"})
        rows.append(row)
    return rows


def _build_close_fields(run_dir: Path, run_id: str) -> dict:
    """R10-COS-01/CHO-02 + DP-033 cho-1：runid_origin/charter_ref + 意见消化率 + 逐条处置表。"""
    import glob as _glob
    origin = _runid_origin(run_id)
    charters = sorted(_glob.glob(str(run_dir / "charter-*.json")))
    charter_ref = charters[-1] if charters else None
    opinions_in = 0
    titles: list = []
    ops: list = []
    p = run_dir / "opinions.json"
    if p.is_file():
        try:
            doc = _json.loads(p.read_text(encoding="utf-8"))
            ops = [o for o in (doc.get("opinions") or []) if isinstance(o, dict)]
            opinions_in = len(ops)
            titles = [str(o.get("title") or "")[:40] for o in ops]
        except Exception:
            pass
    consumed_ids: dict = {}
    items_total = 0
    if charter_ref:
        try:
            ch = _json.loads(Path(charter_ref).read_text(encoding="utf-8"))
            items = [i for i in (ch.get("items") or []) if isinstance(i, dict)]
            items_total = len(items)
            for idx, it in enumerate(items):
                oid = str(it.get("opinion_id") or "")
                if oid:
                    consumed_ids[oid] = {
                        "owner_seat": it.get("owner_seat"),
                        "__evidence__": "%s#items[%d]" % (Path(charter_ref).name, idx),
                    }
        except Exception:
            pass
    dispositions: list = []
    if ops and any(o.get("opinion_id") for o in ops):
        dispositions = _build_opinion_dispositions(run_dir, ops, consumed_ids)
        items_consumed = sum(1 for r in dispositions if r.get("state") == "consumed")
    else:
        items_consumed = items_total
    digest_rate = round(items_consumed / opinions_in, 3) if opinions_in else None
    res = {"runid_origin": origin, "charter_ref": charter_ref,
           "opinions_in": opinions_in, "items_consumed": items_consumed,
           "digest_rate": digest_rate}
    if dispositions:
        res["opinion_dispositions"] = dispositions
    if opinions_in and items_consumed < opinions_in:
        res["undigested_note"] = ("未消化意见见 opinions.json：" +
                                  "; ".join(t for t in titles[items_consumed:items_consumed + 5] if t))
    return res


def _build_cost_settlement(run_dir: Path, out: dict) -> dict:
    """DP-018 item7：从 run_dir/cost-log.jsonl 汇可结算读数（CFO 口径·delta null 强制 unavailable_reason）。"""
    import datetime as _dt
    stages: list = []
    p = run_dir / _COST_LOG_NAME
    if p.is_file():
        for line in p.read_text(encoding="utf-8").splitlines():
            try:
                rec = _json.loads(line)
            except Exception:
                continue
            delta = rec.get("delta_cny")
            stages.append({
                "stage": rec.get("stage"),
                "duration_s": rec.get("duration_s"),
                "seats": rec.get("seats"),
                "delta_cny": delta,
                "status": "settled" if delta is not None else "unavailable",
            })
    total_duration = round(sum((s.get("duration_s") or 0) for s in stages), 1) if stages else 0.0
    deltas = [s["delta_cny"] for s in stages if s.get("delta_cny") is not None]
    total_delta = round(sum(deltas), 4) if deltas else None
    null_n = sum(1 for s in stages if s.get("delta_cny") is None)
    unavailable_reason = None
    if total_delta is None or null_n:
        unavailable_reason = (f"delta_cny unavailable for {null_n}/{len(stages)} stage(s): "
                              "balance probe missing (DEEPSEEK_API_KEY/env face) — token level not projected by dsh")
    # DP-040-03 T3: guard_hits 四键语义分立（旧件无 "guard" 字段时从 reason 解析·向后兼容）
    _cg = out.get("cost_guard") or {}
    _reason = str(_cg.get("reason") or "")
    _which = _cg.get("guard") or ("c" if "(CFO guard c)" in _reason
                                  else ("b" if "(CFO guard b)" in _reason else ""))
    guard_hits = {
        "a": int(bool(out.get("cost_guard_warning"))),                  # (a) round-cap warning
        "b": int(bool(_cg.get("paused") and _which == "b")),            # (b) total-cap gate
        "c": int(bool(_cg.get("paused") and _which == "c")),            # (c) balance-floor gate
        "d": int(bool(out.get("cost_guard_warning_balance"))),          # (d) readout degraded/null-escalate
    }
    return {
        "stages": stages,
        "total_duration_s": total_duration,
        "total_delta_cny": total_delta,
        "unavailable_reason": unavailable_reason,
        "guard_hits": guard_hits,
        "transcript_readout": {
            "channel": "cfo-token-meter.py",
            "query": "--from <run_start_iso> --to <run_end_iso> [--runid <run_id>]",
            "status": "deferred",
            "note": ("session-level transcript readout is machine-local face only; "
                     "cash face = platform balance deduction, not substitutable"),
        },
        "settled_by": "CFO",
        "settled_at": _dt.datetime.now(_dt.timezone.utc).isoformat(),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run-dir", required=True)
    ap.add_argument("--run-id", required=True)
    ap.add_argument("--from-week", default="")
    ap.add_argument("--to-week", default="")
    ap.add_argument("--spawn-timeout", type=int, default=900)
    args = ap.parse_args()
    rc, out = run(args)
    print(_json.dumps(out, ensure_ascii=False, indent=1))
    sys.exit(rc)


if __name__ == "__main__":
    main()
