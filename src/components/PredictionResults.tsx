import { useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import type { TranslationKey } from '../locales/en'
import type {
  DiseaseClassIdentifier,
  NonAloePredictionResponse,
  PredictionResponse,
} from '../services/predictionApi'

const recommendationKeys: Record<
  DiseaseClassIdentifier,
  { treatment: TranslationKey; prevention: TranslationKey }
> = {
  'Aloe Rust': {
    treatment: 'recommendation.aloeRustTreatment',
    prevention: 'recommendation.aloeRustPrevention',
  },
  Anthracnose: {
    treatment: 'recommendation.anthracnoseTreatment',
    prevention: 'recommendation.anthracnosePrevention',
  },
  Healthy: {
    treatment: 'recommendation.healthyTreatment',
    prevention: 'recommendation.healthyPrevention',
  },
  'Leaf Spot': {
    treatment: 'recommendation.leafSpotTreatment',
    prevention: 'recommendation.leafSpotPrevention',
  },
  'Sun Burn': {
    treatment: 'recommendation.sunBurnTreatment',
    prevention: 'recommendation.sunBurnPrevention',
  },
}

interface PredictionResultsProps {
  imageUrl: string
  result: PredictionResponse
  onReset: () => void
}

export default function PredictionResults({ imageUrl, result, onReset }: PredictionResultsProps) {
  const { t, diseaseName } = useLanguage()
  const [gradCamLoaded, setGradCamLoaded] = useState(false)
  const [gradCamFailed, setGradCamFailed] = useState(false)

  if (!result.isAloe) {
    return <NonAloeResult imageUrl={imageUrl} result={result} onReset={onReset} />
  }

  const recommendations = recommendationKeys[result.predictedClass]
  const gradCamUrl = result.explanation?.dataUrl ?? null

  return (
    <section className="mx-auto flex min-h-[calc(100svh-125px)] max-w-[1180px] flex-col px-5 py-6 sm:px-8 lg:h-full lg:min-h-0 lg:overflow-hidden lg:py-3">
      <div className="mb-3 shrink-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-[#698071]">{t('results.eyebrow')}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.035em] text-[#173c2d]">{t('results.title')}</h1>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-rows-[1.75fr_.75fr]">
        <div className="grid overflow-hidden rounded-[22px] border border-[#d8e2d5] bg-white shadow-[0_14px_45px_rgba(31,69,51,.06)] lg:min-h-0 lg:grid-cols-[.85fr_1fr_1.15fr]">
          <div className="flex min-h-0 flex-col border-b border-[#e1e7de] p-4 lg:border-r lg:border-b-0">
            <div className="flex h-24 min-h-0 items-center justify-center overflow-hidden rounded-xl bg-[#f1f4ef] xl:h-28">
              <img src={imageUrl} alt={t('results.imageAlt')} className="h-full w-full object-contain object-center" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="rounded-full bg-[#e2eee0] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.09em] text-[#346047]">
                {t('results.aloeDetected')}
              </span>
              <div className="text-right text-[10px] font-semibold leading-4 text-[#52705e]">
                <p>{t('results.aloeProbability')}: {result.aloeProbability === null ? '—' : `${result.aloeProbability}%`}</p>
                <p>{t('results.nonAloeProbability')}: {result.nonAloeProbability === null ? '—' : `${result.nonAloeProbability}%`}</p>
              </div>
            </div>
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.11em] text-[#78887d]">{t('results.predicted')}</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <h2 className="text-xl font-bold tracking-[-0.03em] text-[#214f3b]">{diseaseName(result.predictedClass)}</h2>
              <span className="text-xl font-bold text-[#3f7358]">{result.overallConfidence}%</span>
            </div>
          </div>

          <div className="border-b border-[#e1e7de] p-4 lg:min-h-0 lg:border-r lg:border-b-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#647c6c]">{t('results.classConfidence')}</p>
            <div className="mt-3 space-y-2.5">
              {result.scores.map((score) => {
                const isPredicted = score.className === result.predictedClass
                return (
                  <div key={score.className}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className={isPredicted ? 'font-semibold text-[#28523d]' : 'font-medium text-[#68786e]'}>
                        {diseaseName(score.className)}
                        {isPredicted && <span className="ml-1.5 text-[8px] uppercase tracking-wider text-[#5a7d66]">{t('results.top')}</span>}
                      </span>
                      <span className={isPredicted ? 'font-semibold text-[#28523d]' : 'text-[#7c8981]'}>{score.confidence}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#e7ece4]">
                      <div
                        className={`h-full rounded-full ${isPredicted ? 'bg-[#3f7358]' : 'bg-[#9db4a2]'}`}
                        style={{ width: `${score.confidence}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex min-h-0 flex-col bg-[#f4f7f1] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#647c6c]">{t('results.treatmentTitle')}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {[
                [t('results.treatmentLabel'), t(recommendations.treatment)],
                [t('results.preventionLabel'), t(recommendations.prevention)],
              ].map(([label, copy]) => (
                <div key={label}>
                  <h3 className="text-[11px] font-semibold text-[#315441]">{label}</h3>
                  <p className="mt-1 text-[10px] leading-[1.45] text-[#6b796f]">{copy}</p>
                </div>
              ))}
            </div>
            <button
              onClick={onReset}
              className="mt-auto w-full rounded-full bg-[#214f3b] py-2.5 text-xs font-semibold text-white transition hover:bg-[#173c2d]"
            >
              {t('results.analyzeAnother')}
            </button>
          </div>
        </div>

        <div className="grid min-h-0 gap-3 rounded-[20px] border border-[#d8e2d5] bg-white p-3 shadow-[0_10px_32px_rgba(31,69,51,.05)] lg:grid-cols-[1fr_1.4fr]">
          <div className="flex min-h-0 flex-col justify-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.11em] text-[#647c6c]">{t('results.explainabilityTitle')}</p>
            <p className="mt-1 text-[10px] leading-4 text-[#6b796f]">{t('results.explainabilityDescription')}</p>
            {!gradCamUrl && <p className="mt-1 text-[10px] font-medium text-[#8a5149]" role="alert">{t('results.explainabilityMissing')}</p>}
            {gradCamFailed && <p className="mt-1 text-[10px] font-medium text-[#8a5149]" role="alert">{t('results.explainabilityError')}</p>}
          </div>

          {gradCamUrl && !gradCamFailed && (
            <div className="relative flex min-h-24 items-center justify-center overflow-hidden rounded-lg bg-[#f1f4ef]">
              {!gradCamLoaded && (
                <div className="flex items-center gap-2 text-[10px] font-medium text-[#718076]">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#9db4a2] border-t-[#3f7358]" aria-hidden="true" />
                  {t('results.explainabilityLoading')}
                </div>
              )}
              <img
                src={gradCamUrl}
                alt={t('results.explainabilityTitle')}
                onLoad={() => setGradCamLoaded(true)}
                onError={() => setGradCamFailed(true)}
                className={`absolute inset-0 h-full w-full object-contain object-center ${gradCamLoaded ? 'opacity-100' : 'opacity-0'}`}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function NonAloeResult({
  imageUrl,
  result,
  onReset,
}: {
  imageUrl: string
  result: NonAloePredictionResponse
  onReset: () => void
}) {
  const { t } = useLanguage()
  const probabilities = [
    {
      label: t('results.aloeProbability'),
      value: result.aloeProbability,
      color: 'bg-[#6f9877]',
    },
    {
      label: t('results.nonAloeProbability'),
      value: result.nonAloeProbability,
      color: 'bg-[#a88a66]',
    },
  ]

  return (
    <section className="mx-auto flex min-h-[calc(100svh-125px)] max-w-[900px] flex-col justify-center px-5 py-8 sm:px-8 lg:h-full lg:min-h-0">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.13em] text-[#698071]">{t('results.verificationTitle')}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-[#173c2d] sm:text-3xl">{t('results.verificationRejected')}</h1>
      </div>

      <div className="grid overflow-hidden rounded-[24px] border border-[#e1d9ce] bg-white sm:grid-cols-[.8fr_1.2fr]">
        <div className="flex min-h-64 items-center justify-center bg-[#f1f4ef] p-5 sm:border-r sm:border-[#e1e7de]">
          <img src={imageUrl} alt={t('results.imageAlt')} className="max-h-72 w-full object-contain object-center" />
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <span className="w-fit rounded-full bg-[#f3e9dd] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#845e43]">
            {t('results.nonAloeDetected')}
          </span>
          <h2 className="mt-4 text-xl font-semibold leading-7 tracking-[-0.025em] text-[#71483f]">
            {t('results.nonAloeWarning')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6f776f]">{t('results.nonAloeDescription')}</p>

          <div className="mt-6 space-y-4">
            {probabilities.map(({ label, value, color }) => (
              <div key={label}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#586b5f]">{label}</span>
                  <span className="font-semibold text-[#365544]">{value === null ? '—' : `${value}%`}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#e7ece4]">
                  {value !== null && <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(value, 100)}%` }} />}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={onReset}
            className="mt-7 w-full rounded-full bg-[#214f3b] py-3 text-sm font-semibold text-white transition hover:bg-[#173c2d]"
          >
            {t('results.uploadAnother')}
          </button>
        </div>
      </div>
    </section>
  )
}
