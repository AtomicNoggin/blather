import { minifyHtml } from './src/lib/htmlMinifier';

const nl = String.fromCharCode(10);

const cases: Array<[string, string, boolean?]> = [
 ['collapse text ws', '<p>hello&nbsp;&nbsp;' + nl + ' world</p>'],
 ['comment verbatim', '<div><!-- a b {{ x }} --><span>y</span></div>'],
 ['pre opaque', '<pre> a b ' + nl + ' c </pre>'],
 ['style compressed', '<style>.a { color: red;' + nl + ' } /* drop me */' + nl + '</style>'],
 ['cond body compressed', '<head><!--[if lt IE 9]>' + nl + ' <div> x y </div>' + nl + '<![endif]--></head>'],
 ['self-closing kept', '<br/><img src="a.png"/>'],
 [
 'xml mjml',
 '<mj-body>' + nl + ' <mj-section>' + nl + ' <mj-column>' + nl + ' text here' + nl + ' </mj-column>' + nl + ' </mj-section>' + nl + '</mj-body>',
 true,
 ],
];

for (const [name, input, xml] of cases) {
 console.log('===', name, '===');
 console.log(JSON.stringify(minifyHtml(input, xml? { xml: true } : {})));
}

try {
 minifyHtml('<script>x</script>');
 console.log('FAIL: should have thrown');
} catch {
 console.log('guard ok: throws on script');
}