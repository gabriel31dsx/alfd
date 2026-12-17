export const STATUS_TEMPLATES = {
  international_complete: {
    title: 'Fluxo Internacional Completo',
    description: 'Rastreio internacional detalhado com 24 etapas (origem China → entrega Brasil).',
    events: ['Confirmado', 'Centro Preparação', 'Separação', 'Qualidade', 'Embalado', 'Etiqueta', 'Coletado Origem', 'Centro Origem', 'Documentação', 'Despacho', 'Embarque', 'Trânsito Internacional', 'Chegada Brasil', 'Centro Importação', 'Aduana', 'Liberado Aduana', 'Distribuição Nacional', 'Transporte Regional', 'Centro Regional', 'Separado Local', 'Transporte Entrega', 'Unidade Local', 'Saiu para Entrega', 'Entregue'],
  },
  prolonged: {
    title: 'Envio Prolongado',
    description: 'Fluxo longo com 14 eventos.',
    events: ['Postado', 'Coletado', 'Saiu da unidade de origem', 'Passando por centro de triagem', 'Chegou ao estado vizinho', 'Chegou perto de você', 'Em redistribuição', 'Unidade final', 'Saiu para Entrega', 'Retornou ao centro de distribuição', 'Entrega reprogramada', 'Saiu para Entrega (2ª tentativa)', 'Em rota final', 'Entregue'],
  },
  fast: {
    title: 'Envio Rápido',
    description: 'Entrega nacional padrão com 6 eventos.',
    events: ['Postado', 'Coletado', 'Em Trânsito', 'Centro de Distribuição', 'Saiu para Entrega', 'Entregue'],
  },
  intermediate: {
    title: 'Envio Intermediário',
    description: 'Fluxo intermediário com 10 eventos.',
    events: ['Postado', 'Coletado', 'Em Trânsito', 'Centro de Distribuição', 'Passando por triagem', 'Em redistribuição', 'Unidade final', 'Saiu para Entrega', 'Em rota final', 'Entregue'],
  },
};

export const STATUS_TEMPLATE_IDS = Object.keys(STATUS_TEMPLATES);
