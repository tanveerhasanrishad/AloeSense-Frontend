import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import bn from '../locales/bn'
import en from '../locales/en'
import type { TranslationKey } from '../locales/en'

export type Language = 'en' | 'bn'

interface LanguageContextValue {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: TranslationKey) => string
  diseaseName: (identifier: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

const diseaseKeys: Record<string, TranslationKey> = {
  'Aloe Rust': 'disease.aloeRust',
  Anthracnose: 'disease.anthracnose',
  Healthy: 'disease.healthy',
  'Leaf Spot': 'disease.leafSpot',
  'Sun Burn': 'disease.sunBurn',
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('aloesense-language')
    return saved === 'bn' ? 'bn' : 'en'
  })

  useEffect(() => {
    localStorage.setItem('aloesense-language', language)
    document.documentElement.lang = language
  }, [language])

  const value = useMemo<LanguageContextValue>(() => {
    const translations: Record<TranslationKey, string> = language === 'bn' ? bn : en
    const t = (key: TranslationKey) => translations[key]

    return {
      language,
      setLanguage,
      t,
      diseaseName: (identifier: string) => {
        const key = diseaseKeys[identifier]
        return key ? t(key) : identifier
      },
    }
  }, [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider')
  return context
}
