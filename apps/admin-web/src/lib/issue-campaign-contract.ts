import 'server-only'

type Snapshot = {
  contractId: string
  partner: { representative: string; tradeName: string; cnpj: string; address: string }
  items: { name: string; price_cents: number }[]
  schedule: { day: number; start: string; end: string }[]
}

const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export async function issueCampaignContract(email: string, snapshot: Snapshot) {
  const key = process.env.CLAW_CONTRACTS_API_KEY
  if (!key) throw new Error('Configure a chave de contratos do ClaW no servidor.')
  const { partner, items, schedule } = snapshot
  const response = await fetch('https://portal.clawtobusiness.com/api/v1/contracts', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      template_id: '70183081-d71c-4e8f-a53e-c35538d7fdaf',
      reference: 'maisum-' + snapshot.contractId,
      signer: { name: partner.representative, email },
      fields: { custom: {
        estabelecimento: partner.tradeName,
        cnpj_parceiro: partner.cnpj,
        endereco_unidade: partner.address,
        representante_parceiro: partner.representative,
        itens_precos: items.map(item => item.name + ' — ' + money.format(item.price_cents / 100)).join('; '),
        dias_horarios: schedule.map(slot => weekdays[slot.day] + ' das ' + slot.start + ' às ' + slot.end).join('; '),
      } },
    }),
  })
  if (!response.ok) throw new Error('O ClaW recusou a emissão (HTTP ' + response.status + ').')
  const data = await response.json()
  if (!data.contract?.id || data.contract.reference !== 'maisum-' + snapshot.contractId)
    throw new Error('O ClaW não confirmou o contrato.')
  return { id: data.contract.id as string, status: data.contract.status as string, emailOk: data.email?.ok as boolean | undefined }
}

