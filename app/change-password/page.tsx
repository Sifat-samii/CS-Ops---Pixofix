import { requireUser } from "../../lib/auth/guards";
import { BrandLogo } from "../components/brand-logo";
import { ChangePasswordForm } from "./change-password-form";

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPasswordChange: true });

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="ui-panel w-full max-w-md p-6 shadow-2xl shadow-black/40">
        <div className="mb-4">
          <BrandLogo priority size="md" />
        </div>
        <p className="ui-kicker">Secure your account</p>
        <h1 className="ui-title mt-2">Change password</h1>
        <p className="ui-subtitle">
          {user.mustChangePassword
            ? "Choose a unique password before entering the workspace."
            : "Update your account password."}
        </p>
        <ChangePasswordForm />
      </section>
    </main>
  );
}
