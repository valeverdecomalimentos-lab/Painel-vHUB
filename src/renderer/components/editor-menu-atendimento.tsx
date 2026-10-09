import {
  obterPreviaMenuAtendimento,
  type EntradaConfiguracaoAtendimento,
} from '@contracts/configuracao-atendimento';

type PersonalizacaoMenu = Pick<EntradaConfiguracaoAtendimento, 'saudacao' | 'rotulos'>;
type Props = Readonly<{
  nomeLoja: string;
  valor: PersonalizacaoMenu;
  onChange: (valor: PersonalizacaoMenu) => void;
}>;

const OPCOES = [
  ['cardapio', '1 — Cardápio'],
  ['delivery', '2 — Delivery e produtos'],
  ['duvidas_atendente', '3 — Atendente'],
  ['outros', '4 — Finanças e outras opções'],
] as const;

export function EditorMenuAtendimento({ nomeLoja, valor, onChange }: Props): React.JSX.Element {
  return (
    <fieldset className="mt-6 space-y-3 border-t border-border pt-4">
      <legend className="text-base font-semibold">Saudação e opções do menu</legend>
      <p className="text-sm text-muted-foreground">
        O cliente recebe a saudação e o menu na primeira interação. Os nomes são editáveis; os
        números e as funções das opções são mantidos. Campos vazios usam o padrão.
      </p>
      <label className="block text-sm" htmlFor="saudacao-atendimento">
        Saudação personalizada
      </label>
      <textarea
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id="saudacao-atendimento"
        maxLength={240}
        onChange={(evento) => {
          onChange({ ...valor, saudacao: evento.target.value });
        }}
        placeholder="Olá! Como podemos ajudar hoje?"
        value={valor.saudacao ?? ''}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {OPCOES.map(([codigo, titulo]) => (
          <label className="block text-sm" key={codigo}>
            {titulo}
            <input
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              maxLength={80}
              onChange={(evento) => {
                const rotulos = Object.fromEntries(
                  Object.entries(valor.rotulos ?? {}).filter(([chave]) => chave !== codigo),
                );
                onChange({
                  ...valor,
                  rotulos: {
                    ...rotulos,
                    ...(evento.target.value.trim() ? { [codigo]: evento.target.value } : {}),
                  },
                });
              }}
              placeholder="Usar nome padrão"
              value={valor.rotulos?.[codigo] ?? ''}
            />
          </label>
        ))}
      </div>
      <p className="text-sm font-medium">Prévia do menu enviado ao cliente</p>
      <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm font-sans">
        {criarPrevia(nomeLoja, valor)}
      </pre>
    </fieldset>
  );
}

function criarPrevia(nomeLoja: string, personalizacao: PersonalizacaoMenu): string {
  try {
    return obterPreviaMenuAtendimento({ ...personalizacao, nomeLoja });
  } catch (erro) {
    return erro instanceof Error ? erro.message : 'Revise a configuração do menu.';
  }
}
