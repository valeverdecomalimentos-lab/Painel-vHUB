import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PainelShell } from './components/painel-shell';
import './styles/globals.css';

function App(): React.JSX.Element {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    void window.painel.applicationInfo().then(
      (info) => {
        setVersion(info.version);
      },
      () => {
        setVersion('indisponível');
      },
    );
  }, []);

  return <PainelShell version={version} />;
}

const container = document.getElementById('root');
if (container === null) throw new Error('Elemento #root não encontrado em index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
