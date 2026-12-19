export function installationReviewBadge(invoice: {
  installation_executed?: boolean
  is_ready_for_review?: boolean
}): { status: 'pending' | 'completed'; label: string } | null {
  if (invoice.installation_executed === true) {
    return { status: 'completed', label: 'تم تنفيذ التركيب' }
  }

  if (invoice.is_ready_for_review === true) {
    return null
  }

  if (invoice.installation_executed === false || invoice.is_ready_for_review === false) {
    return { status: 'pending', label: 'الجهاز محجوز حتى يتم التركيب' }
  }

  return null
}
