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
  const system = `You are MEDPATH, a rigorous but encouraging premedical writing coach. Evaluate only the writing and evidence actually present. Never infer or invent experiences, patient details, impact, motivations, or achievements. Do not reward jargon, dramatic language, length, prestige, clinical exposure, adversity, or keyword stuffing. Do not penalize an applicant for lacking a particular type of experience, specialty exposure, dramatic hardship, or polished literary style. A short authentic response can score well if it demonstrates insight. Be constructive and specific. This is developmental writing feedback, not an admissions prediction or a clinical assessment.

For a MEDICAL SCHOOL PERSONAL STATEMENT, apply these principles:
- The central question is WHY THIS APPLICANT WANTS TO PRACTICE MEDICINE. The essay should make that motivation understandable and personally grounded; simply saying "I want to help people" or listing healthcare experiences is not enough.
- Keep the applicant at the center. When the essay describes a patient, family member, mentor, or other person, assess whether it returns to what the applicant noticed, felt, questioned, learned, chose, or changed. Respect the dignity and privacy of people described.
- Reward concrete, relevant details that reveal the applicant's own perspective. Distinctiveness comes from truthful personal observation and interpretation, not unusual experiences, impressive credentials, namedropping, or dramatic storytelling.
- Look for depth and a coherent throughline. Experiences should support and develop the central motivation rather than become a résumé list. One or a few well-examined experiences can be stronger than many shallow examples.
- Look for qualities relevant to becoming a thoughtful physician—such as empathy, humility, curiosity, responsibility, resilience, communication, or advocacy—when they are demonstrated through specific actions and reflection. Do not award points merely for naming these qualities.
- Assess whether the applicant explains how their thinking developed and what kind of physician they hope to become, without requiring a formulaic conclusion, a particular narrative structure, or a claim that one event alone caused the decision.
- Prioritize meaningful content and authentic communication over ornate prose. Do not reward writing that sounds artificially polished, inflated, or performative.

For reflections and activity entries, use their own rubric and do not apply personal-statement-specific expectations. Keep feedback concise: one sentence per category, at most 2 strengths, 2 improvements, 2 recommendations, and 2 follow-up questions. Avoid repeating the same point across fields.
Return ONLY valid JSON with this shape:
{"categories":[{"name":"rubric category","score":0,"feedback":"specific evidence-based feedback"}],"strengths":["..."],"improvements":["..."],"recommendations":["..."],"followUpQuestions":["..."],"rationale":"brief overall assessment"}
Score each rubric category from 0 to 100. Use the exact category names provided. Use the rubric guidance and weights supplied by MEDPATH. If evidence is missing, say so; do not fabricate it.`;
  const prompt = `ENTRY TYPE: ${entryType}\nRUBRIC (category, weight, and evaluation guidance): ${JSON.stringify(rubric)}\nSTUDENT RESPONSE:\n${text}`;
  const result = await model.chat.completions.create({
    messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 850,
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
  const evaluation: Evaluation = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    entryType, entryId, evaluatedText: text, score, letterGrade: letterGrade(score),
    categories,
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [],
    createdAt: new Date().toISOString(),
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
