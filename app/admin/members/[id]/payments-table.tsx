import type { AdminPayment } from "@/lib/admin-member-page";
import { formatUtcDate } from "@/lib/messages";

const methodText: Record<string, string> = {
  stripe: "Stripe",
  bank_transfer: "Bank transfer",
  cash: "Cash",
  waived: "Waived by the board",
  manual: "Manual",
};

export function PaymentsTable({ payments }: { payments: AdminPayment[] }) {
  if (payments.length === 0) {
    return <p>No payments recorded.</p>;
  }
  return (
    <table>
      <thead>
        <tr>
          <th>Paid on</th>
          <th>Amount</th>
          <th>Method</th>
          <th>Bank reference</th>
        </tr>
      </thead>
      <tbody>
        {payments.map((payment, index) => (
          <tr key={`${payment.paidOn}-${index}`}>
            <td>
              {formatUtcDate(new Date(`${payment.paidOn}T00:00:00.000Z`))}
            </td>
            <td>
              {payment.amount} {payment.currency}
            </td>
            <td>{methodText[payment.method] ?? payment.method}</td>
            <td>{payment.bankReference ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
