import { useCallback, useEffect, useRef, useState } from 'react';
import type { PainelCampanhas, ResumoCampanha } from '@contracts/campanhas';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';

export function useCampanhas() {
  const [painel, setPainel] = useState<PainelCampanhas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ativo = useRef(true);
  const carregar = useCallback(async () => {
    try {
      const r = await window.painel.campanhas.consultar();
      if (!ativo.current) return;
      if (r.ok) setPainel(r.valor);
      else setErro(r.erro.mensagem);
    } catch {
      if (ativo.current) setErro('Não foi possível consultar as campanhas.');
    }
  }, []);
  useEffect(() => {
    ativo.current = true;
    void carregar();
    const timer = setInterval(() => {
      void carregar();
    }, 3000);
    return () => {
      ativo.current = false;
      clearInterval(timer);
    };
  }, [carregar]);
  async function executar(
    acao: () => Promise<ResultadoOperacao<ResumoCampanha>>,
    receber?: (c: ResumoCampanha) => void,
  ) {
    setOcupado(true);
    setErro(null);
    try {
      const r = await acao();
      if (!ativo.current) return;
      if (r.ok) receber?.(r.valor);
      else setErro(r.erro.mensagem);
      await carregar();
    } catch {
      if (ativo.current)
        setErro('Resultado não confirmado. Atualize a lista antes de repetir a operação.');
    } finally {
      if (ativo.current) setOcupado(false);
    }
  }
  return { painel, erro, ocupado, executar, carregar };
}
