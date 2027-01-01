import { Field } from "@/components/ui/page-kit";
import { inputCls } from "@/components/ui/styles";

interface NewPasswordFieldsProps {
  value: { password: string; confirm: string };
  onChange: (value: { password: string; confirm: string }) => void;
}

export function NewPasswordFields({ value, onChange }: NewPasswordFieldsProps) {
  return (
    <>
      <Field label="New password" hint="At least 8 characters">
        <input
          className={inputCls}
          type="password"
          required
          minLength={8}
          maxLength={100}
          autoComplete="new-password"
          value={value.password}
          onChange={(e) => onChange({ ...value, password: e.target.value })}
        />
      </Field>
      <Field label="Confirm new password">
        <input
          className={inputCls}
          type="password"
          required
          autoComplete="new-password"
          value={value.confirm}
          onChange={(e) => onChange({ ...value, confirm: e.target.value })}
        />
      </Field>
    </>
  );
}
