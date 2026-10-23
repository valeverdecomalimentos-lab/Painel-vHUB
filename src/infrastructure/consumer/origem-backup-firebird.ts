import { open } from 'node:fs/promises';

const MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function lerDataOrigemBackupFirebird(caminho: string): Promise<string | null> {
  const arquivo = await open(caminho, 'r');
  try {
    const cabecalho = Buffer.alloc(512);
    const { bytesRead } = await arquivo.read(cabecalho, 0, cabecalho.length, 0);
    return interpretarCabecalho(cabecalho.subarray(0, bytesRead));
  } finally {
    await arquivo.close();
  }
}

function interpretarCabecalho(cabecalho: Buffer): string | null {
  if (cabecalho[0] !== 0) return null;
  const atributos = new Map<number, Buffer>();
  let posicao = 1;
  while (posicao < cabecalho.length) {
    const atributo = cabecalho[posicao++];
    if (atributo === 0) return dataDoRegistro(atributos);
    const tamanho = cabecalho[posicao++];
    if (
      atributo === undefined ||
      atributo > 12 ||
      atributos.has(atributo) ||
      tamanho === undefined ||
      tamanho === 0 ||
      posicao + tamanho > cabecalho.length
    )
      return null;
    atributos.set(atributo, cabecalho.subarray(posicao, posicao + tamanho));
    posicao += tamanho;
  }
  return null;
}

function dataDoRegistro(atributos: ReadonlyMap<number, Buffer>): string | null {
  const formato = atributos.get(2);
  const volume = atributos.get(8);
  if (
    formato?.length !== 4 ||
    ![10, 11].includes(formato.readUInt32LE()) ||
    volume?.length !== 4 ||
    volume.readUInt32LE() !== 1 ||
    !atributos.has(7)
  )
    return null;
  return interpretarDataNativa(atributos.get(1)?.toString('latin1') ?? '');
}

function interpretarDataNativa(texto: string): string | null {
  const partes =
    /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\w{3}) ([ \d]\d) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/.exec(texto);
  if (!partes) return null;
  const [
    ,
    semana = '',
    mesNome = '',
    diaTexto = '',
    hora = '',
    minuto = '',
    segundo = '',
    ano = '',
  ] = partes;
  const mes = MESES.indexOf(mesNome);
  if (mes < 0 || Number(ano) < 2020) return null;
  const dia = diaTexto.trim().padStart(2, '0');
  const local = `${ano}-${String(mes + 1).padStart(2, '0')}-${dia}T${hora}:${minuto}:${segundo}`;
  return validarCalendario(local, semana);
}

function validarCalendario(local: string, semana: string): string | null {
  const instante = Date.parse(`${local}-03:00`);
  if (!Number.isFinite(instante)) return null;
  const calendario = new Date(instante - 3 * 60 * 60 * 1000);
  return calendario.toISOString().slice(0, 19) === local && DIAS[calendario.getUTCDay()] === semana
    ? new Date(instante).toISOString()
    : null;
}
