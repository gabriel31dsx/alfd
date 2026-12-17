import QRCode from 'qrcode';

const API = 'https://api.pluggoutech.com/api';

const statusOf = (status) => {
  if (status === 'paid') return 'paid';
  if (['failed', 'canceled', 'refunded', 'chargeback'].includes(status)) {
    return 'failed';
  }
  return 'pending';
};

export class PluggouGateway {
  provider = 'pluggou';
  label = 'Pluggou';
  methods = ['pix'];
  trustWebhook = true;

  constructor({ fetchImpl = globalThis.fetch, mock = process.env.PLUGGOU_MOCK !== 'false' } = {}) {
    this.fetchImpl = fetchImpl;
    this.mock = mock;
  }

  async createPix(gateway, input) {
    const document = String(input.customer.document || '').replace(/\D/g, '');
    if (!document) {
      throw new Error('CPF/CNPJ é obrigatório na Pluggou');
    }

    const phone = String(input.customer.phone || '').replace(/\D/g, '');
    const payload = {
      payment_method: 'pix',
      amount: input.amount,
      buyer: {
        buyer_name: input.customer.name,
        buyer_document: document,
        ...(phone ? { buyer_phone: phone } : {}),
      },
    };

    if (this.mock) {
      const pixCopyPaste = `00020101021226800014br.gov.bcb.pix2562mock.pluggou/${input.reference}520400005303986540${input.amount}5802BR5909RastroCode6009Sao Paulo62070503***6304ABCD`;
      return {
        externalId: `plug_mock_${Date.now()}`,
        status: 'pending',
        pixCopyPaste,
        pixQrCode: await QRCode.toDataURL(pixCopyPaste, { width: 320, margin: 1 }),
        pixExpiresAt: null,
        providerPayload: payload,
      };
    }

    const transaction = await this.post(gateway, 'transactions', payload);
    if (!transaction?.pix?.emv) {
      throw new Error('Pluggou não devolveu o código Pix');
    }

    const pixCopyPaste = transaction.pix.emv;

    return {
      externalId: String(transaction.id ?? ''),
      status: statusOf(transaction.status),
      pixCopyPaste,
      pixQrCode: await QRCode.toDataURL(pixCopyPaste, { width: 320, margin: 1 }),
      pixExpiresAt: null,
    };
  }

  async getStatus() {
    return 'pending';
  }

  async post(gateway, path, body) {
    const response = await this.fetchImpl(`${API}/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Public-Key': gateway.publicKey,
        'X-Secret-Key': gateway.secretKey,
      },
      body: JSON.stringify(body),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.success || !payload.data) {
      throw new Error(payload?.message ?? 'Falha ao criar o pagamento na Pluggou');
    }

    return payload.data;
  }
}
