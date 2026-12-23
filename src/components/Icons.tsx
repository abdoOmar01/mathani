/**
 * The icons that every ayah's buttons repeat, drawn once in the root layout and named by the buttons
 * (<use href="#i-play">); .icon-play and .icon-bookmark in globals.css colour them.
 */
export function Icons() {
  return (
    <div hidden>
      <svg>
        <symbol id="i-play" viewBox="0 0 24 24">
          <path d="M8 5v14l11-7z" />
        </symbol>
        <symbol id="i-bookmark" viewBox="0 0 24 24">
          <path d="M6 3h12v18l-6-4.5L6 21z" />
        </symbol>
      </svg>
    </div>
  );
}

export const Icon = ({ name }: { name: "play" | "bookmark" }) => (
  <svg className={`icon-${name}`} aria-hidden>
    <use href={`#i-${name}`} />
  </svg>
);
