import { redirect } from "next/navigation";

import { auth } from "../../auth";
import { BrandLogo } from "../components/brand-logo";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) {
    redirect(
      session.user.mustChangePassword
        ? "/change-password"
        : "/workspace/support-desk",
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-6 py-12">
      <section
        aria-labelledby="login-title"
        className="ui-panel w-full max-w-md p-6 shadow-2xl shadow-black/40"
      >
        <div className="mb-6">
          <div className="mb-4">
            <BrandLogo priority size="lg" />
          </div>
          <p className="ui-kicker mb-2">TUUO</p>
          <h1 id="login-title" className="ui-title">
            CS Operations
          </h1>
          <p className="ui-subtitle">
            Sign in with your employee account.
          </p>
        </div>

        <LoginForm />
      </section>
    </main>
  );
}
