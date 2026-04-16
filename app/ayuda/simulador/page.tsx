'use client';

import { MasterclassSimulator } from '@/components/ayuda/MasterclassSimulator';

/**
 * Simulador de Masterclass a Pantalla Completa
 * Esta página ofrece una experiencia de "tamaño real" del Host Studio
 * para propósitos educativos y de onboarding.
 */
export default function SimuladorMasterclassPage() {
  return (
    <main className="w-screen h-screen overflow-hidden bg-black">
      <MasterclassSimulator />
    </main>
  );
}
