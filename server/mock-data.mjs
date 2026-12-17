import { randomUUID } from 'node:crypto';

const now = new Date().toISOString();

export const users = [
  {
    id: 'user-1',
    name: 'digitalbusiness777',
    email: 'contatoexpressobrasil@gmail.com',
    password: 'mjmXb5@EZgMyS5Q',
    createdAt: now,
  },
];

export const sessions = new Map();

export const orders = [
  {
    id: '#851672',
    customer: 'Gabriel Dias',
    email: 'diassilvag31@gmail.com',
    product: 'wdawdw',
    value: 'R$ 32,23',
    valueCents: 3223,
    date: '25/09/2026 21:44',
    tracking: 'JLSFQPN3E4BR',
    nfeStatus: 'Enviado',
    emailStatus: 'Enviado',
  },
  {
    id: '#601905',
    customer: 'Deivison Sateles Oliveira',
    email: 'deivisonoliveira366@gmail.com',
    product: 'Kit Best Seller - 11 Tipos de Queijos + Vinho Malbec Brinde',
    value: 'R$ 104,69',
    valueCents: 10469,
    date: '06/12/2025 10:10',
    tracking: 'DM6359697021BR',
    nfeStatus: 'Enviado',
    emailStatus: 'Enviado',
  },
  {
    id: '#601814',
    customer: 'Eliana Gerbis',
    email: 'elianagerbis@gmail.com',
    product: 'Cesta De Presente 3 Queijos + Vinho Merlot + Copa',
    value: 'R$ 64,71',
    valueCents: 6471,
    date: '06/12/2025 09:54',
    tracking: 'DM4007932921BR',
    nfeStatus: 'Enviado',
    emailStatus: 'Enviado',
  },
  {
    id: '#599151',
    customer: 'Jessica Faria Teixeira',
    email: 'jessicafariateixeira@gmail.com',
    product: 'Cesta especial, geléia, grissini e vinho Malbec',
    value: 'R$ 223,38',
    valueCents: 22338,
    date: '05/12/2025 21:16',
    tracking: 'DM9257003084BR',
    nfeStatus: 'Enviado',
    emailStatus: 'Enviado',
  },
  {
    id: '#585743',
    customer: 'César Augusto Dias Bassan',
    email: 'cesarbassan@gmail.com',
    product: 'Caixa de Presente com 8 Queijos Artesanais',
    value: 'R$ 109,66',
    valueCents: 10966,
    date: '03/12/2025 17:49',
    tracking: 'DM9210233815BR',
    nfeStatus: 'Enviado',
    emailStatus: 'Enviado',
  },
];

export const creditRows = [
  ['Recarga via PIX (pendente)', '+50', '25/09/2026 21:38'],
  ['Recarga via PIX', '+280', '22/11/2025 10:05'],
  ['Recarga via PIX', '+110', '21/11/2025 11:55'],
  ['Recarga via PIX', '+110', '20/11/2025 14:31'],
  ['Recarga via PIX', '+280', '18/11/2025 16:43'],
  ['Recarga via PIX', '+280', '16/11/2025 12:18'],
  ['Bônus de boas-vindas após verificação de email', '+10', '11/11/2025 01:19'],
].map(([description, credits, date], index) => ({
  id: `credit-${index + 1}`,
  description,
  credits,
  date,
  type: credits.startsWith('+') ? 'credit' : 'debit',
}));

export const rechargePackages = [
  { id: 'pkg-50', title: '50 créditos', description: 'Ideal para começar', price: 'R$ 79,00', amountCents: 7900, credits: 50 },
  { id: 'pkg-110', title: '100 + 10 bônus', description: 'Uso regular', price: 'R$ 149,00', amountCents: 14900, credits: 110 },
  { id: 'pkg-280', title: '250 + 30 bônus', description: 'Pacote popular', price: 'R$ 349,00', amountCents: 34900, credits: 280, tag: 'Popular' },
  { id: 'pkg-580', title: '500 + 80 bônus', description: 'Crescimento', price: 'R$ 649,00', amountCents: 64900, credits: 580, tag: 'Recomendado' },
  { id: 'pkg-1210', title: '1000 + 210 bônus', description: 'Máximo desempenho', price: 'R$ 1.190,00', amountCents: 119000, credits: 1210, tag: 'Escalado' },
];

export const pluggouGateway = {
  provider: 'pluggou',
  label: 'Pluggou',
  publicKey: process.env.PLUGGOU_PUBLIC_KEY || 'PAINEL_Public_mock',
  secretKey: process.env.PLUGGOU_SECRET_KEY || 'PAINEL_Private_mock',
  webhookSecret: process.env.PLUGGOU_WEBHOOK_CODE || 'mock-webhook-code',
  active: true,
};

export function createSession(user) {
  const token = randomUUID();
  sessions.set(token, { userId: user.id, createdAt: new Date().toISOString() });
  return token;
}

export function getUserByToken(token) {
  const session = sessions.get(token);
  if (!session) return null;
  return users.find((user) => user.id === session.userId) ?? null;
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isAdmin: Boolean(user.isAdmin),
  };
}
