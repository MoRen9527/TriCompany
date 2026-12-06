# 本机席 clear 拉新 runbook（试点五席实锚·2026-12-06）

- sourceOfTruth: 本件（docs/execution/deployment-runbooks/local-seat-clear.md）
- syncMode: write-time
- 适用面: 本机（Windows dev 机）常驻席 clear/拉新（试点五席 m-fsd/m-ste/m-rdt/m-cmo/m-cso 实锚）

## 执行单（正形·五步）

1. **cmdline 取原形**：`Get-CimInstance Win32_Process | ? {$_.CommandLine -match "--resume <席名> "}`——verbatim 照抄（--agent/--model/--append-system-prompt-file 全保）
2. **env 重建**（拉起 shell 内·Start-Process 继承）：
   ```powershell
   $env:CLAUDE_CODE_CHILD_SESSION=$null   # 清遗传（复活名址缺口族）
   $env:FORCE_SESSION_PERSISTENCE='1'
   ```
3. **kill 旧→Hidden 拉新**：
   ```powershell
   Stop-Process -Id <pid> -Force -Confirm:$false; Start-Sleep 2
   Start-Process <claude.exe> -ArgumentList '<原 cmdline verbatim>' `
     -WorkingDirectory 'D:\Code\ai\TriMetaverse' -WindowStyle Hidden
   ```
   - **-WindowStyle Hidden=正形**（席=管道面交互·SendMessage 可达实证；免终端窗依赖）
4. **★窗态核验步（空壳窗防·CEO 观测案 2026-12-06）**：kill 旧进程后核其宿主终端壳——
   - **残留形态实锚**：12-04 批席宿主=`powershell.exe` 壳（keeper 形：壳先起→内跑 claude）——claude 死=**壳留=空壳窗**（rdt 案：WindowsTerminal 标签壳 34984 残留·COS 手关）
   - 核法：`Get-CimInstance Win32_Process -Filter "Name='pwsh.exe' or Name='powershell.exe'"`——同批代壳（CreationDate 早于席批）·**关前核其子树零活 claude**（有活子=别席宿主勿关）
   - 或：新会话若须可视窗=让新会话落原窗（respawn 形·非本 runbook 面）
5. **回读三件（毕闸）**：①transcript 尾 model 字段（`~/.claude/projects/D--Code-ai-TriMetaverse/<新>.jsonl`）②真答探针非 400（SendMessage 一句·回「通」）③cwd 投影（transcript 落 D--Code-ai-TriMetaverse 项目目录=对）

## 坑三条（试点实锚）

1. **空壳窗**：pwsh 壳宿主形 claude 死不随关——窗态核验步必走（CEO 观测案）
2. **同席名双进程**：值守窗≠命名席（拉新前核窗性质·duty-cos 案）——本机席=命名席直进程面无此坑
3. **遗传 env**：CLAUDE_CODE_CHILD_SESSION=1 不清=复活名址缺口（启动前必清）

## 回读样板（2026-12-06 五席实锚）

| 席 | 新 pid | model | 真答 |
|---|---|---|---|
| m-fsd | 29332 | glm-5.3-flash×3 | 「通」 |
| m-ste/m-rdt/m-cmo/m-cso | 52592/49280/32764/33764 | glm-5.3-flash | 「通」×4 |
