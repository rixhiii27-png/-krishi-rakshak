import { Card, CardContent } from '@/components/ui/card';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';
import { useI18n } from '@/components/i18n-context';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center p-4">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-8 w-8 text-red-500 shrink-0" />
            <h1 className="text-2xl font-bold text-gray-900">
              404 — {t('common.notFoundTitle')}
            </h1>
          </div>

          <p className="text-sm text-gray-600 leading-relaxed">
            {t('common.notFoundDesc')}
          </p>

          <Link href="/" className="primary-button inline-flex items-center gap-2 text-sm">
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.backHome')}</span>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
