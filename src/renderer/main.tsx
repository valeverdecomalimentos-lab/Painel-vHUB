import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/globals.css';

/**
 * Bootstrap do renderer. Sem regra de negócio — Fase 1 é Discovery (§101).
 * Existe para provar que a cadeia React + Tailwind + electron-vite está de pé.
 */

const container = document.getElementById('root');
if (container === null) throw new Error('Elemento #root não encontrado em index.html');

createRoot(container).render(
  <StrictMode>
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-foreground">
      <h1 className="text-2xl font-semibold tracking-tight">Painel vHUB</h1>
      <p className="text-sm text-muted-foreground">
        Fundação de engenharia pronta. Fase atual: Discovery.
      </p>
    </main>
  </StrictMode>,
);
