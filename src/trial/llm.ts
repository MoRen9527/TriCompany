// ── 体验课 AI 通道（T1·GLM 单挂薄 client——DS 零备援照 CFO 纪律：保命池不给外部流量烧·顶即停无 fallback）──
// provider usage 为准（本地零估算·§四计量口径）：prompt+completion 双计·cacheR/cacheC 分列不折现金。
// 通道值面 env 化（TRIAL_LLM_ENDPOINT/TRIAL_LLM_MODEL/TRIAL_LLM_API_KEY·值面零硬编码零打印 D-46）——部署面 SDE 配键。

export interface TrialChatUsage {
  prompt_tokens: number;
  completion_tokens: number;
  cache_r_tokens: number;
  cache_c_tokens: number;
}

export interface TrialChatResult {
  ok: boolean;
  content: string;
  usage: TrialChatUsage | null;   // provider 未回 usage=null（记账零行·宁缺勿假——假 usage=对表锚破）
  model: string;
  error?: string;
}

/** 缺省端点=bigmodel 正门（openai 兼容 chat/completions·env TRIAL_LLM_ENDPOINT 恒覆盖——部署面可指代理形）。 */
export const TRIAL_LLM_ENDPOINT_DEFAULT = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
/** 缺省模型（glm-5.3 现役部署形·env TRIAL_LLM_MODEL 恒覆盖）。 */
export const TRIAL_LLM_MODEL_DEFAULT = 'glm-5.3';

/** 教学系统提示语占位（§1458 产品面·关卡式教学阶梯提示——文案位候 CPO 定稿·占位=保守教学语零承诺）。 */
export const TRIAL_SYSTEM_PROMPT_DEFAULT =
  '你是「AI 学院」体验课助教（品牌文案位候定稿）。用轻松游戏化的方式引导访客学习一个 AI 小概念：'
  + '每轮回复 ≤200 字，给出一个小知识点+一个互动问题。不承诺收益，不使用「稳赚」「必赢」类词（白皮书纪律），不收集个人身份信息。';

export interface TrialLlmDeps {
  endpoint?: string;   // 缺省 env TRIAL_LLM_ENDPOINT ?? 正门
  model?: string;      // 缺省 env TRIAL_LLM_MODEL ?? glm-5.3
  apiKey?: string;     // 缺省 env TRIAL_LLM_API_KEY（值面零打印·零硬编码）
  fetchFn?: typeof fetch;
  systemPrompt?: string;
}

/** 单轮 chat（游戏式教学单聊问答·CPO ②关卡节奏=前端面控制节拍·通道只管单发）。 */
export async function trialChat(deps: TrialLlmDeps, userMessage: string): Promise<TrialChatResult> {
  const endpoint = deps.endpoint ?? process.env.TRIAL_LLM_ENDPOINT ?? TRIAL_LLM_ENDPOINT_DEFAULT;
  const model = deps.model ?? process.env.TRIAL_LLM_MODEL ?? TRIAL_LLM_MODEL_DEFAULT;
  const apiKey = deps.apiKey ?? process.env.TRIAL_LLM_API_KEY ?? '';
  const doFetch = deps.fetchFn ?? fetch;
  if (!apiKey) return { ok: false, content: '', usage: null, model, error: 'llm_key_absent（TRIAL_LLM_API_KEY 未配·部署面补键后通道通）' };
  try {
    const resp = await doFetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,   // 值面进头零打印（D-46）
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: deps.systemPrompt ?? TRIAL_SYSTEM_PROMPT_DEFAULT },
          { role: 'user', content: userMessage },
        ],
      }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { ok: false, content: '', usage: null, model, error: `llm_http_${resp.status}:${text.slice(0, 120)}` };
    }
    const doc = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number } };
    };
    const content = doc.choices?.[0]?.message?.content ?? '';
    const u = doc.usage;
    // cache 分列双读兼容：openai details 形优先·顶层直读兜底——真实 GLM wire 缓存字段名候真通道 smoke 勘定（部署面对表随勘）
    const uu = u as Record<string, unknown> | undefined;
    const usage: TrialChatUsage | null = u
      ? {
          prompt_tokens: Number(u.prompt_tokens ?? 0),
          completion_tokens: Number(u.completion_tokens ?? 0),
          cache_r_tokens: Number(u.prompt_tokens_details?.cached_tokens ?? uu?.cache_r_tokens ?? 0),   // cacheR 分列（不折现金）
          cache_c_tokens: Number(u.completion_tokens_details?.reasoning_tokens ?? uu?.cache_c_tokens ?? 0),
        }
      : null;
    return { ok: true, content, usage, model };
  } catch (e) {
    return { ok: false, content: '', usage: null, model, error: `llm_unreachable:${e instanceof Error ? e.name : 'Error'}` };
  }
}
