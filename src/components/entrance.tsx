import { site } from "@/lib/content";
import { Welcome } from "./welcome";
import { StepInside } from "./step-inside";

/**
 * The server-rendered entrance: the title card, then Ronan's line, what is
 * inside, and the way in — one screen each. Scrolling these walks the camera
 * down the shore path.
 */
export function Entrance() {
  return (
    <main className="entrance">
      <section className="entrance-section welcome-section">
        <Welcome />
      </section>

      <section className="entrance-section statement-section" id="intro">
        <div className="statement">
          <h2 className="statement-title">{site.profile.intro[0]}</h2>
        </div>
      </section>

      <section className="entrance-section statement-section" id="what">
        <div className="statement">
          {site.profile.intro.slice(1).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </section>

      <section className="entrance-section statement-section" id="door">
        <div className="statement">
          <p className="statement-cta">
            <StepInside />
          </p>
        </div>
      </section>
    </main>
  );
}
