import { Suspense, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { Info } from 'lucide-react'
import { DashboardSidebar } from '@/components/layout/DashboardSidebar'
import { DashboardHeader } from '@/components/layout/DashboardHeader'
import { PageLoader } from '@/components/feedback/PageLoader'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/hooks/useI18n'
import { useToast } from '@/hooks/useToast'

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const [navOpen, setNavOpen] = useState(false)

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  const onLogout = () => {
    logout()
    toast.info(t('You have been logged out', 'تم تسجيل الخروج'), t('Demo session ended on this device.', 'انتهت الجلسة التجريبية على هذا الجهاز.'))
    navigate('/')
  }

  return (
    <div className="flex min-h-dvh bg-beige/60">
      <DashboardSidebar open={navOpen} onClose={() => setNavOpen(false)} onLogout={onLogout} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader onMenu={() => setNavOpen(true)} onLogout={onLogout} />
        <div className="flex items-center gap-2 border-b border-gold/30 bg-gold-50 px-4 py-2 text-xs text-[#7a5f2b] sm:px-6 lg:px-8">
          <Info className="size-3.5 shrink-0" aria-hidden />
          {t(
            'Connected to the Qaryati API — every change is saved on the server, queued for review and written to the audit log.',
            'متصل بواجهة قريتي — يُحفظ كل تعديل على الخادم ويدخل قائمة المراجعة ويُسجَّل في سجل التغييرات.',
          )}
        </div>
        <main key={location.pathname} className="flex-1 animate-fade-in px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
