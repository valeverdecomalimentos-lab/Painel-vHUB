import { z } from 'zod';

const codigoProdutoParceiroConsumerSchema = z
  .string()
  .min(1)
  .max(256)
  .refine((v) => v.trim().length > 0);
export const textoIdentificadorParceiroConsumerSchema = z.string().min(1).max(256);
export const instanteParceiroConsumerSchema = z.iso.datetime({ offset: true });
export const valorParceiroConsumerSchema = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER);
const moedaParceiroConsumerSchema = z.string().regex(/^[A-Z]{3}$/u);
const textoOpcional = z.string().max(2000).nullish();

export const enderecoSaidaParceiroConsumerSchema = z.object({
  country: z.string().min(1).max(3),
  state: z.string().min(1).max(80),
  city: z.string().min(1).max(160),
  postalCode: z.string().min(1).max(24),
  streetName: z.string().min(1).max(240),
  streetNumber: z.string().min(1).max(40),
  neighborhood: z.string().min(1).max(160),
  complement: textoOpcional,
  reference: textoOpcional,
  formattedAddress: textoOpcional,
  coordinates: z
    .object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
    .nullish(),
});

export const clienteSaidaParceiroConsumerSchema = z.object({
  id: textoIdentificadorParceiroConsumerSchema,
  name: z.string().min(1).max(240),
  phone: z.object({
    number: z.string().min(1).max(80),
    localizer: z.string().min(1).max(80),
    localizerExpiration: instanteParceiroConsumerSchema,
  }),
  documentNumber: z.string().max(32).nullish(),
  ordersCountOnMerchant: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullish(),
  segmentation: z.string().max(160).nullish(),
});

const opcaoSaidaParceiroConsumerSchema = z.object({
  id: textoIdentificadorParceiroConsumerSchema.optional(),
  name: z.string().min(1).max(240),
  externalCode: codigoProdutoParceiroConsumerSchema,
  quantity: z.number().int().positive().max(1_000_000),
  unitPrice: valorParceiroConsumerSchema,
  price: valorParceiroConsumerSchema,
  unit: z.string().max(24).nullish(),
  ean: z.string().max(32).nullish(),
  index: z.number().int().nonnegative().optional(),
  addition: valorParceiroConsumerSchema.optional(),
});

export const itemSaidaParceiroConsumerSchema = z.object({
  id: textoIdentificadorParceiroConsumerSchema,
  name: z.string().min(1).max(240),
  externalCode: codigoProdutoParceiroConsumerSchema,
  quantity: z.number().int().positive().max(1_000_000),
  unitPrice: valorParceiroConsumerSchema,
  totalPrice: valorParceiroConsumerSchema,
  observations: textoOpcional,
  imageUrl: z.url({ protocol: /^https?$/u }).nullish(),
  options: z.array(opcaoSaidaParceiroConsumerSchema).max(100).nullish(),
  index: z.number().int().nonnegative().optional(),
  unit: z.string().max(24).nullish(),
  ean: z.string().max(32).nullish(),
  price: valorParceiroConsumerSchema.optional(),
  uniqueId: textoIdentificadorParceiroConsumerSchema.optional(),
  optionsPrice: valorParceiroConsumerSchema.optional(),
  addition: valorParceiroConsumerSchema.optional(),
});

export const pagamentosSaidaParceiroConsumerSchema = z.object({
  pending: valorParceiroConsumerSchema,
  prepaid: valorParceiroConsumerSchema.optional(),
  methods: z
    .array(
      z.object({
        method: z.string().min(1).max(80),
        type: z.string().min(1).max(80),
        currency: moedaParceiroConsumerSchema,
        value: valorParceiroConsumerSchema,
        prepaid: z.boolean().optional(),
        card: z.object({ brand: z.string().min(1).max(80) }).nullish(),
        cash: z.object({ changeFor: valorParceiroConsumerSchema }).nullish(),
      }),
    )
    .min(1)
    .max(20),
});

export const dinheiroRetornoParceiroConsumerSchema = z.object({
  Value: valorParceiroConsumerSchema,
  Currency: moedaParceiroConsumerSchema,
});

const opcaoRetornoParceiroConsumerSchema = z.object({
  Id: z.string().min(1).max(4096),
  Name: z.string().min(1).max(240),
  ExternalCode: codigoProdutoParceiroConsumerSchema,
  Quantity: z.number().positive().max(1_000_000),
  UnitPrice: dinheiroRetornoParceiroConsumerSchema,
  TotalPrice: dinheiroRetornoParceiroConsumerSchema,
  SubtotalPrice: dinheiroRetornoParceiroConsumerSchema.nullish(),
  SpecialInstructions: textoOpcional,
  Index: z.number().int().nonnegative().optional(),
  Unit: z.string().max(24).nullish(),
  Ean: z.string().max(32).nullish(),
});

export const itemRetornoParceiroConsumerSchema = z.object({
  ...opcaoRetornoParceiroConsumerSchema.shape,
  OptionsPrice: dinheiroRetornoParceiroConsumerSchema.nullish(),
  Options: z.array(opcaoRetornoParceiroConsumerSchema).max(100).nullish(),
});

export const pagamentosRetornoParceiroConsumerSchema = z.object({
  Prepaid: valorParceiroConsumerSchema,
  Pending: valorParceiroConsumerSchema,
  Methods: z
    .array(
      z.object({
        Value: valorParceiroConsumerSchema,
        Currency: moedaParceiroConsumerSchema,
        Type: z.enum(['PREPAID', 'PENDING']),
        Method: z.enum([
          'CREDIT',
          'DEBIT',
          'MEAL_VOUCHER',
          'FOOD_VOUCHER',
          'DIGITAL_WALLET',
          'PIX',
          'CASH',
          'CREDIT_DEBIT',
          'COUPON',
          'REDEEM',
          'PREPAID_REDEEM',
          'OTHER',
        ]),
        Brand: z.string().max(80).nullish(),
        MethodInfo: textoOpcional,
        Transaction: z
          .object({
            AuthorizationCode: z.string().max(256).nullish(),
            AcquirerDocument: z.string().max(32).nullish(),
          })
          .nullish(),
        ChangeFor: valorParceiroConsumerSchema.nullish(),
      }),
    )
    .min(1)
    .max(20),
});

export const clienteRetornoParceiroConsumerSchema = z.object({
  Id: textoIdentificadorParceiroConsumerSchema,
  Name: z.string().min(1).max(240),
  Phone: z.object({ Number: z.string().min(1).max(80), Extension: z.string().max(80).nullish() }),
  OrdersCountOnMerchant: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  DocumentNumber: z.string().max(32).nullish(),
  Email: z.string().max(254).nullish(),
});

export const entregaRetornoParceiroConsumerSchema = z.object({
  DeliveredBy: z.string().min(1).max(80),
  EstimatedDeliveryDateTime: instanteParceiroConsumerSchema,
  DeliveryDateTime: instanteParceiroConsumerSchema.nullish(),
  PickupCode: z.string().max(80).nullish(),
  DeliveryAddress: z.object({
    Country: z.string().min(1).max(3),
    State: z.string().min(1).max(80),
    City: z.string().min(1).max(160),
    District: z.string().min(1).max(160),
    Street: z.string().min(1).max(240),
    Number: z.string().min(1).max(40),
    PostalCode: z.string().min(1).max(24),
    Complement: textoOpcional,
    Reference: textoOpcional,
    FormattedAddress: textoOpcional,
    Coordinates: z
      .object({ Latitude: z.number().min(-90).max(90), Longitude: z.number().min(-180).max(180) })
      .nullish(),
  }),
});
