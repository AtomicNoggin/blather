/**
 * The starter document try-it-live loads on boot, plus a small template
 * catalogue for the toolbar's "templates" menu. Templates are stored as
 * plain strings so the wrapper can populate a <select> / dropdown freely.
 */

export const SAMPLE_MJML = `<mjml>
 <mj-body background-color="#f4f4f4">
 <mj-section>
 <mj-column>
 <mj-image width="100px" src="https://mjml.io/assets/img/logo-small.png"></mj-image>
 <mj-text align="center" font-size="20px">Welcome to MJML 😊</mj-text>
 <mj-text align="center">
 Thank you for trying MJML, an email markup language made to reduce
 the pain of responsive email development.
 </mj-text>
 <mj-button background-color="#F63A4D" href="https://mjml.io">Our Website</mj-button>
 </mj-column>
 </mj-section>
 </mj-body>
</mjml>
`;

export interface EditorTemplate {
  id: string;
  label: string;
  source: string;
}

export const TEMPLATES: EditorTemplate[] = [
  { id: 'sample', label: 'Welcome', source: SAMPLE_MJML },
  {
    id: 'simple-hero',
    label: 'Simple hero',
    source: `<mjml>
 <mj-body>
 <mj-hero background-color="#ffffff" mode="fixed-height" height="300px">
 <mj-text align="center" font-size="34px">Hero headline</mj-text>
 <mj-button>Call to action</mj-button>
 </mj-hero>
 </mj-body>
</mjml>
`,
  },
  {
    id: 'two-columns',
    label: 'Two columns',
    source: `<mjml>
 <mj-body>
 <mj-section>
 <mj-column>
 <mj-text>Left column</mj-text>
 </mj-column>
 <mj-column>
 <mj-text>Right column</mj-text>
 </mj-column>
 </mj-section>
 </mj-body>
</mjml>
`,
  },
];
