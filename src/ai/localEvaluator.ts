import { CreateMLCEngine, type MLCEngine } from "@mlc-ai/web-llm";

export const MEDPATH_MODEL = "Qwen3.5-0.8B-q4f16_1-MLC";
export const MEDPATH_MODEL_FALLBACK = "Qwen3.5-0.8B-q4f32_1-MLC";
export type EntryType = "reflection" | "personal_statement" | "activity";

export type Evaluation = {
  id: string;
  entryType: EntryType;
  entryId: string;
  evaluatedText: string;
  score: number;
  letterGrade: string;
  categories: { name: string; score: number; feedback: string }[];
  strengths: string[];
  improvements: string[];
  recommendations: string[];
  followUpQuestions: string[];
  createdAt: string;
  durationMs: number;
};

const RUBRICS: Record<EntryType, { name: string; weight: number; guidance?: string }[]> = {
  reflection: [
    { name: "Prompt relevance", weight: 20, guidance: "Answers the reflection prompt directly." },
    { name: "Specificity and detail", weight: 20, guidance: "Uses concrete actions, observations, and details." },
    { name: "Personal insight", weight: 25, guidance: "Explains the student’s thoughts and the meaning of the experience." },
    { name: "Growth and learning", weight: 20, guidance: "Shows what changed, was learned, or will happen next." },
    { name: "Communication", weight: 15, guidance: "Communicates clearly and naturally in a coherent sequence." },
  ],
  personal_statement: [
    { name: "Clear and personal motivation for medicine", weight: 25, guidance: "Does the essay answer why the applicant wants to become a physician, with a convincing personal rationale rather than a generic desire to help? Do experiences meaningfully support that rationale?" },
    { name: "Applicant-centered narrative and coherence", weight: 20, guidance: "Does the essay maintain the applicant as its central subject, even when describing patients, family, mentors, or other people? Do the experiences build a coherent throughline rather than read like a résumé or list?" },
    { name: "Specificity and individual perspective", weight: 20, guidance: "Are concrete, truthful details and the applicant's own observations, choices, and perspective used to make the story distinctive? Could this essay plausibly belong to this applicant rather than almost anyone?" },
    { name: "Reflection, depth, and readiness to grow", weight: 25, guidance: "Does the applicant explain how experiences changed their understanding, values, or goals? Does the essay reveal qualities relevant to compassionate, thoughtful medicine through evidence and nuanced reflection, not just labels?" },
    { name: "Authentic and effective communication", weight: 10, guidance: "Is the writing clear, engaging, and natural? Does the style serve the story without sounding inflated, overly polished, clichéd, or performative?" },
  ],
  activity: [
    { name: "Clarity and organization", weight: 20, guidance: "Clearly explains the role, responsibilities, and sequence of work." },
    { name: "Specificity and detail", weight: 20, guidance: "Uses concrete, truthful actions and details instead of broad claims." },
    { name: "Contribution and impact", weight: 20, guidance: "Identifies the student’s actions and supported effects on others or the team." },
    { name: "Reflection and personal growth", weight: 25, guidance: "Explains learning, perspective, or growth tied to the activity." },
    { name: "Writing quality", weight: 15, guidance: "Uses concise, clear, professional language for an activity entry." },
  ],
};

let engine: MLCEngine | null = null;
let loading: Promise<MLCEngine> | null = null;

export function checkLocalAICompatibility() {
  const gpu = typeof navigator !== "undefined" ? (navigator as any).gpu : undefined;
  return {
    supported: Boolean(gpu),
    reason: gpu ? "" : "This browser or device does not currently expose WebGPU. Try an updated version of Chrome or Edge on a compatible computer.",
  };
}

export async function initializeLocalAI(onProgress?: (text: string) => void) {
  if (engine) return engine;
  if (loading) return loading;
  const capability = checkLocalAICompatibility();
  if (!capability.supported) throw new Error(capability.reason);
  const adapter = await (navigator as any).gpu.requestAdapter();
  if (!adapter) throw new Error("No compatible WebGPU adapter was found.");
  const modelId = adapter.features?.has("shader-f16") ? MEDPATH_MODEL : MEDPATH_MODEL_FALLBACK;
  onProgress?.(`Preparing ${modelId}. The first download is approximately 1.6 GB and will be cached by your browser.`);
  loading = CreateMLCEngine(modelId, {
    context_window_size: 4096,
    initProgressCallback: (report) => {
      // WebLLM reports "Finish loading on WebGPU" when model initialization
      // has completed. Keep this visible as progress while the promise settles.
      onProgress?.(report.text || 'Initializing local model on WebGPU…');
    },
  });
  try {
    engine = await loading;
    return engine;
  } finally {
    loading = null;
  }
}

function normalizeCategoryName(value: unknown) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function categoryFeedback(value: any) {
  const feedback = value?.feedback ?? value?.comment ?? value?.rationale ?? value?.evidence ?? value?.notes;
  return typeof feedback === "string" ? feedback.trim() : "";
}
function letterGrade(score: number) {
  if (score >= 93) return "A";
  if (score >= 90) return "A-";
  if (score >= 87) return "B+";
  if (score >= 83) return "B";
  if (score >= 80) return "B-";
  if (score >= 77) return "C+";
  if (score >= 73) return "C";
  if (score >= 70) return "C-";
  if (score >= 60) return "D";
  return "F";
}

export async function evaluateEntry(
  entryType: EntryType,
  text: string,
  entryId: string,
  onProgress?: (text: string) => void,
): Promise<Evaluation> {
  if (!text.trim()) throw new Error("Add a response before requesting an evaluation.");
  const model = await initializeLocalAI(onProgress);
  const rubric = RUBRICS[entryType];
  const system = [
    "You are MEDPATH, an encouraging and rigorous premedical writing coach. Judge only evidence in the response; never invent experiences or reward length, prestige, jargon, drama, or adversity. Do not penalize limited clinical exposure. Give concise, specific developmental feedback, not an admissions prediction.",
    entryType === "personal_statement"
      ? "For personal statements, assess a convincing personal reason for practicing medicine, a coherent applicant-centered narrative, truthful details and individual perspective, meaningful reflection, and authentic clear writing. Do not demand a formula, prestige, extensive exposure, or hardship."
      : "For reflections and activities, assess the supplied categories using concrete actions, contribution, insight, learning, and clear communication appropriate to the entry.",
    "Return only compact JSON with this shape: {\"categories\":[{\"name\":\"exact category name\",\"score\":0,\"feedback\":\"reason and next step, max 18 words\"}],\"strengths\":[\"specific, max 10 words\"],\"improvements\":[\"specific, max 10 words\"],\"recommendations\":[\"actionable, max 14 words\"],\"followUpQuestions\":[\"one useful question, max 12 words\"]}. Score all five categories 0–100 and use exact names. Return exactly five categories in the same order as the rubric. Include one strength, up to two improvements, one recommendation, and one question. For every category, explain the score with a response detail or missing detail, then give one concrete next step. Make comments distinct. Never omit feedback or invent evidence.",
  ].join("\n");
  const prompt = [
    `ENTRY TYPE: ${entryType}`,
    `RUBRIC: ${rubric.map(({ name, weight, guidance }) => `${name} (${weight}%): ${guidance || "Use response evidence."}`).join("; ")}`,
    "STUDENT RESPONSE:",
    text,
  ].join("\n");
  const generationStartedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  // Qwen3.5 works most reliably in WebLLM's streaming path. Accumulate
  // every content delta so the parser receives the complete final answer.
  const stream = await model.chat.completions.create({
    stream: true,
    messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    temperature: 0,
    max_tokens: 700,
    extra_body: { enable_thinking: false },
  });
  let raw = "";
  for await (const chunk of stream as AsyncIterable<any>) {
    const delta = chunk.choices?.[0]?.delta?.content;
    if (typeof delta === "string") raw += delta;
  }
  if (!raw.trim()) throw new Error("Qwen returned no evaluation text. Please try again.");

  // Remove any reasoning tags or Markdown fences, then extract the first
  // balanced JSON object rather than slicing from the first to last brace.
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "").trim();
  const jsonStart = cleaned.indexOf("{");
  let jsonEnd = -1;
  if (jsonStart >= 0) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = jsonStart; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else {
        if (ch === '"') inString = true;
        else if (ch === "{") depth++;
        else if (ch === "}" && --depth === 0) { jsonEnd = i; break; }
      }
    }
  }
  if (jsonStart < 0 || jsonEnd < jsonStart) {
    throw new Error("Qwen did not return a JSON object. Output preview: " + cleaned.slice(0, 220));
  }
  let parsed: any;
  try {
    parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
  } catch {
    throw new Error("Qwen's JSON was malformed or cut off. Output ending: " + cleaned.slice(-220));
  }
  const returnedCategories = Array.isArray(parsed.categories) ? parsed.categories : [];
  const categories = rubric.map((item, index) => {
    const expectedName = normalizeCategoryName(item.name);
    const found = returnedCategories.find((category: any) => normalizeCategoryName(category.name) === expectedName)
      || (returnedCategories.length === rubric.length ? returnedCategories[index] : undefined);
    const feedback = categoryFeedback(found);
    if (!feedback) {
      throw new Error("The coach omitted direct feedback for " + item.name + ". Please try again.");
    }
    return { name: item.name, score: Math.max(0, Math.min(100, Number(found?.score) || 0)), feedback };
  });
  const score = Math.round(categories.reduce((sum, c, i) => sum + c.score * rubric[i].weight / 100, 0));
  const durationMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - generationStartedAt);
  const evaluation: Evaluation = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    entryType, entryId, evaluatedText: text, score, letterGrade: letterGrade(score),
    categories,
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [],
    createdAt: new Date().toISOString(), durationMs,
  };
  saveEvaluation(evaluation);
  return evaluation;
}

const HISTORY_KEY = "medpath.local-ai.evaluation-history.v1";
export function getEvaluationHistory(): Evaluation[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
}
function saveEvaluation(evaluation: Evaluation) {
  if (typeof localStorage === "undefined") return;
  const history = getEvaluationHistory();
  history.unshift(evaluation);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100)));
}
