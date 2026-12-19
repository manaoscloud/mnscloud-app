/** Portuguese defaults used for a new store until the operator edits the legal text. */
export function saleStoreTermsDefault(storeName = 'Loja virtual'): string {
  return `Termos de compra da ${storeName}\n\nO consumidor pode exercer o direito de arrependimento em até 7 dias corridos após o recebimento, conforme o Código de Defesa do Consumidor (CDC). Informações de preço, pagamento, entrega, troca e atendimento serão apresentadas antes da confirmação do pedido.`;
}

export function saleStorePrivacyDefault(storeName = 'Loja virtual', contact = 'o canal de atendimento informado na loja'): string {
  return `Aviso de privacidade da ${storeName}\n\nTratamos os dados necessários para processar pedidos, pagamentos e atendimento, observando a LGPD. Para dúvidas ou solicitações sobre seus dados, use ${contact}.`;
}
