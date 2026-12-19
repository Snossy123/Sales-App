import { describe, expect, it } from 'vitest'
import { installationReviewBadge } from './installationReviewStatus'

describe('installationReviewBadge', () => {
  it('shows reserved until installation when review is still blocked', () => {
    expect(
      installationReviewBadge({
        installation_executed: false,
        is_ready_for_review: false,
      }),
    ).toEqual({
      status: 'pending',
      label: 'الجهاز محجوز حتى يتم التركيب',
    })
  })

  it('shows installation completed after execution', () => {
    expect(
      installationReviewBadge({
        installation_executed: true,
        is_ready_for_review: true,
      }),
    ).toEqual({
      status: 'completed',
      label: 'تم تنفيذ التركيب',
    })
  })

  it('does not claim installation or reservation when review is already ready', () => {
    expect(
      installationReviewBadge({
        installation_executed: false,
        is_ready_for_review: true,
      }),
    ).toBeNull()
  })
})
