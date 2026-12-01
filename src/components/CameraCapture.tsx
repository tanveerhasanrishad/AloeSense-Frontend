import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'

type FacingMode = 'environment' | 'user'
type CameraError = 'unsupported' | 'denied' | 'unavailable' | 'capture' | null

interface CapturedPhoto {
  file: File
  previewUrl: string
}

interface CameraCaptureProps {
  onUsePhoto: (file: File) => void | Promise<void>
  onClose: () => void
}

export default function CameraCapture({ onUsePhoto, onClose }: CameraCaptureProps) {
  const { t } = useLanguage()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const captureTimerRef = useRef<number | null>(null)
  const [facingMode, setFacingMode] = useState<FacingMode>('environment')
  const [cameraSession, setCameraSession] = useState(0)
  const [isStarting, setIsStarting] = useState(true)
  const [cameraError, setCameraError] = useState<CameraError>(null)
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedPhoto | null>(null)
  const [canSwitchCamera, setCanSwitchCamera] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => {
    let cancelled = false

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('unsupported')
        setIsStarting(false)
        return
      }

      setCameraError(null)
      setIsStarting(true)

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
        })

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamRef.current = stream
        try {
          const devices = await navigator.mediaDevices.enumerateDevices()
          if (!cancelled) {
            setCanSwitchCamera(
              devices.filter((device) => device.kind === 'videoinput').length > 1,
            )
          }
        } catch {
          if (!cancelled) setCanSwitchCamera(false)
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
      } catch (error) {
        if (cancelled) return
        const errorName = error instanceof DOMException ? error.name : ''
        setCameraError(
          errorName === 'NotAllowedError' || errorName === 'SecurityError'
            ? 'denied'
            : 'unavailable',
        )
      } finally {
        if (!cancelled) setIsStarting(false)
      }
    }

    void startCamera()

    return () => {
      cancelled = true
      stopCamera()
    }
  }, [cameraSession, facingMode, stopCamera])

  useEffect(() => {
    return () => {
      if (capturedPhoto) URL.revokeObjectURL(capturedPhoto.previewUrl)
    }
  }, [capturedPhoto])

  useEffect(() => {
    return () => {
      if (captureTimerRef.current !== null) window.clearTimeout(captureTimerRef.current)
    }
  }, [])

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('capture')
      return
    }

    setIsCapturing(true)
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setIsCapturing(false)
      setCameraError('capture')
      return
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setIsCapturing(false)
          setCameraError('capture')
          return
        }

        const file = new File([blob], `aloe-camera-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        })
        stopCamera()
        setCapturedPhoto({ file, previewUrl: URL.createObjectURL(blob) })
        captureTimerRef.current = window.setTimeout(() => {
          setIsCapturing(false)
          captureTimerRef.current = null
        }, 650)
      },
      'image/jpeg',
      0.92,
    )
  }

  const retakePhoto = () => {
    setCapturedPhoto(null)
    setCameraError(null)
    setCameraSession((session) => session + 1)
  }

  const switchCamera = () => {
    stopCamera()
    setCapturedPhoto(null)
    setCameraError(null)
    setFacingMode((current) => (current === 'environment' ? 'user' : 'environment'))
  }

  const errorMessage =
    cameraError === 'unsupported'
      ? t('camera.unsupported')
      : cameraError === 'denied'
        ? t('camera.denied')
        : cameraError === 'capture'
          ? t('camera.captureError')
          : cameraError
            ? t('camera.unavailable')
            : ''

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col overflow-hidden rounded-[24px] border border-[#aebfae] bg-white p-3 sm:p-4">
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden rounded-[20px] bg-[#e9eee7] ${
          capturedPhoto
            ? ''
            : 'h-[60svh] min-h-[360px] max-h-[640px] sm:h-[58svh] lg:h-[min(52svh,500px)] lg:min-h-0'
        }`}
      >
        <button
          onClick={onClose}
          aria-label={t('camera.close')}
          className="absolute top-3 right-3 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-[#173c2d]/75 text-white shadow-sm backdrop-blur-sm hover:bg-[#173c2d]"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>

        {capturedPhoto ? (
          <img
            src={capturedPhoto.previewUrl}
            alt={t('camera.capturedAlt')}
            className="block h-auto max-h-[65svh] w-auto max-w-full object-contain object-center"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label={t('camera.livePreview')}
            className={`h-full w-full object-cover object-center ${facingMode === 'user' ? '-scale-x-100' : ''}`}
          />
        )}

        {!capturedPhoto && !isStarting && !cameraError && (
          <div className="pointer-events-none absolute inset-0 z-10">
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-[#173c2d]/70 px-3 py-1.5 text-[10px] font-semibold tracking-wide text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#9ed2a8]" />
              {t('camera.aligning')}
            </div>

            <div className="absolute inset-[10%] rounded-[26px] border border-white/35">
              <span className="absolute top-0 left-0 h-9 w-9 rounded-tl-[24px] border-t-2 border-l-2 border-white" />
              <span className="absolute top-0 right-0 h-9 w-9 rounded-tr-[24px] border-t-2 border-r-2 border-white" />
              <span className="absolute bottom-0 left-0 h-9 w-9 rounded-bl-[24px] border-b-2 border-l-2 border-white" />
              <span className="absolute right-0 bottom-0 h-9 w-9 rounded-br-[24px] border-r-2 border-b-2 border-white" />
              <svg viewBox="0 0 70 120" className="absolute top-1/2 left-1/2 h-[45%] -translate-x-1/2 -translate-y-1/2 text-white/35" fill="none" aria-hidden="true">
                <path d="M35 111C15 91 10 53 35 9c25 44 20 82 0 102Z" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5" />
                <path d="M35 99V28" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>

            <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-[#173c2d]/75 px-4 py-3 text-center text-white backdrop-blur-sm">
              <p className="text-xs font-semibold">{t('camera.positionLeaf')}</p>
              <p className="mt-0.5 text-[10px] text-white/75">{t('camera.keepVisible')}</p>
            </div>
          </div>
        )}

        {isCapturing && (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[20px]">
            <span className="camera-scan-line absolute inset-x-0 h-px bg-white shadow-[0_0_14px_4px_rgba(255,255,255,.55)]" />
          </div>
        )}

        {isStarting && !capturedPhoto && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#e9eee7] text-xs font-medium text-[#63736a]">
            <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-[#9db4a2] border-t-[#3f7358]" />
            {t('camera.starting')}
          </div>
        )}

        {cameraError && !capturedPhoto && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#f4f6f2] px-6 text-center">
            <p className="text-sm font-medium leading-6 text-[#7d5049]" role="alert">
              {errorMessage}
            </p>
            <button onClick={onClose} className="mt-3 text-xs font-semibold text-[#365f49] underline underline-offset-4">
              {t('detect.uploadImage')}
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-center">
        {capturedPhoto ? (
          <>
            <button
              onClick={retakePhoto}
              className="min-h-11 rounded-full border border-[#b8c9b7] px-5 py-3 text-sm font-semibold text-[#365f49]"
            >
              {t('camera.retake')}
            </button>
            <button
              onClick={() => void onUsePhoto(capturedPhoto.file)}
              className="min-h-11 rounded-full bg-[#214f3b] px-5 py-3 text-sm font-semibold text-white hover:bg-[#173c2d]"
            >
              {t('camera.usePhoto')}
            </button>
            {canSwitchCamera && (
              <button
                onClick={switchCamera}
                className="col-span-2 min-h-11 rounded-full border border-[#b8c9b7] px-5 py-3 text-sm font-semibold text-[#365f49] sm:col-span-1"
              >
                {t('camera.switch')}
              </button>
            )}
          </>
        ) : (
          <>
            {canSwitchCamera && (
              <button
                onClick={switchCamera}
                disabled={isStarting || Boolean(cameraError)}
                className="min-h-11 rounded-full border border-[#b8c9b7] px-5 py-3 text-sm font-semibold text-[#365f49] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('camera.switch')}
              </button>
            )}
            <button
              onClick={capturePhoto}
              disabled={isStarting || Boolean(cameraError)}
              className={`min-h-11 rounded-full bg-[#214f3b] px-6 py-3 text-sm font-semibold text-white hover:bg-[#173c2d] disabled:cursor-not-allowed disabled:bg-[#aab9ab] ${
                canSwitchCamera ? '' : 'col-span-2 sm:col-span-1'
              }`}
            >
              {t('camera.capture')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
