import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { HandoffForm, type HandoffFormValues } from "../components/HandoffForm";
import { StatePill, useToast } from "../components/bits";
import { FlightPath } from "../components/Graphics";
import { createHandoff } from "../lib/api";
import { rememberName, rememberedName, saveHandoff } from "../lib/store";

export default function Home() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function create(v: HandoffFormValues) {
    setBusy(true);
    try {
      const r = await createHandoff(v);
      rememberName(v.senderName);
      saveHandoff({ slug: r.slug, key: r.sender_key, title: v.title, createdAt: new Date().toISOString() });
      navigate(`/t/${r.slug}/manage?new=1`);
    } catch (e) {
      toast.show((e as Error).message, true);
      setBusy(false);
    }
  }

  return (
    <div className="home">
      <div className="home-bg" aria-hidden />
      <section className="home-intro">
        <div className="eyebrow">One task · one link</div>
        <h1 className="hero-title" style={{ marginTop: 14 }}>
          Stop asking<br />for <em>updates</em>
        </h1>
        <p className="lede">
          Hand someone a task with one link. They tap where it stands. You see it live, and Raven chases the silence for you.
        </p>
      </section>
      <section className="card home-form" aria-labelledby="new-h">
        <h2 id="new-h" className="card-title" style={{ fontSize: 22, marginBottom: 18 }}>New handoff</h2>
        <HandoffForm
          initial={{ title: "", receiverName: "", dueAt: null, details: "", senderName: rememberedName() }}
          submitLabel="Create link →"
          busy={busy}
          onSubmit={create}
        />
      </section>
      <section className="home-more" aria-label="How it works">
        <FlightPath />
        <ol className="steps">
          <li><span className="n">1</span><span><b>Create a handoff.</b> A title, a name, a deadline.</span></li>
          <li><span className="n">2</span><span><b>Send the link</b> on WhatsApp or anywhere. They need no account and no app.</span></li>
          <li><span className="n">3</span><span><b>They tap one state,</b> with an optional note or file.</span></li>
          <li><span className="n">4</span><span><b>You get a ping</b> only when something changes, and a reminder goes out if nothing moves.</span></li>
        </ol>
        <div className="preview-states" aria-hidden>
          <StatePill state="got_it" />
          <StatePill state="in_progress" />
          <StatePill state="blocked" />
          <StatePill state="done" />
        </div>
      </section>
      {toast.node}
    </div>
  );
}
