export function FormError({ message }: { message?: string }) {
  return (
    <p aria-live="polite" className="text-sm text-danger">
      {message ?? ""}
    </p>
  );
}
