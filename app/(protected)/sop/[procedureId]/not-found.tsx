import Link from "next/link";

export default function SopNotFound() {
  return (
    <section className="ui-panel p-6 text-center">
      <h1 className="ui-title">Procedure not found</h1>
      <p className="ui-subtitle mx-auto">This procedure does not exist or is not published for your role.</p>
      <Link className="ui-btn ui-btn-primary mx-auto mt-5 px-4 py-2" href="/sop">Back to SOP library</Link>
    </section>
  );
}
