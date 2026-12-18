import { GateForm } from "@/components/GateForm.tsx";

/**
 * The one page reachable without the booth code, which exists to ask for it.
 *
 * It says nothing about what is behind it. A stranger who finds the URL learns that a code exists and
 * nothing else, which is all a booth needs and all it should give away.
 */
export default function GatePage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4">
      <section className="panel panel-lit">
        <h1 className="panel-title text-magenta">
          <span>INSERT COIN</span>
          <span className="text-cyan">WIT</span>
        </h1>

        <div className="space-y-5 p-6">
          <p className="text-sm text-muted">
            This arcade is running at the NTU Women in Tech booth. Enter the code from the stand to
            play.
          </p>

          <GateForm />
        </div>
      </section>
    </main>
  );
}
