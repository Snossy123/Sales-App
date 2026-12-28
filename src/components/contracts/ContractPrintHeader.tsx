import type { ReactNode } from 'react'

export const DEFAULT_COMPANY_NAME = 'العراقى للتجارة'
export const DEFAULT_COMPANY_ADDRESS = 'الإدارة : 12 برج العراقي - شارع المطحن متفرع من 15 مايو - شبرا الخيمة ثان'
export const DEFAULT_COMPANY_PHONES = '01128070070 - 0236766256'
export const DEFAULT_COMPANY_EMAIL = 'eleraqytrading.est@gmail.com'
export const DEFAULT_COMPANY_WEBSITE = 'www.eleraqytrading.com'

interface ContractPrintHeaderProps {
  title: string
  branchLabel?: string
  extra?: ReactNode
  companyName?: string
  logoUrl?: string
  companyAddress?: string
  companyPhones?: string
  companyEmail?: string
  companyWebsite?: string
}

export function ContractPrintHeader({
  title,
  branchLabel,
  extra,
  companyName,
  logoUrl,
  companyAddress = DEFAULT_COMPANY_ADDRESS,
  companyPhones = DEFAULT_COMPANY_PHONES,
  companyEmail = DEFAULT_COMPANY_EMAIL,
  companyWebsite = DEFAULT_COMPANY_WEBSITE,
}: ContractPrintHeaderProps) {
  return (
    <header className="ic-header">
      <div className="ic-head-ar">
        <div className="ic-head-ar-top">مؤسسة</div>
        <div className="ic-head-ar-main">{companyName || DEFAULT_COMPANY_NAME}</div>
        {branchLabel && branchLabel !== '—' ? (
          <div className="ic-head-ar-sub">{branchLabel}</div>
        ) : null}
      </div>

      <div className="ic-head-center">
        <div className="ic-brandwords">
          <span>Eleraqy</span>
          <span>Trading</span>
        </div>
        <img className="ic-logo-img" src={logoUrl || '/contract/logo.png'} alt="Eleraqy Trading" />
        <div className="ic-title-badge">{title}</div>
        {extra}
      </div>

      <div className="ic-head-contact" dir="ltr">
        <div className="ic-head-contact-address" dir="rtl">
          {companyAddress}
        </div>
        <div className="ic-head-contact-line">
          <span className="ic-head-contact-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
              <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.4 11.4 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z" />
            </svg>
          </span>
          <span className="ic-head-contact-text">{companyPhones}</span>
        </div>
        <div className="ic-head-contact-line">
          <span className="ic-head-contact-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
              <path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4-8 5-8-5V6l8 5 8-5v2Z" />
            </svg>
          </span>
          <span className="ic-head-contact-text">{companyEmail}</span>
        </div>
        <div className="ic-head-contact-line">
          <span className="ic-head-contact-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.93 9h-3.02a15.3 15.3 0 0 0-1.3-5.02A8.03 8.03 0 0 1 18.93 11ZM12 4c.83 1.2 1.82 3.43 2.02 7H9.98C10.18 7.43 11.17 5.2 12 4ZM9.39 5.98A15.3 15.3 0 0 0 8.09 11H5.07a8.03 8.03 0 0 1 4.32-5.02ZM5.07 13h3.02c.19 1.82.64 3.55 1.3 5.02A8.03 8.03 0 0 1 5.07 13ZM12 20c-.83-1.2-1.82-3.43-2.02-7h4.04C13.82 16.57 12.83 18.8 12 20Zm2.61-1.98A15.3 15.3 0 0 0 15.91 13h3.02a8.03 8.03 0 0 1-4.32 5.02Z" />
            </svg>
          </span>
          <span className="ic-head-contact-text">{companyWebsite}</span>
        </div>
      </div>
    </header>
  )
}
