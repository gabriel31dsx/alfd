import { readFileSync } from 'node:fs';

const nfeLogo = readFileSync(new URL('../assets/nota-fiscal-eletronica.jpg', import.meta.url));

function pdfText(value) {
  return String(value ?? '')
    .replace(/[^\x20-\xFF]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function textLine(text, x, y, size = 8, font = 'F1') {
  return `BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(text)}) Tj ET\n`;
}

function box(x, y, width, height) {
  return `${x} ${y} ${width} ${height} re S\n`;
}

function line(x1, y1, x2, y2) {
  return `${x1} ${y1} m ${x2} ${y2} l S\n`;
}

function image(name, x, y, width, height) {
  return `q ${width} 0 0 ${height} ${x} ${y} cm /${name} Do Q\n`;
}

function cell({ x, y, width, height, label, value, valueSize = 9, valueFont = 'F2', labelSize = 6.5 }) {
  return [
    box(x, y, width, height),
    label ? textLine(label, x + 3, y + height - 10, labelSize) : '',
    value ? textLine(value, x + 3, y + 7, valueSize, valueFont) : '',
  ].join('');
}

function fitText(value, length) {
  const text = String(value ?? '');
  return text.length > length ? `${text.slice(0, Math.max(0, length - 3))}...` : text;
}

function digits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function invoiceDate(date = new Date()) {
  return date.toLocaleDateString('pt-BR');
}

function invoiceTime(date = new Date()) {
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function addressLine(company) {
  return [
    company.street,
    company.number && `n. ${company.number}`,
    company.district,
    [company.city, company.state].filter(Boolean).join(' - '),
    company.zipCode && `CEP ${company.zipCode}`,
  ].filter(Boolean).join(', ');
}

function moneyNumber(value) {
  const raw = String(value ?? '').replace(/[^\d,.-]/g, '');
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const number = Number(normalized) || 0;
  return number.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function accessKey(company, order) {
  const seed = `${digits(company.cnpj)}${digits(order.id)}${Date.now()}`.padEnd(44, '0');
  return seed.slice(0, 44);
}

function protocolNumber(order) {
  return digits(order.id).padEnd(15, '0').slice(0, 15);
}

export function createInvoicePdf({ company, order }) {
  const now = new Date();
  const total = moneyNumber(order.value);
  const cnpj = digits(company.cnpj);
  const invoiceNumber = digits(order.id).padEnd(8, '0').slice(0, 8);
  const emitterAddress = addressLine(company);
  const cityUf = [company.city, company.state].filter(Boolean).join(' - ');
  const key = accessKey(company, order);
  const commands = [];

  commands.push('0.5 w\n');
  commands.push(box(40, 778, 430, 48));
  commands.push(line(40, 802, 470, 802), line(140, 778, 140, 802));
  commands.push(textLine('RECEBEMOS OS PRODUTOS E SERVIÇOS CONSTANTES NA NOTA FISCAL INDICADA AO LADO', 43, 812, 7));
  commands.push(textLine(`EMISSOR: ${fitText(company.legalName, 58)}`, 43, 804, 7));
  commands.push(textLine('DATA DE RECEBIMENTO', 43, 790, 6.5));
  commands.push(textLine('IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', 145, 790, 6.5));
  commands.push(box(470, 778, 85, 48));
  commands.push(image('Im1', 495, 793, 34, 34));
  commands.push(textLine(`Nº ${invoiceNumber}`, 486, 794, 8, 'F2'));
  commands.push(textLine('Série 1', 496, 784, 8, 'F2'));
  commands.push(line(40, 773, 555, 773));

  commands.push(box(40, 675, 515, 90), line(130, 675, 130, 765), line(250, 675, 250, 765), line(335, 675, 335, 765));
  commands.push(image('Im1', 52, 687, 66, 66));
  commands.push(textLine(company.legalName, 144, 726, 7, 'F2'));
  commands.push(textLine(company.street || '', 153, 716, 7));
  commands.push(textLine(`${company.district || ''} - ${company.zipCode || ''}`, 150, 707, 7));
  commands.push(textLine(`${cityUf}`, 158, 698, 7));
  commands.push(textLine('DANFE', 272, 736, 13, 'F2'));
  commands.push(textLine('DOCUMENTO AUXILIAR DA', 260, 722, 6));
  commands.push(textLine('NOTA FISCAL ELETRONICA', 259, 715, 6));
  commands.push(textLine('0 - ENTRADA', 259, 704, 6));
  commands.push(textLine('1 - SAIDA', 259, 697, 6));
  commands.push(box(314, 700, 14, 14), textLine('1', 319, 704, 7));
  commands.push(textLine(`Nº ${invoiceNumber}`, 267, 686, 7, 'F2'));
  commands.push(textLine('SÉRIE: 1', 274, 678, 7, 'F2'));
  commands.push(textLine('PÁGINA 1 DE 1', 270, 670, 6));
  commands.push(line(335, 740, 555, 740), line(335, 700, 555, 700), line(335, 675, 555, 675));
  commands.push(textLine('CONTROLE DO FISCO', 338, 752, 8));
  commands.push(textLine('CHAVE DE ACESSO', 338, 728, 8));
  commands.push(textLine(key.slice(0, 22).replace(/(\d{4})(?=\d)/g, '$1 '), 354, 716, 10, 'F2'));
  commands.push(textLine(key.slice(22).replace(/(\d{4})(?=\d)/g, '$1 '), 354, 704, 10, 'F2'));
  commands.push(textLine('Consulta de autenticidade no portal nacional da NF-e', 351, 689, 7));
  commands.push(textLine('www.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizada.', 347, 680, 7));

  commands.push(cell({ x: 40, y: 638, width: 300, height: 37, label: 'NATUREZA DA OPERAÇÃO', value: 'Venda de Mercadorias', valueSize: 12 }));
  commands.push(cell({ x: 340, y: 638, width: 215, height: 37, label: 'PROTOCOLO DE AUTORIZAÇÃO DE USO', value: `${protocolNumber(order)} ${invoiceDate(now)} ${invoiceTime(now)}`, valueSize: 10 }));
  commands.push(cell({ x: 40, y: 612, width: 170, height: 26, label: 'INSCRIÇÃO ESTADUAL', value: company.stateRegistration || 'ISENTO', valueSize: 10 }));
  commands.push(cell({ x: 210, y: 612, width: 170, height: 26, label: 'INSCRIÇÃO ESTADUAL DO SUBST. TRIB.', value: '', valueSize: 10 }));
  commands.push(cell({ x: 380, y: 612, width: 175, height: 26, label: 'CNPJ', value: cnpj, valueSize: 10 }));

  commands.push(textLine('DESTINATÁRIO/REMETENTE', 40, 601, 8, 'F2'));
  commands.push(cell({ x: 40, y: 574, width: 310, height: 27, label: 'NOME/RAZÃO SOCIAL', value: order.customer, valueSize: 10 }));
  commands.push(cell({ x: 350, y: 574, width: 110, height: 27, label: 'CNPJ/CPF', value: '', valueSize: 10 }));
  commands.push(cell({ x: 460, y: 574, width: 95, height: 27, label: 'DATA DE EMISSÃO', value: invoiceDate(now), valueSize: 10 }));
  commands.push(cell({ x: 40, y: 548, width: 220, height: 26, label: 'ENDEREÇO', value: order.email, valueSize: 8 }));
  commands.push(cell({ x: 260, y: 548, width: 120, height: 26, label: 'BAIRRO/DISTRITO', value: '', valueSize: 9 }));
  commands.push(cell({ x: 380, y: 548, width: 80, height: 26, label: 'CEP', value: '', valueSize: 9 }));
  commands.push(cell({ x: 460, y: 548, width: 95, height: 26, label: 'DATA DE ENTR./SAÍDA', value: '', valueSize: 9 }));
  commands.push(cell({ x: 40, y: 522, width: 120, height: 26, label: 'MUNICÍPIO', value: '', valueSize: 9 }));
  commands.push(cell({ x: 160, y: 522, width: 90, height: 26, label: 'FONE/FAX', value: '', valueSize: 9 }));
  commands.push(cell({ x: 250, y: 522, width: 60, height: 26, label: 'UF', value: '', valueSize: 9 }));
  commands.push(cell({ x: 310, y: 522, width: 150, height: 26, label: 'INSCRIÇÃO ESTADUAL', value: '', valueSize: 9 }));
  commands.push(cell({ x: 460, y: 522, width: 95, height: 26, label: 'HORA ENTR./SAÍDA', value: invoiceTime(now), valueSize: 9 }));

  commands.push(textLine('FATURA', 40, 512, 8, 'F2'));
  commands.push(cell({ x: 40, y: 486, width: 70, height: 24, label: 'NÚMERO', value: '001', valueSize: 10 }));
  commands.push(cell({ x: 110, y: 486, width: 75, height: 24, label: 'VENCIMENTO', value: invoiceDate(now), valueSize: 9 }));
  commands.push(cell({ x: 185, y: 486, width: 75, height: 24, label: 'VALOR', value: total, valueSize: 10 }));
  commands.push(cell({ x: 260, y: 486, width: 98, height: 24, label: 'NÚMERO', value: '', valueSize: 9 }));
  commands.push(cell({ x: 358, y: 486, width: 98, height: 24, label: 'VENCIMENTO', value: '', valueSize: 9 }));
  commands.push(cell({ x: 456, y: 486, width: 99, height: 24, label: 'VALOR', value: '', valueSize: 9 }));

  commands.push(textLine('CÁLCULO DO IMPOSTO', 40, 476, 8, 'F2'));
  const taxLabels = ['BASE DE CÁLC. DO ICMS', 'VALOR DO ICMS', 'BASE DE CÁLC. ICMS ST', 'VALOR DO ICMS ST', 'V. IMP. IMPORTAÇÃO', 'V. ICMS UF REMET.', 'VALOR DO FCP', 'VALOR DO PIS', 'V. TOTAL DE PRODUTOS'];
  taxLabels.forEach((label, index) => commands.push(cell({ x: 40 + index * 57.2, y: 448, width: 57.2, height: 28, label, value: index === 0 || index === 8 ? total : '0.00', valueSize: 9, labelSize: 4.7 })));
  const taxLabels2 = ['VALOR DO FRETE', 'VALOR DO SEGURO', 'DESCONTO', 'OUTRAS DESP.', 'VALOR DO IPI', 'V. ICMS UF DEST.', 'V. APROX. DO TRIBUTO', 'VALOR DA COFINS', 'V. TOTAL DA NOTA'];
  taxLabels2.forEach((label, index) => commands.push(cell({ x: 40 + index * 57.2, y: 420, width: 57.2, height: 28, label, value: index === 8 ? total : '0.00', valueSize: 9, labelSize: 4.7 })));

  commands.push(textLine('TRANSPORTADOR/VOLUMES TRANSPORTADOS', 40, 410, 8, 'F2'));
  commands.push(cell({ x: 40, y: 370, width: 210, height: 40, label: 'RAZÃO SOCIAL', value: 'JADVIA LOGÍSTICA', valueSize: 10 }));
  commands.push(cell({ x: 250, y: 370, width: 80, height: 40, label: 'FRETE POR CONTA', value: '0', valueSize: 11 }));
  commands.push(cell({ x: 330, y: 370, width: 55, height: 40, label: 'CÓDIGO ANTT', value: '', valueSize: 9 }));
  commands.push(cell({ x: 385, y: 370, width: 60, height: 40, label: 'PLACA', value: '', valueSize: 9 }));
  commands.push(cell({ x: 445, y: 370, width: 35, height: 40, label: 'UF', value: '', valueSize: 9 }));
  commands.push(cell({ x: 480, y: 370, width: 75, height: 40, label: 'CNPJ/CPF', value: cnpj, valueSize: 8 }));
  commands.push(cell({ x: 40, y: 344, width: 220, height: 26, label: 'ENDEREÇO', value: fitText(emitterAddress, 48), valueSize: 7 }));
  commands.push(cell({ x: 260, y: 344, width: 80, height: 26, label: 'MUNICÍPIO', value: company.city, valueSize: 9 }));
  commands.push(cell({ x: 340, y: 344, width: 50, height: 26, label: 'UF', value: company.state, valueSize: 9 }));
  commands.push(cell({ x: 390, y: 344, width: 165, height: 26, label: 'INSC. ESTADUAL', value: company.stateRegistration || '', valueSize: 9 }));
  commands.push(cell({ x: 40, y: 318, width: 100, height: 26, label: 'QUANTIDADE', value: '1', valueSize: 10 }));
  commands.push(cell({ x: 140, y: 318, width: 100, height: 26, label: 'ESPÉCIE', value: 'Volumes', valueSize: 10 }));
  commands.push(cell({ x: 240, y: 318, width: 80, height: 26, label: 'MARCA', value: '', valueSize: 9 }));
  commands.push(cell({ x: 320, y: 318, width: 90, height: 26, label: 'NUMERAÇÃO', value: '', valueSize: 9 }));
  commands.push(cell({ x: 410, y: 318, width: 75, height: 26, label: 'PESO BRUTO', value: '0.93', valueSize: 10 }));
  commands.push(cell({ x: 485, y: 318, width: 70, height: 26, label: 'PESO LÍQUIDO', value: '0.93', valueSize: 10 }));

  commands.push(textLine('DADOS DO PRODUTO/SERVIÇO', 40, 308, 8, 'F2'));
  const productCells = [
    [40, 280, 35, 'CÓDIGO', '001'],
    [75, 280, 110, 'DESCRIÇÃO DO PRODUTO/SERVIÇO', fitText(order.product, 24)],
    [185, 280, 40, 'NCM/SH', '95066200'],
    [225, 280, 25, 'CST', '060'],
    [250, 280, 35, 'CFOP', '5102'],
    [285, 280, 25, 'UN', 'PC'],
    [310, 280, 35, 'QTD.', '1'],
    [345, 280, 55, 'VLR.UNIT', total],
    [400, 280, 55, 'VLR.TOTAL', total],
    [455, 280, 45, 'BC ICMS', total],
    [500, 280, 55, 'VLR.ICMS', '0.00'],
  ];
  productCells.forEach(([x, y, width, label, value]) => commands.push(cell({ x, y, width, height: 24, label, value, valueSize: width < 40 ? 6.3 : 6.8, labelSize: 5.7 })));

  commands.push(textLine('CÁLCULO DO ISSQN', 40, 270, 8, 'F2'));
  commands.push(cell({ x: 40, y: 242, width: 130, height: 28, label: 'INSCRIÇÃO MUNICIPAL', value: '', valueSize: 10 }));
  commands.push(cell({ x: 170, y: 242, width: 145, height: 28, label: 'VALOR TOTAL DOS SERVIÇOS', value: '0.00', valueSize: 10 }));
  commands.push(cell({ x: 315, y: 242, width: 145, height: 28, label: 'BASE DE CÁLCULO DO ISSQN', value: '0.00', valueSize: 10 }));
  commands.push(cell({ x: 460, y: 242, width: 95, height: 28, label: 'VALOR DO ISSQN', value: '0.00', valueSize: 10 }));

  commands.push(textLine('DADOS ADICIONAIS', 40, 232, 8, 'F2'));
  commands.push(cell({ x: 40, y: 114, width: 295, height: 118, label: 'INFORMAÇÕES COMPLEMENTARES', value: `Rastreio: ${order.tracking}`, valueSize: 8, valueFont: 'F1' }));
  commands.push(textLine(`Gerado automaticamente com os dados fiscais cadastrados para ${company.legalName}.`, 43, 132, 7));
  commands.push(cell({ x: 335, y: 114, width: 220, height: 118, label: 'RESERVA AO FISCO', value: '', valueSize: 8 }));

  const stream = commands.join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << /Im1 6 0 R >> >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Type /XObject /Subtype /Image /Width 1200 /Height 1200 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${nfeLogo.length} >>\nstream\n${nfeLogo.toString('latin1')}\nendstream`,
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}
