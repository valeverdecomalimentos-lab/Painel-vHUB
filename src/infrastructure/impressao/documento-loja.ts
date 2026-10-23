import { validarPerfilLoja, type PerfilLoja } from '@contracts/perfil-loja';
export type GrupoDocumentoLoja = Readonly<{
  titulo?: string;
  campos: readonly Readonly<{ rotulo: string; texto: string; atencao?: boolean }>[];
}>;
type CorpoDocumentoLoja = Readonly<{
  titulo: string;
  subtitulo: string;
  texto: string;
  grupos?: readonly GrupoDocumentoLoja[];
}>;
export function criarDocumentoLoja(
  perfil: PerfilLoja,
  corpo: CorpoDocumentoLoja,
  logo: string | null,
): string {
  const loja = validarPerfilLoja(perfil);
  const cozinha = corpo.grupos !== undefined;
  validarDocumento(corpo, logo);
  const cabecalho = montarCabecalho(loja, cozinha);
  const largura = loja.formatoImpressao === '80mm' ? '72mm' : '180mm';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
    <title>${escapar(corpo.titulo)} — ${escapar(loja.nomeLoja)}</title><style>
    body{font:12px Arial,sans-serif;color:#111;background:white;margin:0;width:${largura}}
    header{text-align:center;border-bottom:1px dashed;padding-bottom:12px}h1{font-size:20px}h2{font-size:16px}
    p{margin:4px 0}img{max-width:45mm;max-height:25mm;object-fit:contain}pre{white-space:pre-wrap;font:inherit;line-height:1.5;overflow-wrap:anywhere}
    footer{margin-top:16px;border-top:1px dashed;padding-top:8px;text-align:center}@page{margin:4mm}
    ${cozinha ? ESTILO_COZINHA : ''}
    </style></head><body><header${logo ? ' class="com-logo"' : ''}>${logo ? `<img alt="Logo da loja" src="${logo}">` : ''}<h1>${escapar(loja.nomeLoja)}</h1>${cabecalho}</header>
    <h2>${escapar(corpo.subtitulo)}</h2>${corpo.grupos ? renderizarGrupos(corpo.grupos) : `<pre>${escapar(corpo.texto)}</pre>`}
    <footer>${cozinha ? '<p>Via de produção · vHUB</p>' : `<p>${escapar(loja.mensagemRodape)}</p><p>vHUB</p>`}</footer></body></html>`;
}
function validarDocumento(corpo: CorpoDocumentoLoja, logo: string | null): void {
  if (
    JSON.stringify(corpo).length > 20000 ||
    corpo.texto.length > 16000 ||
    corpo.titulo.length > 100 ||
    corpo.subtitulo.length > 100
  )
    throw new Error('Documento excede limite.');
  if (
    logo &&
    (logo.length > 6_000_000 ||
      !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z\d+/]+={0,2}$/.test(logo))
  )
    throw new Error('Logo inválida.');
}
function montarCabecalho(loja: PerfilLoja, cozinha: boolean): string {
  return (
    cozinha
      ? [loja.whatsapp ? `WhatsApp: ${loja.whatsapp}` : loja.telefone]
      : [
          loja.documento,
          loja.endereco,
          loja.telefone ? `Telefone: ${loja.telefone}` : '',
          loja.whatsapp ? `WhatsApp: ${loja.whatsapp}` : '',
          loja.email,
          loja.horario,
        ]
  )
    .filter(Boolean)
    .map((t) => `<p>${escapar(t)}</p>`)
    .join('');
}
const ESTILO_COZINHA = `
  body{font-size:13px;line-height:1.3;overflow-wrap:anywhere}
  header{text-align:center;padding-bottom:2mm}header.com-logo{display:grid;grid-template-columns:auto 1fr;gap:0 3mm;align-items:center;text-align:left}
  header img{max-width:24mm;max-height:11mm;grid-row:1 / 3}header h1{font-size:13px;margin:0;line-height:1.2}
  header p{font-size:10px;margin:1mm 0 0}h2{font-size:13px;text-align:center;margin:2mm 0}
  section{border-top:1px dashed #555;margin-top:2.5mm;padding-top:2mm}
  h3{font-size:14px;margin:0 0 2mm}section p{margin:0 0 2mm;break-inside:avoid;white-space:pre-line}
  section strong{display:block;font-size:13px}section .atencao{border:2px solid black;padding:2mm;font-weight:700;margin:3mm 0}
  .atencao strong{font-size:15px}footer{font-size:10px;margin-top:2mm;padding-top:1mm}`;
function renderizarGrupos(grupos: readonly GrupoDocumentoLoja[]): string {
  return grupos
    .map(
      (g) =>
        `<section>${g.titulo ? `<h3>${escapar(g.titulo)}</h3>` : ''}${g.campos
          .map(
            (c) =>
              `<p${c.atencao ? ' class="atencao"' : ''}><strong>${escapar(c.rotulo)}</strong>${escapar(c.texto)}</p>`,
          )
          .join('')}</section>`,
    )
    .join('');
}
function escapar(texto: string): string {
  return texto.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}
