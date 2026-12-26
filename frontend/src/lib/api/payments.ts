import { apiRequest } from './client'
import type { PaymentStatus } from './bookings'

/** Exact read-only fields of PaymentSerializer. */
export type Payment = {
  id: number
  amount: string
  status: PaymentStatus
  transaction_id: string
  created_at: string
}

/**
 * POST /api/v1/bookings/{id}/pay/ — authenticated, owner-only.
 *
 * The mock gateway derives the amount from booking.total_price and ignores
 * client-supplied amounts/status/transaction IDs. Repeated calls for an
 * already paid booking return the original Payment record, so no idempotency
 * key is required by the backend.
 */
export function payForBooking(bookingId: number): Promise<Payment> {
  return apiRequest<Payment>(`/bookings/${bookingId}/pay/`, {
    method: 'POST',
    body: {},
  })
}
