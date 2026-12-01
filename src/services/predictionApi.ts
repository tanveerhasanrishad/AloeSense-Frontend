import { API_BASE_URL } from "../config/backend";

export type DiseaseClassIdentifier =
  | "Aloe Rust"
  | "Anthracnose"
  | "Healthy"
  | "Leaf Spot"
  | "Sun Burn";

const diseaseClasses: DiseaseClassIdentifier[] = [
  "Aloe Rust",
  "Anthracnose",
  "Healthy",
  "Leaf Spot",
  "Sun Burn",
];

export interface ClassConfidence {
  className: DiseaseClassIdentifier;
  confidence: number;
}

export interface PredictionExplanation {
  type: string;
  mimeType: string;
  dataUrl: string;
}

export interface PredictionSegmentation {
  type: string | null;
  threshold: number | null;
  mimeType: string;
  maskDataUrl: string | null;
  segmentedImageDataUrl: string | null;
}

interface BasePredictionResponse {
  isAloe: boolean;
  aloeProbability: number | null;
  nonAloeProbability: number | null;
  verificationStatus: string | boolean | null;
  message: string | null;
}

export interface AloePredictionResponse extends BasePredictionResponse {
  isAloe: true;
  predictedIndex: number | null;
  predictedClass: DiseaseClassIdentifier;
  overallConfidence: number;
  scores: ClassConfidence[];
  segmentation: PredictionSegmentation | null;
  explanation: PredictionExplanation | null;
}

export interface NonAloePredictionResponse extends BasePredictionResponse {
  isAloe: false;
  predictedIndex: null;
  predictedClass: null;
  overallConfidence: null;
  scores: [];
  segmentation: null;
  explanation: null;
}

export type PredictionResponse = AloePredictionResponse | NonAloePredictionResponse;

export class PredictionApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "PredictionApiError";
  }
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDiseaseClass(value: unknown): value is DiseaseClassIdentifier {
  return typeof value === "string" && diseaseClasses.includes(value as DiseaseClassIdentifier);
}

function toImageDataUrl(value: unknown, mimeType = "image/png"): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const data = value.trim();
  return data.startsWith("data:") ? data : `data:${mimeType};base64,${data}`;
}

function toPercentage(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.round((value <= 1 ? value * 100 : value) * 10) / 10;
}

function getNamedProbability(value: unknown, names: string[]): number | null {
  if (!isRecord(value)) return null;
  const normalizedNames = names.map((name) => name.toLowerCase().replace(/[\s_-]+/g, ""));
  const entry = Object.entries(value).find(([key]) =>
    normalizedNames.includes(key.toLowerCase().replace(/[\s_-]+/g, "")),
  );
  return entry ? toPercentage(entry[1]) : null;
}

function getScoreValue(scores: unknown, className: DiseaseClassIdentifier): number | null {
  if (isRecord(scores)) {
    const value = scores[className];
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  }

  if (Array.isArray(scores)) {
    const score = scores.find((item) => {
      if (!isRecord(item)) return false;
      return (
        item.className === className || item.class_name === className || item.label === className
      );
    });
    if (!isRecord(score)) return null;
    const value = score.confidence ?? score.probability ?? score.score;
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  }

  return null;
}

function normalizeScores(rawScores: unknown): ClassConfidence[] {
  const values = diseaseClasses.map((className) => getScoreValue(rawScores, className));
  if (values.some((value) => value === null)) {
    throw new PredictionApiError(
      "The response does not include probabilities for all five classes.",
    );
  }

  const numericValues = values as number[];
  const total = numericValues.reduce((sum, value) => sum + value, 0);
  if (total <= 0)
    throw new PredictionApiError("The response contains invalid class probabilities.");

  const rounded = numericValues
    .slice(0, -1)
    .map((value) => Math.round((value / total) * 1000) / 10);
  const finalValue = Math.round((100 - rounded.reduce((sum, value) => sum + value, 0)) * 10) / 10;
  const percentages = [...rounded, finalValue];

  return diseaseClasses.map((className, index) => ({
    className,
    confidence: percentages[index],
  }));
}

function normalizePrediction(payload: unknown): PredictionResponse {
  if (!isRecord(payload))
    throw new PredictionApiError("The prediction service returned an invalid response.");

  const verification = isRecord(payload.verification)
    ? payload.verification
    : isRecord(payload.aloe_verification)
      ? payload.aloe_verification
      : {};
  const verificationProbabilities =
    verification.class_probabilities ?? verification.probabilities;
  const aloeProbability =
    toPercentage(payload.aloe_probability) ??
    toPercentage(verification.aloe_probability) ??
    getNamedProbability(verificationProbabilities, ["Aloe", "Aloe Vera"]);
  const nonAloeProbability =
    toPercentage(payload.non_aloe_probability) ??
    toPercentage(verification.non_aloe_probability) ??
    getNamedProbability(verificationProbabilities, [
      "Non-Aloe",
      "Non Aloe",
      "Non-Aloe Vera",
      "Not Aloe",
    ]);
  const rawVerificationStatus =
    payload.verification_status ??
    payload.is_aloe ??
    verification.verification_status ??
    verification.status ??
    verification.is_aloe ??
    verification.predicted_class;
  let isAloe: boolean | null = null;

  if (typeof rawVerificationStatus === "boolean") {
    isAloe = rawVerificationStatus;
  } else if (typeof rawVerificationStatus === "string") {
    const status = rawVerificationStatus.toLowerCase().replace(/[_-]+/g, " ");
    if (
      status.includes("non aloe") ||
      status.includes("not aloe") ||
      status.includes("reject") ||
      status.includes("invalid")
    ) {
      isAloe = false;
    } else if (
      status.includes("aloe") ||
      status.includes("accept") ||
      status.includes("verified")
    ) {
      isAloe = true;
    }
  }

  const prediction = isRecord(payload.prediction) ? payload.prediction : null;
  if (isAloe === null && prediction) isAloe = true;
  if (isAloe === null && aloeProbability !== null && nonAloeProbability !== null) {
    isAloe = aloeProbability >= nonAloeProbability;
  }

  const verificationStatus =
    typeof rawVerificationStatus === "string" || typeof rawVerificationStatus === "boolean"
      ? rawVerificationStatus
      : null;
  const message = typeof payload.message === "string" ? payload.message : null;

  if (isAloe === false) {
    return {
      isAloe: false,
      aloeProbability,
      nonAloeProbability,
      verificationStatus,
      message,
      predictedIndex: null,
      predictedClass: null,
      overallConfidence: null,
      scores: [],
      segmentation: null,
      explanation: null,
    };
  }

  if (payload.success === false) {
    const detail = payload.detail ?? payload.message ?? payload.error;
    throw new PredictionApiError(
      typeof detail === "string" ? detail : "The backend could not process this image.",
    );
  }

  if (!prediction) {
    throw new PredictionApiError("The Aloe verification response is missing prediction data.");
  }

  const predictedClass = prediction.predicted_class ?? prediction.predictedClass;
  if (!isDiseaseClass(predictedClass)) {
    throw new PredictionApiError("The response contains an unknown predicted class.");
  }

  const rawScores = prediction.class_probabilities ?? prediction.scores ?? prediction.probabilities;
  const rawPredictedIndex = prediction.predicted_index ?? prediction.predictedIndex;
  const predictedIndex =
    typeof rawPredictedIndex === "number" && Number.isInteger(rawPredictedIndex)
      ? rawPredictedIndex
      : null;
  const scores = normalizeScores(rawScores);
  const rawConfidence =
    prediction.confidence ?? prediction.overall_confidence ?? prediction.overallConfidence;
  const fallbackConfidence =
    scores.find((score) => score.className === predictedClass)?.confidence ?? 0;
  const overallConfidence =
    typeof rawConfidence === "number" && Number.isFinite(rawConfidence)
      ? Math.round((rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence) * 10) / 10
      : fallbackConfidence;
  const rawSegmentation = payload.segmentation;
  let segmentation: PredictionSegmentation | null = null;

  if (isRecord(rawSegmentation)) {
    const type = rawSegmentation.type;
    const threshold = rawSegmentation.threshold;
    const mimeType =
      typeof rawSegmentation.mime_type === "string"
        ? rawSegmentation.mime_type
        : "image/png";
    const maskDataUrl = toImageDataUrl(rawSegmentation.mask, mimeType);
    const segmentedImageDataUrl = toImageDataUrl(
      rawSegmentation.segmented_image,
      mimeType,
    );

    segmentation = {
      type: typeof type === "string" ? type : null,
      threshold:
        typeof threshold === "number" && Number.isFinite(threshold) ? threshold : null,
      mimeType,
      maskDataUrl,
      segmentedImageDataUrl,
    };
  }

  const rawExplanation = payload.explanation;
  let explanation: PredictionExplanation | null = null;

  if (isRecord(rawExplanation)) {
    const type = rawExplanation.type;
    const mimeType = rawExplanation.mime_type;
    const data = rawExplanation.data;

    if (
      typeof type === "string" &&
      typeof mimeType === "string" &&
      typeof data === "string" &&
      data.trim()
    ) {
      explanation = {
        type,
        mimeType,
        dataUrl: toImageDataUrl(data, mimeType) as string,
      };
    }
  }

  return {
    isAloe: true,
    aloeProbability,
    nonAloeProbability,
    message,
    predictedIndex,
    predictedClass,
    overallConfidence,
    scores,
    verificationStatus,
    segmentation,
    explanation,
  };
}

export async function predictAloeDisease(file: File): Promise<PredictionResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const requestUrl = `${API_BASE_URL.replace(/\/+$/, "")}/api/predict`;

  console.info("[AloeSense] Sending prediction request:", requestUrl);

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method: "POST",
      body: formData,
    });
  } catch (error) {
    console.error("[AloeSense] Prediction API request failed:", error);
    const detail = error instanceof Error ? error.message : "Unknown network error";
    throw new PredictionApiError(`Unable to reach the prediction service: ${detail}`);
  }

  if (!response.ok) {
    const responseBody = await response.text();
    let detail = responseBody;

    try {
      const errorPayload = JSON.parse(responseBody) as unknown;
      if (isRecord(errorPayload)) {
        const apiDetail = errorPayload.detail ?? errorPayload.message ?? errorPayload.error;
        if (typeof apiDetail === "string") detail = apiDetail;
      }
    } catch {
      // Keep the response text when the backend did not return JSON.
    }

    const message = detail || `Upload failed with status ${response.status}.`;
    console.error("[AloeSense] Prediction API error:", response.status, message);
    throw new PredictionApiError(message, response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    console.error("[AloeSense] Prediction API returned invalid JSON:", error);
    throw new PredictionApiError("The prediction service returned invalid JSON.", response.status);
  }

  try {
    return normalizePrediction(payload);
  } catch (error) {
    console.error("[AloeSense] Unable to read prediction response:", error);
    throw error;
  }
}
