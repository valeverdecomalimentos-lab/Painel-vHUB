type Registro = Readonly<Record<string, boolean | number | string | null>>;
export function montarEnderecoContatoConsumer(registro: Registro): string | undefined {
  const rua = campo(registro, 'endereco');
  if (!rua) return undefined;
  const endereco = [
    rua,
    campo(registro, 'numero'),
    campo(registro, 'complemento'),
    campo(registro, 'bairro'),
    campo(registro, 'cidade'),
    campo(registro, 'uf'),
    campo(registro, 'cep'),
    campo(registro, 'referencia'),
  ]
    .filter(Boolean)
    .join(', ');
  return endereco.length <= 240 &&
    !Array.from(endereco).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    ? endereco
    : undefined;
}
function campo(registro: Registro, nome: string): string {
  const valor = registro[nome];
  return typeof valor === 'string' ? valor.trim() : '';
}
