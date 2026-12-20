import { CreateMLCEngine, type MLCEngine } from "@mlc-ai/web-llm";

export const MEDPATH_MODEL = "Qwen3.5-2B-q4f16_1-MLC";
export const MEDPATH_MODEL_FALLBACK = "Qwen3.5-2B-q4f32_1-MLC";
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
    { name: "Prompt relevance", weight: 20 },
    { name: "Specificity and detail", weight: 20 },
    { name: "Personal insight", weight: 25 },
    { name: "Growth and learning", weight: 20 },
    { name: "Communication", weight: 15 },
  ],
  personal_statement: [
    { name: "Clear and personal motivation for medicine", weight: 25, guidance: "Does the essay answer why the applicant wants to become a physician, with a convincing personal rationale rather than a generic desire to help? Do experiences meaningfully support that rationale?" },
    { name: "Applicant-centered narrative and coherence", weight: 20, guidance: "Does the essay maintain the applicant as its central subject, even when describing patients, family, mentors, or other people? Do the experiences build a coherent throughline rather than read like a résumé or list?" },
    { name: "Specificity and individual perspective", weight: 20, guidance: "Are concrete, truthful details and the applicant's own observations, choices, and perspective used to make the story distinctive? Could this essay plausibly belong to this applicant rather than almost anyone?" },
    { name: "Reflection, depth, and readiness to grow", weight: 25, guidance: "Does the applicant explain how experiences changed their understanding, values, or goals? Does the essay reveal qualities relevant to compassionate, thoughtful medicine through evidence and nuanced reflection, not just labels?" },
    { name: "Authentic and effective communication", weight: 10, guidance: "Is the writing clear, engaging, and natural? Does the style serve the story without sounding inflated, overly polished, clichéd, or performative?" },
  ],
  activity: [
    { name: "Clarity and organization", weight: 20 },
    { name: "Specificity and detail", weight: 20 },
    { name: "Contribution and impact", weight: 20 },
    { name: "Reflection and personal growth", weight: 25 },
    { name: "Writing quality", weight: 15 },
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
  onProgress?.(`Preparing ${modelId}. The first download is approximately 1 GB and will be cached by your browser.`);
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
  const system = `You are MEDPATH, a rigorous but encouraging premedical writing coach. Evaluate only the writing and evidence provided. Never invent experiences, motivations, impact, or achievements. Do not reward length, prestige, jargon, dramatic language, adversity, or keyword stuffing. Do not penalize applicants for lacking prestigious or extensive clinical experiences. Be constructive, specific, and concise. This is developmental writing feedback, not an admissions prediction.

${entryType === 'personal_statement' ? `For a personal statement, assess: (1) a clear, personal reason for wanting to practice medicine—not merely “I want to help people”; (2) an applicant-centered, coherent narrative rather than a résumé list; (3) truthful concrete details and the applicant's own perspective; (4) meaningful reflection showing how thinking developed and readiness to grow; (5) authentic, effective communication. Keep the applicant central when describing others. Reward demonstrated qualities, not labels. Do not require prestigious experiences, extensive clinical exposure, dramatic hardship, or a formulaic structure.` : `For reflections and activities, apply only the supplied rubric. Reward specific actions, evidence, personal insight, learning, and clear communication appropriate to the entry type.`}

Return ONLY valid JSON:
{"categories":[{"name":"exact rubric category","score":0,"feedback":"one concise evidence-based sentence"}],"strengths":["..."],"improvements":["..."],"recommendations":["..."],"followUpQuestions":["..."],"rationale":"one brief sentence"}
Score every supplied category from 0–100. Use exact category names. Keep at most 2 strengths, 2 improvements, 2 recommendations, and 2 follow-up questions. Avoid repeating points. Missing evidence must be identified, never fabricated.`;
  const prompt = `ENTRY TYPE: ${entryType}\nRUBRIC (category, weight, and evaluation guidance): ${JSON.stringify(rubric)}\nSTUDENT RESPONSE:\n${text}`;
  const generationStartedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const result = await model.chat.completions.create({
    messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 500,
    // Avoid WebLLM's JSON grammar matcher: it currently fails for this
    // Qwen3.5 model/runtime combination before generation begins.
  });
  const raw = result.choices?.[0]?.message?.content;
  if (!raw) throw new Error("The local model returned an empty evaluation. Please try again.");

  // The prompt requests JSON, but some models may wrap it in Markdown fences
  // or add a short preamble. Extract the JSON object defensively.
  const jsonStart = raw.indexOf("{");
  const jsonEnd = raw.lastIndexOf("}");
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    throw new Error("The local model returned a response that was not valid JSON. Please try again.");
  }
  let parsed: any;
  try {
    parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
  } catch {
    throw new Error("The local model's evaluation was incomplete or malformed. Please try again.");
  }
  const categories = rubric.map((item) => {
    const found = (parsed.categories || []).find((c: any) => c.name === item.name);
    return { name: item.name, score: Math.max(0, Math.min(100, Number(found?.score) || 0)), feedback: String(found?.feedback || "No category feedback returned.") };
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
