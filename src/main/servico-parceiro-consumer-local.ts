import { join } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import { criarServidorHttpParceiroConsumer } from '@infrastructure/consumer/http-parceiro-consumer';
import { PublicacaoPedidoConsumerSqlite } from '@infrastructure/consumer/publicacao-pedido-consumer-sqlite';
import { ReconciliacaoPedidoConsumerSqlite } from '@infrastructure/consumer/reconciliacao-pedido-consumer-sqlite';
import { criarOperacoesParceiroConsumer } from './operacoes-parceiro-consumer';
import type { EstadoServicoParceiroConsumer } from '@contracts/configuracao-parceiro-consumer';

const PORTA_LOCAL = 18167;
const ENDERECO_LOCAL = '127.0.0.1';

export class ServicoParceiroConsumerLocal {
  private servidor: Server | null = null;
  private publicacoes: PublicacaoPedidoConsumerSqlite | null = null;
  private reconciliacao: ReconciliacaoPedidoConsumerSqlite | null = null;
  private transicao: Promise<unknown> = Promise.resolve();
  private ultimaConsultaEm: string | null = null;
  private chamadas = { polling: 0, detalhe: 0, status: 0, retornoDetalhe: 0 };

  constructor(
    private readonly caminhoBanco: string,
    private readonly credenciais: CredencialParceiroConsumerSqlite,
    private readonly lojaAtiva: () => Promise<string>,
    private readonly porta = PORTA_LOCAL,
  ) {}

  estado(): EstadoServicoParceiroConsumer {
    if (!this.servidor?.listening) return { ativo: false, urls: null };
    const porta = (this.servidor.address() as AddressInfo).port;
    const base = `http://${ENDERECO_LOCAL}:${String(porta)}`;
    return {
      ativo: true,
      ...(this.ultimaConsultaEm ? { ultimaConsultaEm: this.ultimaConsultaEm } : {}),
      chamadas: { ...this.chamadas },
      urls: {
        polling: `${base}/api/Polling`,
        detalhe: `${base}/api/Order`,
        status: `${base}/api/Order`,
        retornoDetalhe: `${base}/api/InfoOrderDetail`,
      },
    };
  }

  iniciar(): Promise<EstadoServicoParceiroConsumer> {
    return this.serializar(async () => {
      if (this.servidor?.listening) return this.estado();
      const loja = await this.lojaAtiva();
      const credencial = await this.credenciais.estado(loja);
      if (!credencial.configurada || credencial.revogada)
        throw new Error('Emita um token ativo para esta loja antes de iniciar o serviço.');
      return this.abrir();
    });
  }

  parar(): Promise<EstadoServicoParceiroConsumer> {
    return this.serializar(async () => {
      const servidor = this.servidor;
      const publicacoes = this.publicacoes;
      const reconciliacao = this.reconciliacao;
      this.servidor = null;
      this.publicacoes = null;
      this.reconciliacao = null;
      this.ultimaConsultaEm = null;
      this.chamadas = { polling: 0, detalhe: 0, status: 0, retornoDetalhe: 0 };
      try {
        if (servidor)
          await new Promise<void>((resolve, reject) => {
            servidor.close((erro) => {
              if (erro) reject(erro);
              else resolve();
            });
          });
      } finally {
        await Promise.all([publicacoes?.encerrar(), reconciliacao?.encerrar()]);
      }
      return this.estado();
    });
  }

  async encerrar(): Promise<void> {
    await this.parar();
  }

  private async abrir(): Promise<EstadoServicoParceiroConsumer> {
    this.chamadas = { polling: 0, detalhe: 0, status: 0, retornoDetalhe: 0 };
    const publicacoes = new PublicacaoPedidoConsumerSqlite(this.caminhoBanco);
    let reconciliacao: ReconciliacaoPedidoConsumerSqlite | null = null;
    try {
      reconciliacao = new ReconciliacaoPedidoConsumerSqlite(this.caminhoBanco);
      const resolver = {
        resolver: async (chave: string) => {
          const loja = await this.credenciais.resolver(chave);
          if (loja === null || loja !== (await this.lojaAtiva())) return null;
          this.ultimaConsultaEm = new Date().toISOString();
          return loja;
        },
      };
      const operacoes = criarOperacoesParceiroConsumer(resolver, publicacoes, reconciliacao);
      const servidor = criarServidorHttpParceiroConsumer(operacoes, (rota) => {
        this.chamadas[rota] += 1;
      });
      await new Promise<void>((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(this.porta, ENDERECO_LOCAL, () => {
          servidor.removeListener('error', reject);
          resolve();
        });
      });
      this.servidor = servidor;
      this.publicacoes = publicacoes;
      this.reconciliacao = reconciliacao;
      return this.estado();
    } catch (erro) {
      await Promise.allSettled([publicacoes.encerrar(), reconciliacao?.encerrar()]);
      throw erro;
    }
  }

  private serializar<T>(operacao: () => Promise<T>): Promise<T> {
    const atual = this.transicao.then(operacao, operacao);
    this.transicao = atual.catch(() => undefined);
    return atual;
  }
}

export function caminhoBancoParceiroConsumer(diretorioUsuario: string): string {
  return join(diretorioUsuario, 'parceiro-consumer.sqlite');
}
