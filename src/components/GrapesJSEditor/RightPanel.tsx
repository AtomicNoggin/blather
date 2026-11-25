// Inspector sidebar: Traits stacked above Styles, each scrolling on its own.
// These mount divs are filled by GrapesJS at init via appendTo selectors.
export function RightPanel() {
  return (
    <aside className="right" aria-label="Inspector">
      <section className="split-panel">
        <div id="gjs-traits" className="panel-body" aria-label="Traits" />
      </section>
      <section className="split-panel">
        <div id="gjs-styles" className="panel-body" aria-label="Styles" />
      </section>
    </aside>
  );
}
