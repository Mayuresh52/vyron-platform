import Field from "./Field";
import SelectField from "./SelectField";

// Amount, method and reference, shared by the renewal and payment forms.
export default function PaymentFields({ value, onChange, amountRequired = false }) {
  const set = (name) => (e) => onChange({ ...value, [name]: e.target.value });

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field
        label="Amount (\u20b9)"
        type="number"
        min="0.01"
        step="0.01"
        required={amountRequired}
        value={value.amount}
        onChange={set("amount")}
      />
      <SelectField label="Method" value={value.method} onChange={set("method")}>
        <option value="cash">Cash</option>
        <option value="upi">UPI</option>
        <option value="bank_transfer">Bank transfer</option>
      </SelectField>
      <Field label="Reference (optional)" value={value.reference} onChange={set("reference")} />
    </div>
  );
}