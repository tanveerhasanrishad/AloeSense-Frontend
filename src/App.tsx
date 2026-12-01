import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react'
import aloeHero from './assets/aloe-hero.png'
import CameraCapture from './components/CameraCapture'
import PredictionResults from './components/PredictionResults'
import { useLanguage } from './context/LanguageContext'
import { predictAloeDisease } from './services/predictionApi'
import type { PredictionResponse } from './services/predictionApi'

type Tab = 'home' | 'detect' | 'about'
type UploadError =
  | 'empty'
  | 'unsupported'
  | 'tooLarge'
  | 'unreadable'
  | 'notAloe'
  | 'backend'
  | 'prediction'
  | null
type AnalysisStatus = 'idle' | 'predicting'
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

const tabs = [
  { id: 'home', labelKey: 'nav.home' },
  { id: 'detect', labelKey: 'nav.detection' },
  { id: 'about', labelKey: 'nav.about' },
] as const satisfies { id: Tab; labelKey: 'nav.home' | 'nav.detection' | 'nav.about' }[]

function canOpenImage(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(true)
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(false)
    }
    image.src = objectUrl
  })
}

function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function LeafMark() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="h-9 w-9">
      <path d="M20 36C12 29 10 18 20 4c10 14 8 25 0 32Z" fill="#2f624c" />
      <path d="M20 33V12" stroke="#f4f8f3" strokeWidth="1.5" strokeLinecap="round" />
      <path d="m20 23 6-6M20 28l-5-5" stroke="#f4f8f3" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <path d="M4 10h12m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" aria-hidden="true">
      <path d="M12 16V5m0 0L8 9m4-4 4 4M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M8.5 6.5 10 4.5h4l1.5 2H19A2 2 0 0 1 21 8.5v9A2 2 0 0 1 19 19H5a2 2 0 0 1-2-2v-8.5a2 2 0 0 1 2-2h3.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12.5" r="3.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export default function App() {
  const { language, setLanguage, t } = useLanguage()
  const [activeTab, setActiveTab] = useState<Tab>('home')
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<UploadError>(null)
  const [apiErrorDetail, setApiErrorDetail] = useState<string | null>(null)
  const [isValidatingImage, setIsValidatingImage] = useState(false)
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>('idle')
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const analysisRun = useRef(0)

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const changeTab = (tab: Tab) => {
    setActiveTab(tab)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const selectImage = async (file?: File) => {
    if (!file || file.size === 0) {
      setSelectedImage(null)
      setPreview(null)
      setPrediction(null)
      setUploadError('empty')
      setIsValidatingImage(false)
      return
    }
    const selectionRun = ++analysisRun.current

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setSelectedImage(null)
      setPreview(null)
      setPrediction(null)
      setUploadError('unsupported')
      setIsValidatingImage(false)
      return
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setSelectedImage(null)
      setPreview(null)
      setPrediction(null)
      setUploadError('tooLarge')
      setIsValidatingImage(false)
      return
    }

    setIsValidatingImage(true)
    const isReadable = await canOpenImage(file)
    if (selectionRun !== analysisRun.current) return
    setIsValidatingImage(false)

    if (!isReadable) {
      setSelectedImage(null)
      setPreview(null)
      setPrediction(null)
      setUploadError('unreadable')
      return
    }

    setSelectedImage(file)
    setPreview(URL.createObjectURL(file))
    setUploadError(null)
    setApiErrorDetail(null)
    setIsValidatingImage(false)
    setAnalysisStatus('idle')
    setPrediction(null)
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void selectImage(file)
    event.target.value = ''
  }

  const removeImage = () => {
    analysisRun.current += 1
    setSelectedImage(null)
    setPreview(null)
    setUploadError(null)
    setApiErrorDetail(null)
    setIsValidatingImage(false)
    setAnalysisStatus('idle')
    setPrediction(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  const analyzeImage = async () => {
    if (!selectedImage) return

    setPrediction(null)
    setUploadError(null)
    setApiErrorDetail(null)
    setAnalysisStatus('predicting')
    const runId = ++analysisRun.current

    try {
      const result = await predictAloeDisease(selectedImage)
      if (runId !== analysisRun.current) return
      setPrediction(result)
    } catch (error) {
      if (runId !== analysisRun.current) return
      console.error('[AloeSense] Analyze Image failed:', error)
      setApiErrorDetail(error instanceof Error ? error.message : t('detect.predictionError'))
      setUploadError('prediction')
    } finally {
      if (runId !== analysisRun.current) return
      setAnalysisStatus('idle')
    }
  }

  return (
    <div className={`min-h-svh bg-[#f6f8f3] text-[#173c2d] lg:h-svh lg:overflow-hidden ${language === 'bn' ? 'font-bangla' : ''}`}>
      <header className="h-[76px] border-b border-[#dbe4d8] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <button onClick={() => changeTab('home')} className="flex items-center gap-2.5" aria-label="AloeSense home">
            <LeafMark />
            <span className="text-[19px] font-semibold tracking-[-0.03em]">AloeSense</span>
          </button>

          <nav className="hidden h-full items-center gap-7 sm:flex" aria-label="Main navigation">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => changeTab(tab.id)}
                className={`relative h-full text-[14px] font-medium transition-colors ${
                  activeTab === tab.id ? 'text-[#234f3d]' : 'text-[#718076] hover:text-[#234f3d]'
                }`}
              >
                {t(tab.labelKey)}
                {activeTab === tab.id && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#3d725a]" />}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <button onClick={() => changeTab('detect')} className="hidden rounded-full bg-[#214f3b] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#173c2d] md:block">
              {t('nav.scan')}
            </button>
            <div className="flex rounded-full border border-[#cfdbce] bg-[#f4f7f1] p-0.5" aria-label="Language">
              {([
                ['en', 'English'],
                ['bn', 'বাংলা'],
              ] as const).map(([code, label]) => (
                <button
                  key={code}
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                  className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    language === code ? 'bg-white text-[#28523d] shadow-sm' : 'text-[#718076] hover:text-[#28523d]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="border-b border-[#dbe4d8] bg-white px-4 sm:hidden">
        <nav className="mx-auto flex max-w-sm justify-between" aria-label="Mobile navigation">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => changeTab(tab.id)}
              className={`border-b-2 px-1 py-3 text-xs font-medium ${
                activeTab === tab.id ? 'border-[#3d725a] text-[#214f3b]' : 'border-transparent text-[#718076]'
              }`}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </nav>
      </div>

      <main className="lg:h-[calc(100svh-76px)]">
        {activeTab === 'home' && <Home onStart={() => changeTab('detect')} />}
        {activeTab === 'detect' && (
          <Detection
            preview={preview}
            selectedImage={selectedImage}
            error={uploadError}
            apiErrorDetail={apiErrorDetail}
            analysisStatus={analysisStatus}
            isValidatingImage={isValidatingImage}
            prediction={prediction}
            onChoose={() => fileInput.current?.click()}
            onSelect={selectImage}
            onRemove={removeImage}
            onAnalyze={analyzeImage}
            onReset={removeImage}
          />
        )}
        {activeTab === 'about' && <About />}
      </main>

      <input
        ref={fileInput}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={onFileChange}
        className="hidden"
      />
    </div>
  )
}

function Home({ onStart }: { onStart: () => void }) {
  const { t, diseaseName } = useLanguage()

  return (
    <section className="mx-auto grid min-h-[calc(100svh-125px)] max-w-[1180px] items-center gap-10 px-5 py-10 sm:px-8 lg:h-full lg:min-h-0 lg:grid-cols-[1.02fr_.98fr] lg:py-10">
      <div className="max-w-[570px]">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#ceddce] bg-[#edf3e9] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#456c57]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5f8d6c]" />
          {t('home.eyebrow')}
        </div>
        <h1 className="max-w-[540px] text-[46px] font-semibold leading-[1.06] tracking-[-0.055em] text-[#153c2c] sm:text-[58px] lg:text-[64px]">
          {t('home.heading')}
        </h1>
        <p className="mt-6 max-w-[500px] text-[16px] leading-7 text-[#63736a] sm:text-[17px]">
          {t('home.description')}
        </p>
        <div className="mt-7">
          <button onClick={onStart} className="flex items-center gap-2 rounded-full bg-[#214f3b] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#173c2d]">
            {t('home.cta')} <ArrowIcon />
          </button>
        </div>
        <div className="mt-8 border-t border-[#d8e2d5] pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#6e8175]">{t('home.supported')}</p>
          <div className="flex max-w-[520px] flex-wrap gap-2">
            {['Aloe Rust', 'Anthracnose', 'Healthy', 'Leaf Spot', 'Sun Burn'].map((disease) => (
              <span key={disease} className="rounded-full border border-[#d5e0d2] bg-white px-3 py-1.5 text-xs font-medium text-[#456452]">
                {diseaseName(disease)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-[505px] lg:justify-self-end">
        <div className="aspect-[1/1] overflow-hidden rounded-[34px] bg-[#dfe8da] shadow-[0_22px_55px_rgba(31,69,51,.12)]">
          <img src={aloeHero} alt={t('home.heroAlt')} className="h-full w-full object-cover" />
        </div>
        <div className="absolute -bottom-4 -left-3 flex items-center gap-3 rounded-2xl border border-white/60 bg-white/95 px-4 py-3 shadow-[0_14px_40px_rgba(31,69,51,.13)] sm:-left-7">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e3efe1] text-[#326047]">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" aria-hidden="true">
              <path d="m5.5 10 3 3 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <div>
            <p className="text-sm font-semibold text-[#234b38]">{t('home.cardTitle')}</p>
            <p className="mt-0.5 text-xs text-[#7b897f]">{t('home.cardSubtitle')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

function Detection({
  preview,
  selectedImage,
  error,
  apiErrorDetail,
  analysisStatus,
  isValidatingImage,
  prediction,
  onChoose,
  onSelect,
  onRemove,
  onAnalyze,
  onReset,
}: {
  preview: string | null
  selectedImage: File | null
  error: UploadError
  apiErrorDetail: string | null
  analysisStatus: AnalysisStatus
  isValidatingImage: boolean
  prediction: PredictionResponse | null
  onChoose: () => void
  onSelect: (file?: File) => void | Promise<void>
  onRemove: () => void
  onAnalyze: () => void
  onReset: () => void
}) {
  const { t } = useLanguage()
  const [isDragging, setIsDragging] = useState(false)
  const [inputMode, setInputMode] = useState<'upload' | 'camera'>('upload')
  const isAnalyzing = analysisStatus !== 'idle'
  const isImageError =
    error === 'empty' ||
    error === 'unsupported' ||
    error === 'tooLarge' ||
    error === 'unreadable' ||
    error === 'notAloe'
  const errorMessage =
    error === 'prediction' && apiErrorDetail
      ? apiErrorDetail
      : error
        ? t({
            empty: 'detect.emptyError',
            unsupported: 'detect.error',
            tooLarge: 'detect.tooLargeError',
            unreadable: 'detect.unreadableError',
            notAloe: 'detect.notAloeError',
            backend: 'detect.backendError',
            prediction: 'detect.predictionError',
          }[error])
        : ''

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    onSelect(event.dataTransfer.files[0])
  }

  if (prediction && preview) {
    return (
      <PredictionResults
        imageUrl={preview}
        result={prediction}
        onReset={() => {
          setInputMode('upload')
          onReset()
        }}
      />
    )
  }

  return (
    <section className="mx-auto flex min-h-[calc(100svh-125px)] max-w-[1060px] flex-col justify-center px-5 py-10 sm:px-8 lg:h-full lg:min-h-0 lg:py-8">
      <div className="mb-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#62806d]">{t('detect.eyebrow')}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#173c2d] sm:text-[40px]">{t('detect.title')}</h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#6b796f]">{t('detect.description')}</p>
      </div>

      <div className="mb-4 flex justify-center">
        <div className="inline-flex rounded-full border border-[#cfdbce] bg-white p-1">
          <button
            onClick={() => setInputMode('camera')}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              inputMode === 'camera' ? 'bg-[#214f3b] text-white' : 'text-[#52705e] hover:bg-[#edf3e9]'
            }`}
          >
            <CameraIcon />
            {t('detect.takePhoto')}
          </button>
          <button
            onClick={() => setInputMode('upload')}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              inputMode === 'upload' ? 'bg-[#214f3b] text-white' : 'text-[#52705e] hover:bg-[#edf3e9]'
            }`}
          >
            <span className="[&>svg]:h-5 [&>svg]:w-5">
              <UploadIcon />
            </span>
            {t('detect.uploadImage')}
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
        {inputMode === 'camera' ? (
          <CameraCapture
            onClose={() => setInputMode('upload')}
            onUsePhoto={async (file) => {
              await onSelect(file)
              setInputMode('upload')
            }}
          />
        ) : (
          <div
            onDragEnter={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex min-h-[290px] flex-col items-center justify-center overflow-hidden rounded-[24px] border border-dashed bg-white p-5 text-center shadow-[0_12px_38px_rgba(31,69,51,.05)] transition ${
              isDragging ? 'border-[#3d725a] bg-[#f1f6ee]' : isImageError ? 'border-[#b96b5f]' : 'border-[#aebfae]'
            }`}
          >
            {preview ? (
              <>
                <img src={preview} alt={t('detect.previewAlt')} className="h-[190px] w-full rounded-2xl object-contain object-center" />
                <div className="mt-3 flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-left">
                    <p className="truncate text-sm font-semibold text-[#365b48]">{selectedImage?.name}</p>
                    {selectedImage && <p className="mt-0.5 text-xs text-[#829087]">{formatFileSize(selectedImage.size)}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <button onClick={onChoose} className="text-xs font-semibold text-[#365f49] underline underline-offset-4 hover:text-[#214f3b]">
                      {t('detect.replace')}
                    </button>
                    <button onClick={onRemove} className="text-xs font-semibold text-[#8a5149] underline underline-offset-4 hover:text-[#693b35]">
                      {t('detect.remove')}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e9f1e5] text-[#416c53] transition group-hover:scale-105">
                  <UploadIcon />
                </span>
                <p className="mt-4 text-base font-semibold text-[#294d3a]">{t('detect.drop')}</p>
                <p className="mt-2 text-sm text-[#7a877e]">{t('detect.formats')}</p>
                <button onClick={onChoose} className="mt-4 rounded-full border border-[#b8c9b7] bg-white px-5 py-2 text-sm font-semibold text-[#365f49] transition hover:border-[#6f9178]">
                  {t('detect.browse')}
                </button>
              </>
            )}
            {isValidatingImage && (
              <p className="mt-3 flex items-center gap-2 text-xs font-medium text-[#607b68]" role="status">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#a8bba9] border-t-[#3f7358]" aria-hidden="true" />
                {t('detect.validatingFile')}
              </p>
            )}
            {error && (
              <p className={`mt-3 text-xs font-medium leading-5 ${isImageError ? 'text-[#9a4e44]' : 'text-[#63736a]'}`} role="alert">
                {errorMessage}
              </p>
            )}
          </div>
        )}

        <div className="flex min-h-[290px] flex-col rounded-[24px] border border-[#d7e2d4] bg-[#e8f0e4] p-6 shadow-[0_12px_38px_rgba(31,69,51,.04)] sm:p-7">
          {isAnalyzing ? (
            <div className="flex h-full flex-col items-center justify-center text-center" role="status" aria-live="polite">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white/75">
                <span className="absolute inset-0 animate-spin rounded-full border-2 border-[#b9cbb8] border-t-[#3f7358]" />
                <LeafMark />
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-[#244b38]">{t('detect.processingTitle')}</h2>
              <p className="mt-2 max-w-xs text-xs leading-5 text-[#64756a]">{t('detect.processingDescription')}</p>
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <span className="text-xs font-semibold uppercase tracking-[0.13em] text-[#607b68]">{t('detect.before')}</span>
              <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-[#244b38]">{t('detect.bestResult')}</h2>
              <ul className="mt-5 space-y-3 text-sm text-[#5f7164]">
                {[t('detect.tipLight'), t('detect.tipFocus'), t('detect.tipShadows')].map((tip) => (
                  <li key={tip} className="flex items-center gap-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#5b8066]" />
                    {tip}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => void onAnalyze()}
                disabled={!selectedImage || isValidatingImage}
                className="mt-auto flex w-full items-center justify-center gap-2 rounded-full bg-[#214f3b] py-3 text-sm font-semibold text-white transition hover:bg-[#173c2d] disabled:cursor-not-allowed disabled:bg-[#aab9ab]"
              >
                {error === 'prediction' ? t('detect.retry') : t('detect.analyze')}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function About() {
  const { t } = useLanguage()

  return (
    <section className="mx-auto grid min-h-[calc(100svh-125px)] max-w-[1080px] items-center gap-8 px-5 py-10 sm:px-8 lg:h-full lg:min-h-0 lg:grid-cols-[.9fr_1.1fr] lg:py-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#62806d]">{t('about.eyebrow')}</p>
        <h1 className="mt-3 max-w-md text-[38px] font-semibold leading-[1.1] tracking-[-0.045em] text-[#173c2d] sm:text-[48px]">
          {t('about.title')}
        </h1>
        <p className="mt-5 max-w-md text-[15px] leading-7 text-[#65756b]">
          {t('about.description')}
        </p>
      </div>

      <div className="rounded-[28px] border border-[#d8e2d5] bg-white p-6 shadow-[0_16px_45px_rgba(31,69,51,.06)] sm:p-8">
        <div className="grid gap-5 sm:grid-cols-2">
          {[
            ['01', t('about.purposeTitle'), t('about.purposeCopy')],
            ['02', t('about.imageTitle'), t('about.imageCopy')],
            ['03', t('about.clearTitle'), t('about.clearCopy')],
            ['04', t('about.responsibleTitle'), t('about.responsibleCopy')],
          ].map(([number, title, copy]) => (
            <article key={number} className="rounded-2xl border border-[#e3e9df] bg-[#f2f5ef] p-5">
              <span className="text-xs font-semibold text-[#76907d]">{number}</span>
              <h2 className="mt-5 text-base font-semibold text-[#2a503d]">{title}</h2>
              <p className="mt-2 text-[13px] leading-5 text-[#6e7c73]">{copy}</p>
            </article>
          ))}
        </div>
        <p className="mt-6 border-t border-[#e1e7de] pt-5 text-xs leading-5 text-[#7c887f]">
          {t('about.disclaimer')}
        </p>
      </div>
    </section>
  )
}
