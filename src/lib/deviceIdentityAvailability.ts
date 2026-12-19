import { api } from '../api/client'

export async function assertCheckoutIdentitiesAvailable(
  contractKind: string | undefined,
  lines: Array<{ line_type?: string; serial_number?: string; sim_number?: string }>,
  excludeInvoiceId?: number,
): Promise<void> {
  if (contractKind && contractKind !== 'new_contract') return

  for (const line of lines) {
    if ((line.line_type ?? 'device') !== 'device') continue
    const serial = line.serial_number?.trim()
    const sim = line.sim_number?.trim()
    if (!serial && !sim) continue

    await api.get('/sales-invoices/identity-availability', {
      params: {
        serial_number: serial || undefined,
        sim_number: sim || undefined,
        exclude_invoice_id: excludeInvoiceId,
      },
    })
  }
}
