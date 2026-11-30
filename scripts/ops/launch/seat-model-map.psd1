# 席→模型档位映射表（CEO 令 2026-11-27 16:11·席位模型分工落地）
# 用途：launch-seat.ps1 / launch-m-cos.ps1 按席查本表取 --model 档位（别名非字面模型名）
# 目标机：本机（M 面本地）
# 触发方式：启动器运行时读取（sync.ps1 单向维护部署位）
# 真源位：TriCompany/scripts/ops/launch/seat-model-map.psd1
#
# 改分工=只改本表·不动启动器脚本。
# 档位=别名（settings.json 集中映射·--model 跟别名走）：opus=glm-5.4｜sonnet=glm-5.3-flash
#   · 必用 glm-5.4：m-cos、m-cto、m-cpo、m-coo → opus（CEO 2026-11-29 21:24 令：三席回 opus 落表固化·coo 11-28 自裁 sonnet 随之撤销）
#   · m-cao → sonnet（CEO 2026-11-29 20:44 令降 flash·21:24 固化令未含 cao·维持）
#   · 其余全席（fsd、ste、pm、rdt、sde、cho、cfo、cmo、cso）→ sonnet=glm-5.3-flash（CEO 2026-11-29 20:44 令）
# 表里没有的席=Default 档（sonnet）

# ── DS 轨临时窗（COS 域裁 2026-11-30 10:04·GLM 周窗 73% 节流·18:00 后回切本表常态）──
#   九席→deepseek-flash（DS 轨模型串·RDT 历史跑通实证）：fsd/cho/cao/cpo/cmo/cso/rdt/pm/ste
#   留 GLM：cos/cto/coo（DP-007/008 收口四席+sde）·sde=sonnet（13:55 真收口前不切）·cfo=sonnet（监控）
@{
    Default = 'sonnet'
    Seats   = @{
        'm-cos' = 'opus'
        'm-cto' = 'opus'
        'm-cpo' = 'deepseek-flash'
        'm-coo' = 'opus'
        'm-cao' = 'deepseek-flash'
        'm-fsd' = 'deepseek-flash'
        'm-ste' = 'deepseek-flash'
        'm-pm'  = 'deepseek-flash'
        'm-rdt' = 'deepseek-flash'
        'm-sde' = 'sonnet'
        'm-cho' = 'deepseek-flash'
        'm-cfo' = 'sonnet'
        'm-cmo' = 'deepseek-flash'
        'm-cso' = 'deepseek-flash'
    }
}
