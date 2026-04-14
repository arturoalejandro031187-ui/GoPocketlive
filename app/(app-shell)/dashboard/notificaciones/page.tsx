import { NotificationChannelSettings } from '@/components/notifications/NotificationChannelSettings';

export const metadata = {
  title: 'Avisos y push | GoPocket Live',
};

export default function DashboardNotificacionesPage() {
  return (
    <div className="min-h-0 flex-1 overflow-auto bg-gray-50 p-4 md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Avisos y push</h1>
          <p className="mt-1 text-sm text-gray-600">
            Activa notificaciones en el teléfono y elige si quieres recibir avisos por correo.
          </p>
        </div>
        <NotificationChannelSettings />
      </div>
    </div>
  );
}
