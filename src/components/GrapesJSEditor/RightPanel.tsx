// Inspector sidebar: Traits stacked above Styles, each scrolling on its own.
// These mount divs are filled by GrapesJS at init via appendTo selectors.
export function RightPanel() {
  return (
    <aside className="gjs-right" aria-label="Inspector">
      <section className="gjs-split-panel">
        <div id="gjs-traits" className="gjs-panel-body" aria-label="Traits" />
      </section>
      <section className="gjs-split-panel">
        <div id="gjs-styles" className="gjs-panel-body" aria-label="Styles" />
      </section>
    </aside>
  );
}
