# Usage with Express.js
URL: /docs/v4/advanced/express

```jsx
import React from 'react';
import ReactPDF from '@react-pdf/renderer';

const pdfStream = await ReactPDF.renderToStream(<MyDocument />);
res.setHeader('Content-Type', 'application/pdf');
pdfStream.pipe(res);
pdfStream.on('end', () => console.log('Done streaming, response sent.'));
```


# Compatibility
URL: /docs/v4/compatibility

## Compatibility with Node.js

We currently test react-pdf against Node.js 18, 20, and 21 (latest minors), so these are the versions we recommend using. Chances are you may use react-pdf with older versions of Node.js as well, but we can't guarantee it will work as expected.

## Compatibility with Bun

While we don't officially support Bun, we have received reports that it works well with react-pdf.

## Compatibility with React

`@react-pdf/renderer` is compatible with React 16 (16.8.0 or later), React 17, React 18 and React 19 (since v4.1.0)

## Compatibility with Next.js

In general, you may use react-pdf with Next.js regardless of the version. However, before Next.js 14.1.1, Next.js (App Router) suffered from a bug that caused the Next.js server to crash when using react-pdf. If you encounter:

```text
TypeError: ba.Component is not a constructor
```

You should upgrade to Next.js 14.1.1 or later.

If that's not possible, update your Next.js config like this:

```js
const nextConfig = {
  // …
  experimental: {
    // …
    serverComponentsExternalPackages: ['@react-pdf/renderer'],
  },
};
```

## Compatibility with esbuild

If you are using esbuild to bundle your react-pdf application in ESM mode, you may encounter an error:

```text
__dirname is not defined in ES module scope
```

This is because our dependency, [Yoga layout](https://yogalayout.com/), uses `__dirname` in their code.

This will be fixed by the upcoming release of Yoga layout, but for now, you can work around this issue by using the `inject` option in esbuild.

Create a file called `cjs-shim.ts`:

```ts
import { createRequire } from 'node:module';
import path from 'node:path';
import url from 'node:url';

globalThis.require = createRequire(import.meta.url);
globalThis.__filename = url.fileURLToPath(import.meta.url);
globalThis.__dirname = path.dirname(__filename);
```

Then, add it to your `esbuild.ts`:

```ts
await esbuild.build({
  // …
  inject: ['cjs-shim.ts'],
});
```

And you should be good to go!






# Document
URL: /docs/v4/components/document

This component represents the PDF document itself. It _must_ be the root of your tree element structure, and under no circumstances should it be used as child of another react-pdf component. In addition, it should only have children of type `<Page />`.

```jsx
import { Document, Page, Text } from '@react-pdf/renderer';

const MyDocument = () => (
  <Document title="Invoice" author="Acme Inc.">
    <Page size="A4">
      <Text>First page</Text>
    </Page>
    <Page size="A4">
      <Text>Second page</Text>
    </Page>
  </Document>
);
```

## Valid props

| Prop name  |                               Description                               |                                      Type |       Default |
|------------|:-----------------------------------------------------------------------:|------------------------------------------:|--------------:|
| title      |               Sets title info on the document's metadata                |                                  _String_ |   _undefined_ |
| author     |               Sets author info on the document's metadata               |                                  _String_ |   _undefined_ |
| subject    |              Sets subject info on the document's metadata               |                                  _String_ |   _undefined_ |
| keywords   |        Sets keywords associated info on the document's metadata         |                                  _String_ |   _undefined_ |
| creator    |              Sets creator info on the document's metadata               |                                  _String_ | _"react-pdf"_ |
| producer   |              Sets producer info on the document's metadata              |                                  _String_ | _"react-pdf"_ |
| pdfVersion |                 Sets PDF version for generated document                 |                                  _String_ |       _"1.3"_ |
| conformance | Produces PDF/A output with the given conformance level. [See more](/docs/v4/components/document#conformance-type) | [PDFConformance](/docs/v4/components/document#conformance-type) |   _undefined_ |
| language   |                        Sets PDF default language                        |                                  _String_ |   _undefined_ |
| pageMode   |       Specifying how the document should be displayed when opened       |     [PageMode](/docs/v4/components/document#pagemode-type) |     _useNone_ |
| pageLayout |        This controls how (some) PDF viewers choose to show pages        | [PageLayout](/docs/v4/components/document#pagelayout-type) |  _singlePage_ |
| creationDate | Sets the creation date on the document's metadata | _Date_ | _undefined_ |
| modificationDate | Sets the modification date on the document's metadata | _Date_ | _undefined_ |
| ownerPassword | Sets an owner password on the document. Owner password is required for setting permissions | _String_ | _undefined_ |
| userPassword | Sets a user password on the document. When set, viewers will ask for the password before opening the file | _String_ | _undefined_ |
| permissions | Defines document permissions. Requires `ownerPassword` to be set. [See more](/docs/v4/components/document#permissions-type) | [Permissions](/docs/v4/components/document#permissions-type) | _undefined_ |
| onRender   | Callback after document renders. Receives document blob argument in web |                                _Function_ |   _undefined_ |

### PageMode type

`pageMode` prop can take one of the following values. Take into account some viewers might ignore this setting.

| Value          |                                   Description                                    |
|----------------|:--------------------------------------------------------------------------------:|
| useNone        |             Neither document bookmarks nor thumbnail images visible              |
| useOutlines    |                            Document bookmarks visible                            |
| useThumbs      |                             Thumbnail images visible                             |
| fullScreen     | Full-screen mode, with no menu bar, window controls, or any other window visible |
| useOC          |                       Optional content group panel visible                       |
| useAttachments |                            Attachments panel visible                             |

### Conformance type

`conformance` produces an archival PDF/A file: the document gets XMP conformance metadata and an sRGB OutputIntent, and `pdfVersion` defaults to what the chosen level requires (`1.4` for PDF/A-1, `1.7` for PDF/A-2 and PDF/A-3) unless you set it yourself.

| Value      |               Description               |
|------------|:---------------------------------------:|
| PDF/A-1    |  Alias of `PDF/A-1b`, based on PDF 1.4  |
| PDF/A-1b   |    PDF/A-1 level B conformance          |
| PDF/A-2    |  Alias of `PDF/A-2b`, based on PDF 1.7  |
| PDF/A-2b   |    PDF/A-2 level B conformance          |
| PDF/A-3    |  Alias of `PDF/A-3b`, based on PDF 1.7  |
| PDF/A-3b   |    PDF/A-3 level B conformance          |

Only b-level (visual appearance) conformance is supported. PDF/A requires every font to be embedded, so register your own fonts with `Font.register` — documents using the built-in standard 14 fonts will not fully validate.

### Permissions type

`permissions` prop accepts an object with the following optional boolean fields. All default to `true` when an owner password is set without specifying permissions.

| Value                  |                             Description                             |
|------------------------|:-------------------------------------------------------------------:|
| printing               |           Whether the user can print the document                   |
| modifying              |           Whether the user can modify the document                  |
| copying                |        Whether the user can copy text and images                    |
| annotating             |       Whether the user can add or modify annotations                |
| fillingForms           |           Whether the user can fill in form fields                  |
| contentAccessibility   | Whether content can be extracted for accessibility purposes         |
| documentAssembly       | Whether the user can assemble the document (insert, rotate, delete pages) |

### PageLayout type

`pageLayout` prop can take one of the following values. Take into account some viewers might ignore this setting.

| Value          |                              Description                               |
|----------------|:----------------------------------------------------------------------:|
| singlePage     |                       Display one page at a time                       |
| oneColumn      |                    Display the pages in one column                     |
| twoColumnLeft  | Display the pages in two columns, with odd numbered pages on the left  |
| twoColumnRight | Display the pages in two columns, with odd numbered pages on the right |
| twoPageLeft    |  Display the pages two at a time, with odd-numbered pages on the left  |
| twoPageRight   | Display the pages two at a time, with odd-numbered pages on the right  |



# Page
URL: /docs/v4/components/page

Represents single page inside the PDF documents, or a subset of them if using the wrapping feature. A `<Document />` can contain as many pages as you want, but ensures not rendering a page inside any component besides Document.

```jsx
import { Document, Page, Text } from '@react-pdf/renderer';

const MyDocument = () => (
  <Document>
    <Page size="A4" orientation="landscape" style={{ padding: 40 }}>
      <Text>A landscape A4 page with a 40pt margin</Text>
    </Page>
  </Document>
);
```

## Valid props

| Prop name   |                                                                                                         Description                                                                                                         |                                            Type |      Default |
|-------------|:---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------:|------------------------------------------------:|-------------:|
| size        | Defines page size. If _String_, must be one of the [available page sizes](https://github.com/diegomura/react-pdf/blob/master/packages/layout/src/page/getSize.ts). Height is optional, if ommited it will behave as "auto". |           _String_, _Array_, _Number_, _Object_ |       _"A4"_ |
| orientation |                                                                             Defines page orientation. _Valid values: "portrait" or "landscape"_                                                                             |                                        _String_ | _"portrait"_ |
| wrap        |                                                                          Enables page wrapping for this page. [See more](/docs/v4/advanced/page-wrapping)                                                                           |                                       _Boolean_ |       _true_ |
| style       |                                                                                          Defines page styles. [See more](/docs/v4/styling)                                                                                          |                               _Object_, _Array_ |  _undefined_ |
| debug       |                                                                          Enables debug mode on page bounding box. [See more](/docs/v4/advanced/debugging)                                                                           |                                       _Boolean_ |      _false_ |
| dpi         |                                                                                       Enables setting a custom DPI for page contents.                                                                                       |                                        _Number_ |         _72_ |
| id          |                                                                             Destination ID to be linked to. [See more](/docs/v4/advanced/document-navigation#destinations-v200)                                                                              |                                        _String_ |  _undefined_ |
| bookmark    |                                                                                 Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)                                                                                 | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) |  _undefined_ |



# View
URL: /docs/v4/components/view

The most fundamental component for building a UI and is designed to be nested inside other views and can have 0 to many children.

```jsx
import { View, Text } from '@react-pdf/renderer';

const Row = () => (
  <View style={{ flexDirection: 'row', gap: 10 }}>
    <View style={{ flex: 1, backgroundColor: '#eee', padding: 8 }}>
      <Text>Sidebar</Text>
    </View>
    <View style={{ flex: 2, padding: 8 }}>
      <Text>Content</Text>
    </View>
  </View>
);
```

## Valid props

| Prop name |                                  Description                                   |                                            Type |     Default |
|-----------|:------------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| wrap      | Enable/disable page wrapping for element. [See more](/docs/v4/advanced/page-wrapping)  |                                       _Boolean_ |      _true_ |
| style     |                   Defines view styles. [See more](/docs/v4/styling)                    |                               _Object_, _Array_ | _undefined_ |
| render    | Render dynamic content based on context. [See more](/docs/v4/advanced/dynamic-content) |                                      _Function_ | _undefined_ |
| debug     |    Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)    |                                       _Boolean_ |     _false_ |
| fixed     |   Render component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping)   |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| id        |       Destination ID to be linked to. [See more](/docs/v4/advanced/document-navigation#destinations-v200)       |                                        _String_ | _undefined_ |
| bookmark  |          Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)           | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |


# Image
URL: /docs/v4/components/image

A React component for displaying network or local (Node only) JPG or PNG images, as well as base64 encoded image strings.

```jsx
import { Image } from '@react-pdf/renderer';

const Logo = () => (
  <Image
    src="https://react-pdf.org/images/luke.jpg"
    style={{ width: 120, height: 120 }}
  />
);
```

## Valid props

| Prop name |                                 Description                                 |                                            Type |     Default |
|-----------|:---------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| src       |         Source of the image. [See more](/docs/v4/components/image#source-object)          |                                 _Source object_ | _undefined_ |
| source    |            Alias of _src_. [See more](/docs/v4/components/image#source-object)            |                                 _Source object_ | _undefined_ |
| style     |                  Defines view styles. [See more](/docs/v4/styling)                  |                               _Object_, _Array_ | _undefined_ |
| debug     |  Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)   |                                       _Boolean_ |     _false_ |
| fixed     | Renders component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping) |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| cache     |              Enables image caching between consecutive renders              |                                       _Boolean_ |      _true_ |
| srcSet    | Responsive image sources for resolution-based selection. E.g. `"small.jpg 300w, medium.jpg 600w"` | _String_ | _undefined_ |
| sizes     |              Display width used for `srcSet` source selection               |                            _String_, _Number_ | _undefined_ |
| bookmark  |         Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)         | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |

### Source object

Defines the source of an image. Can be in any of these four valid forms:

| Form type   |                                                             Description                                                             | Example                                                    |
|-------------|:-----------------------------------------------------------------------------------------------------------------------------------:|------------------------------------------------------------|
| String      |                                           Valid image URL or filesystem path (Node only)                                            | `www.react-pdf.org/test.jpg`                               |
| URL object  |                                       Enables to pass extra parameters on how to fetch images                                       | `{ uri: valid-url, method: 'GET', headers: {}, body: '', credentials: 'include' }` |
| Buffer      |                   Renders image directly from Buffer. Image format (png or jpg) will be guessed based on Buffer.                    | `Buffer`                                                   |
| Data buffer | Renders buffer image via the _data_ key. It's also recommended to provide the image _format_ so the engine knows how to proccess it | `{ data: Buffer, format: 'png' \| 'jpg' }`                 |
| Function    |                    A function that returns (can also return a promise that resolves to) any of the above formats                    | `() => String \| Promise<String>`                          |


# ImageBackground
URL: /docs/v4/components/image-background

A React component for displaying an image behind child content. It works like `Image` but acts as a container — any children are rendered on top of the image.

```jsx
import { ImageBackground, Text } from '@react-pdf/renderer';

const Cover = () => (
  <ImageBackground
    src="https://react-pdf.org/images/mountains.jpg"
    style={{ height: 200, padding: 24, justifyContent: 'flex-end' }}
  >
    <Text style={{ color: 'white', fontSize: 24 }}>Annual report</Text>
  </ImageBackground>
);
```

## Valid props

| Prop name  |                                 Description                                 |                                            Type |     Default |
|------------|:---------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| src        |         Source of the image. [See more](/docs/v4/components/image#source-object)          |                                 _Source object_ | _undefined_ |
| source     |            Alias of _src_. [See more](/docs/v4/components/image#source-object)            |                                 _Source object_ | _undefined_ |
| style      |                  Defines view styles. [See more](/docs/v4/styling)                  |                               _Object_, _Array_ | _undefined_ |
| imageStyle |              Defines styles applied to the background image                 |                               _Object_, _Array_ | _undefined_ |
| debug      |  Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)   |                                       _Boolean_ |     _false_ |
| fixed      | Renders component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping) |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| cache      |              Enables image caching between consecutive renders              |                                       _Boolean_ |      _true_ |
| srcSet     | Responsive image sources for resolution-based selection                     |                                        _String_ | _undefined_ |
| sizes      |              Display width used for `srcSet` source selection               |                            _String_, _Number_ | _undefined_ |
| bookmark   |         Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)         | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |


# Text
URL: /docs/v4/components/text

A React component for displaying text. Text supports nesting of other Text or Link components to create inline styling.

```jsx
import { Text } from '@react-pdf/renderer';

const Heading = () => (
  <Text style={{ fontSize: 18, marginBottom: 6 }}>
    Hello <Text style={{ color: 'tomato' }}>world</Text>
  </Text>
);
```

## Valid props

| Prop name           |                                       Description                                       |                                            Type |     Default |
|---------------------|:---------------------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| wrap                |     Enables/disables page wrapping for element. [See more](/docs/v4/advanced/page-wrapping)     |                                       _Boolean_ |      _true_ |
| render              |     Renders dynamic content based on context. [See more](/docs/v4/advanced/dynamic-content)     |                                      _Function_ | _undefined_ |
| style               |                        Defines view styles. [See more](/docs/v4/styling)                        |                               _Object_, _Array_ | _undefined_ |
| debug               |        Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)         |                                       _Boolean_ |     _false_ |
| fixed               |       Renders component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping)       |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| hyphenationCallback | Specify hyphenation callback at a text level. See [hypthenation](/docs/v4/advanced/hyphenation) |                                      _Function_ | _undefined_ |
| hyphenationPenalty  |    Specify at what level words are hyphenated. [See more](/docs/v4/fonts#hyphenationpenalty)    |                                        _Number_ | _undefined_ |
| id                  |           Destination ID to be linked to. [See more](/docs/v4/advanced/document-navigation#destinations-v200)            |                                        _String_ | _undefined_ |
| bookmark            |               Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)               | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |


# Link
URL: /docs/v4/components/link

A React component for displaying an hyperlink. Link’s can be nested inside a Text component, or being inside any other valid primitive.

```jsx
import { Text, Link } from '@react-pdf/renderer';

const Footer = () => (
  <Text style={{ fontSize: 10 }}>
    Built with <Link src="https://react-pdf.org">react-pdf</Link>
  </Text>
);
```

## Valid props

| Prop name |                                          Description                                          |                                            Type |     Default |
|-----------|:---------------------------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| src       | Valid URL or destination ID. ID must be prefixed with `#`. [See more](/docs/v4/advanced/document-navigation#destinations-v200) |                                        _String_ | _undefined_ |
| href      | Alias of _src_. Valid URL for external links                                                  |                                        _String_ | _undefined_ |
| wrap      |         Enable/disable page wrapping for element. [See more](/docs/v4/advanced/page-wrapping)         |                                       _Boolean_ |      _true_ |
| style     |                           Defines view styles. [See more](/docs/v4/styling)                           |                               _Object_, _Array_ | _undefined_ |
| debug     |           Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)            |                                       _Boolean_ |     _false_ |
| fixed     |          Render component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping)           |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| hitSlop   | Expands the clickable area beyond the visible bounds of the link | _Number_ or _Object_ `{ top, bottom, left, right }` | _undefined_ |
| bookmark  |                  Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)                  | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |


# Note
URL: /docs/v4/components/note

A React component for displaying a note annotation inside the document.

```jsx
import { View, Note } from '@react-pdf/renderer';

const Reviewed = () => (
  <View>
    <Note>Checked against the Q3 ledger.</Note>
  </View>
);
```

## Valid props

| Prop name |                                 Description                                 |              Type |     Default |
|-----------|:---------------------------------------------------------------------------:|------------------:|------------:|
| style     |                  Defines view styles. [See more](/docs/v4/styling)                  | _Object_, _Array_ | _undefined_ |
| children  |                             Note string content                             |          _String_ | _undefined_ |
| fixed     | Renders component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping) |         _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |


# Canvas
URL: /docs/v4/components/canvas

A React component for freely drawing any content on the page.

```jsx
import { Canvas } from '@react-pdf/renderer';

const Bar = () => (
  <Canvas
    style={{ width: 200, height: 40 }}
    paint={(painter, availableWidth, availableHeight) =>
      painter.rect(0, 0, availableWidth * 0.6, availableHeight).fill('tomato')
    }
  />
);
```

## Valid props

| Prop name |                                 Description                                 |                                            Type |     Default |
|-----------|:---------------------------------------------------------------------------:|------------------------------------------------:|------------:|
| style     |                  Defines view styles. [See more](/docs/v4/styling)                  |                               _Object_, _Array_ | _undefined_ |
| paint     |                              Painter function                               |                                      _Function_ | _undefined_ |
| debug     |  Enables debug mode on view bounding box. [See more](/docs/v4/advanced/debugging)   |                                       _Boolean_ |     _false_ |
| fixed     | Renders component in all wrapped pages. [See more](/docs/v4/advanced/page-wrapping) |                                       _Boolean_ |     _false_ |
| break | Forces the wrapping algorithm to start a new page when rendering this element. [See more](/docs/v4/advanced/page-wrapping#page-breaks) | _Boolean_ | _false_ |
| minPresenceAhead | Hint that no page wrapping should occur between all sibling elements following the element within _n_ points. [See more](/docs/v4/advanced/orphans-and-widows) | _Number_ | _0_ |
| bookmark  |         Attach bookmark to element. [See more](/docs/v4/advanced/document-navigation#bookmarks-v220)         | _String_ or [Bookmark](/docs/v4/advanced/document-navigation#bookmark-type) | _undefined_ |

React-pdf does not check how much space your drawing takes, so make sure you always define a `width` and `height` on the `style` prop.

### Painter function

Prop used to perform drawings inside the Canvas. It takes 3 arguments:

- `Painter object`: Wrapper around _pdfkit_ drawing methods. Use this to draw inside the Canvas
- `availableWidth`: Width of the Canvas element.
- `availableHeight`: Height of the Canvas element.

### Painter object

Wrapper around _pdfkit_ methods you can use to draw inside the Canvas. All operations are chainable. For more information about how these methods work, please refer to [pdfkit documentation](http://pdfkit.org/).

### Shapes

- `rect`
- `roundedRect`
- `circle`
- `ellipse`
- `polygon`

### Paths

- `path`
- `moveTo`
- `lineTo`
- `bezierCurveTo`
- `quadraticCurveTo`

### Painting

- `fill`
- `stroke`
- `clip`

### Color

- `fillColor`
- `strokeColor`
- `opacity`
- `fillOpacity`
- `strokeOpacity`

### Strokes

- `lineWidth`
- `lineCap`
- `lineJoin`
- `miterLimit`
- `dash`

### Gradients

- `linearGradient`
- `radialGradient`

### Text

- `font`
- `fontSize`
- `text`

### Transform

- `translate`
- `scale`
- `rotate`

### State

- `save`
- `restore`

# PDFViewer
URL: /docs/v4/components/pdf-viewer

Iframe PDF viewer for client-side generated documents.

```jsx
import { PDFViewer, Document, Page, Text } from '@react-pdf/renderer';

const App = () => (
  <PDFViewer style={{ width: '100%', height: '90vh' }}>
    <Document>
      <Page size="A4">
        <Text>Rendered in the browser</Text>
      </Page>
    </Document>
  </PDFViewer>
);
```

## Valid props

| Prop name   |                       Description                        |               Type |     Default |
|-------------|:--------------------------------------------------------:|-------------------:|------------:|
| style       |                  Defines iframe styles                   |  _Object_, _Array_ | _undefined_ |
| className   |                Defines iframe class name                 |          _String _ | _undefined_ |
| children    |               PDF document implementation                |         _Document_ | _undefined_ |
| width       |               Width of embedded PDF iframe               | _String_, _Number_ | _undefined_ |
| height      |              Height of embedded PDF iframe               | _String_, _Number_ | _undefined_ |
| innerRef    | Ref to the underlying iframe element                     |              _Ref_ | _undefined_ |
| showToolbar | Render the toolbar. Supported on Chrome, Edge and Safari |          _Boolean_ |      _true_ |

Other props are passed through to the iframe.


# PDFDownloadLink
URL: /docs/v4/components/pdf-download-link

Anchor tag to enable generate and download PDF documents on the fly.
Refer to [on the fly rendering](/docs/v4/advanced/on-the-fly-rendering) for more information.

```jsx
import { PDFDownloadLink, Document, Page, Text } from '@react-pdf/renderer';

const invoice = (
  <Document>
    <Page size="A4">
      <Text>Invoice #42</Text>
    </Page>
  </Document>
);

const App = () => (
  <PDFDownloadLink document={invoice} fileName="invoice.pdf">
    {({ loading }) => (loading ? 'Preparing document...' : 'Download')}
  </PDFDownloadLink>
);
```

## Valid props

| Prop name |          Description          |                   Type |     Default |
|-----------|:-----------------------------:|-----------------------:|------------:|
| document  |  PDF document implementation  |             _Document_ | _undefined_ |
| fileName  |    Download PDF file name     |               _String_ | _undefined_ |
| style     |   Defines anchor tag styles   |      _Object_, _Array_ | _undefined_ |
| className | Defines anchor tag class name |               _String_ | _undefined_ |
| children  |      Anchor tag content       | _DOM node_, _Function_ | _undefined_ |
| onClick   | Click handler. Receives click event and PDF instance as arguments | _Function_ | _undefined_ |


# BlobProvider
URL: /docs/v4/components/blob-provider

Easy and declarative way of getting document's blob data without showing it on screen.
Refer to [on the fly rendering](/docs/v4/advanced/on-the-fly-rendering) for more information.

```jsx
import { BlobProvider, Document, Page, Text } from '@react-pdf/renderer';

const invoice = (
  <Document>
    <Page size="A4">
      <Text>Invoice #42</Text>
    </Page>
  </Document>
);

const App = () => (
  <BlobProvider document={invoice}>
    {({ url, loading }) =>
      loading ? <span>Rendering...</span> : <a href={url}>Open PDF</a>
    }
  </BlobProvider>
);
```

## Valid props

| Prop name |                           Description                            |       Type |     Default |
|-----------|:----------------------------------------------------------------:|-----------:|------------:|
| document  |                   PDF document implementation                    | _Document_ | _undefined_ |
| children  | Render prop with blob, url, error and loading state as arguments | _Function_ | _undefined_ |




# Hooks
URL: /docs/v4/hooks

## usePDF `Web only`

React-pdf now ships a hook called `usePDF` that enables accessing all PDF creation capabilities via a React hook API. This is great if you need more control over how the document gets rendered or how often it's updated.

### Usage

```js
const [instance, update] = usePDF({ document });
```

### Parameters

| Prop name |       Description       | Default     |
| --------- | :---------------------: | ----------- |
| document  | Document's root element | _undefined_ |

### Instance object

| Prop name |                         Description                         | Default     |
| --------- | :---------------------------------------------------------: | ----------- |
| url       |   Rendered document blog url. Null if loading or errored    | _undefined_ |
| blob      | Rendered document blob instance. Null if loading or errored | _undefined_ |
| loading   |   Loading state. It's true if current render is in place    | _false_     |
| error     |              Error message if rendering failed              | _undefined_ |

### Update function

Used to trigger a document re-render. By default, changing the document instance does not triggers a new PDF file creation. This is especially helpful when rendering a download button or something similar, where you might want to render the document right before the action gets triggered.

The update function takes the new document and does not return anything.

> For more information about how this hook is used please refer to the [Using the usePDF hook](/docs/v4/advanced/on-the-fly-rendering#using-the-usepdf-hook) section

---


# Styling
URL: /docs/v4/styling

Because a document without styles would be very boring, react-pdf ships a powerful styling solution using CSS and Flexbox.

## StyleSheet API

React-pdf also sticks with the primitives specs when it comes to styling.

### StyleSheet.create()

Creates a stylesheet from a plain object of CSS definitions. Each key becomes a style you can hand to a component through its `style` prop.

```jsx
import { StyleSheet, Page, Text } from '@react-pdf/renderer';

const styles = StyleSheet.create({
  page: { padding: 40 },
  title: { fontSize: 18, marginBottom: 12 },
});

const Report = () => (
  <Page style={styles.page}>
    <Text style={styles.title}>Quarterly report</Text>
  </Page>
);
```

### Inline styling

There's no need to call `StyleSheet.create` in order to style components. A plain JS object works just as well.

```jsx
<Text style={{ fontSize: 18, marginBottom: 12 }}>Quarterly report</Text>
```

### Mixing both solutions

The `style` prop also accepts an array. Entries are merged left to right, and falsy ones are skipped, which is what you want for styles that depend on props.

```jsx
const Badge = ({ overdue }) => (
  <Text style={[styles.badge, overdue && { color: 'tomato' }]}>
    {overdue ? 'Overdue' : 'Paid'}
  </Text>
);
```

---

## Media queries

There may be times in which you'll need to apply different styles based on the document context. For that, we provide media-queries support (just as you would do it for the web!). You can query based on both `width` and `height` (min and max), and also `orientation`:

```jsx
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    '@media max-width: 400': { flexDirection: 'column' },
    '@media orientation: landscape': { gap: 20 },
  },
});
```

The example below renders the same component on a 500pt page and a 300pt one:

```jsx
const styles = StyleSheet.create({
  body: {
    padding: 35,
  },
  content: {
    padding: 20,
    '@media max-width: 400': {
      flexDirection: 'column',
    },
    '@media min-width: 400': {
      flexDirection: 'row',
    },
  },
  block: {
    height: 150,
    width: 150,
    backgroundColor: 'red',
  },
});

const MediaComponent = () => (
  <View style={styles.content}>
    <View style={[styles.block, { backgroundColor: 'red' }]} />
    <View style={[styles.block, { backgroundColor: 'green' }]} />
  </View>
);

const doc = (
  <Document>
    <Page style={styles.body} size={[500, 600]}>
      <MediaComponent />
    </Page>
    <Page style={styles.body} size={[300, 600]}>
      <MediaComponent />
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=media-queries)

---

## Valid units

| Unit | Meaning                                               |
| ---- | ----------------------------------------------------- |
| `pt` | Points. The default, based on the 72 dpi PDF document |
| `in` | Inches                                                |
| `mm` | Millimeters                                           |
| `cm` | Centimeters                                           |
| `%`  | Percentage of the parent                              |
| `vw` | Percentage of the page width                          |
| `vh` | Percentage of the page height                         |

---

## Valid CSS properties

### Flexbox

- flex
- flexDirection _(row · column · row-reverse · column-reverse)_
- flexWrap _(nowrap · wrap · wrap-reverse)_
- flexFlow
- flexGrow
- flexShrink
- flexBasis
- alignContent
- alignItems
- alignSelf
- justifyContent
- gap
- rowGap
- columnGap

### Layout

- display _(flex · none)_
- position _(static · relative · absolute)_
- top
- right
- bottom
- left
- zIndex
- overflow _(hidden)_
- aspectRatio
- float _(left · right · none)_
- clear _(left · right · both · none)_
- shapeOutside _(circle · ellipse · polygon · inset)_

### Dimension

- width
- height
- minWidth
- minHeight
- maxWidth
- maxHeight

### Spacing

- margin
- marginHorizontal
- marginVertical
- marginTop
- marginRight
- marginBottom
- marginLeft
- padding
- paddingHorizontal
- paddingVertical
- paddingTop
- paddingRight
- paddingBottom
- paddingLeft

### Border

- border
- borderWidth
- borderColor
- borderStyle _(solid · dashed · dotted)_
- borderRadius
- borderTop
- borderTopWidth
- borderTopColor
- borderTopStyle
- borderRight
- borderRightWidth
- borderRightColor
- borderRightStyle
- borderBottom
- borderBottomWidth
- borderBottomColor
- borderBottomStyle
- borderLeft
- borderLeftWidth
- borderLeftColor
- borderLeftStyle
- borderTopLeftRadius
- borderTopRightRadius
- borderBottomRightRadius
- borderBottomLeftRadius

### Color

- color
- backgroundColor
- opacity

### Text

- fontFamily
- fontSize
- fontStyle _(normal · italic · oblique)_
- fontWeight
- fontFeatureSettings
- letterSpacing
- lineHeight
- textAlign _(left · center · right · justify)_
- textDecoration _(underline · line-through · none)_
- textDecorationColor
- textDecorationStyle
- textIndent
- textOverflow _(ellipsis)_
- textTransform _(uppercase · lowercase · capitalize · upperfirst)_
- verticalAlign _(sub · super)_
- direction _(ltr · rtl)_
- maxLines

### Image

- objectFit _(fill · contain · cover · scale-down · none)_
- objectPosition

### Transform

- transform _(rotate · scale · translate · skew · matrix)_
- transformOrigin


# Floats
URL: /docs/v4/floats

react-pdf supports CSS floats. A floated element is taken out of the normal flow and pinned to one side of its container, with the surrounding text wrapping around it. This is the tool for drop caps, figures with captions, pull quotes and other article-style layouts.

Set `float` to `left` or `right` on any View or Image, and place the wrapping text as its sibling:

```jsx
import React from 'react';
import { Page, Text, View, Image, Document } from '@react-pdf/renderer';

const MyDocument = () => (
  <Document>
    <Page size="A4" style={{ padding: 40, fontSize: 12 }}>
      <View style={{ float: 'right', width: 150, marginLeft: 10 }}>
        <Image src="/my-image.jpg" style={{ width: 150 }} />
      </View>
      <Text>
        This text wraps along the left side of the image, and recovers the full
        width of the page once past its bottom edge...
      </Text>
    </Page>
  </Document>
);
```

A float only affects the lines that overlap it vertically, and margins on the floated element define the gap between it and the text. Anything nested inside the floated element (a caption, for instance) travels with it and takes no part in the wrapping.

> **Protip:** Text wrapping is resolved at layout time, so react-pdf may measure a wrapping paragraph shorter than it ends up being. If content below overlaps it, reserve the real height on the wrapping container with `minHeight`

## Clear

The `clear` property moves an element below preceding floats, just like in CSS. Valid values are `left`, `right`, `both` and `none` _(default)_:

```jsx
<View style={{ float: 'left', width: 80, height: 80 }} />
<Text>This text wraps around the float</Text>
<Text style={{ clear: 'left' }}>This text starts below it</Text>
```

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 30,
  },
  text: {
    textAlign: 'justify',
  },
});

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <View style={{ float: 'left', marginRight: 6 }}>
          <Text style={{ fontSize: 46, fontFamily: 'Times-Bold', color: '#4069b4' }}>
            E
          </Text>
        </View>
        <Text style={styles.text}>
          n un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
          mucho tiempo que vivía un hidalgo de los de lanza en astillero,
          adarga antigua, rocín flaco y galgo corredor. Una olla de algo más
          vaca que carnero, salpicón las más noches, duelos y quebrantos los
          sábados, lentejas los viernes, algún palomino de añadidura los
          domingos, consumían las tres partes de su hacienda. El resto della
          concluían sayo de velarte, calzas de velludo para las fiestas con
          sus pantuflos de lo mismo, los días de entre semana se honraba con
          su vellori de lo más fino.
        </Text>
      </View>

      <View style={styles.section}>
        <View
          style={{
            float: 'right',
            width: 120,
            height: 90,
            marginLeft: 10,
            backgroundColor: '#c25b56',
          }}
        />
        <Text style={styles.text}>
          Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
          que no llegaba a los veinte, y un mozo de campo y plaza, que así
          ensillaba el rocín como tomaba la podadera. Frisaba la edad de
          nuestro hidalgo con los cincuenta años, era de complexión recia,
          seco de carnes, enjuto de rostro; gran madrugador y amigo de la
          caza. Quieren decir que tenía el sobrenombre de Quijada o Quesada,
          aunque por conjeturas verosímiles se deja entender que se llama
          Quijana; pero esto importa poco a nuestro cuento.
        </Text>
        <Text style={{ clear: 'right', marginTop: 8 }}>
          This line has clear: right, so it starts below the float.
        </Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=float)

## Shape outside

By default text wraps around the float's rectangular box. The `shapeOutside` property replaces that rectangle with a CSS basic shape, and every line is measured against the shape's real edge instead:

| Shape                          | Example                                      |
| ------------------------------ | -------------------------------------------- |
| `circle(radius at position)`   | `circle(50%)`, `circle(40pt at left center)` |
| `ellipse(rx ry at position)`   | `ellipse(50% 40% at center)`                 |
| `polygon(x y, x y, ...)`       | `polygon(100% 0, 100% 100%, 0 100%)`         |
| `inset(top right bottom left)` | `inset(0 20pt 0 0)`                          |

Radii, coordinates and offsets take the same lengths, percentages and keywords as CSS (`closest-side` and `farthest-side` included), all resolved against the float's box, and a bare number means points. Anything react-pdf can't parse, `url()` among them, drops the property and leaves the plain box exclusion in place.

```jsx
<View
  style={{
    float: 'left',
    width: 130,
    height: 130,
    shapeOutside: 'circle(50%)',
  }}
>
  <Svg width={130} height={130}>
    <Circle cx={65} cy={65} r={50} fill="tomato" />
  </Svg>
</View>
<Text>This text creeps in toward the circle, line by line...</Text>
```

> **Protip:** there is no `shapeMargin`, and side margins stop widening the exclusion once a shape is set. To leave a gap between the artwork and the text, draw the shape smaller than the float box. The 130pt box around that 100pt circle is what keeps the lines 15pt clear of it

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 16,
    // floats don't grow their parent, so reserve the artwork's height
    minHeight: 150,
  },
  label: {
    fontFamily: 'Courier',
    fontSize: 9,
    color: '#4069b4',
    marginBottom: 6,
  },
  text: {
    textAlign: 'justify',
  },
});

const circleText =
  'A circle exclusion is widest across its middle, so the lines beside it ' +
  'grow shorter down to the equator and then open back up, and the ' +
  'paragraph recovers the full measure only once it clears the bottom of ' +
  'the shape. The float box here is 130pt square while the drawn circle is ' +
  'only 100pt across: shape-margin has no equivalent in react-pdf, and ' +
  'side margins stop widening the exclusion once a shape is set, so the ' +
  'extra 15pt of empty box on each side is what keeps the text off the ' +
  'artwork. Make the box bigger than the shape whenever you want ' +
  'breathing room, or shrink ' +
  'the radius and leave the box alone. Below the circle the exclusion is ' +
  'over and the lines run the full width of the page again.';

const polygonText =
  'A polygon takes the same comma-separated coordinate pairs as CSS, each ' +
  'resolved against the float box, and every line is measured against the ' +
  'real edge rather than the bounding rectangle. This wedge is a point at ' +
  'the top and the full width of the box at the bottom, so the first lines ' +
  'run nearly to the right margin and each one after gives back a little ' +
  'more room to the diagonal. Any convex or concave outline works the same ' +
  'way, which is what makes polygons the practical choice for wrapping ' +
  'text around a cut-out illustration, a logo or a chart with an irregular ' +
  'silhouette. Coordinates may be lengths as well, so the same wedge could ' +
  'be written as polygon(130 0, 130 130, 0 130) when the float box has a ' +
  'fixed size and you would rather think in points.';

const ellipseText =
  'An ellipse takes two radii instead of one, so you can flatten or ' +
  'stretch the exclusion independently of the box, and inset() carves a ' +
  'rectangle in from the edges of the float box. Radii and offsets accept ' +
  'lengths or percentages, percentages resolve against the box, and both ' +
  'shapes can be moved with the at keyword exactly like their CSS ' +
  'counterparts. When a value cannot be parsed the property is dropped and ' +
  'text falls back to wrapping around the plain rectangular box, which is ' +
  'also what happens for shapes react-pdf does not support, such as ' +
  'url() references, so a typo costs you the curve and never the ' +
  'paragraph.';

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <Text style={styles.label}>circle(50%)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 130,
            shapeOutside: 'circle(50%)',
          }}
        >
          <Svg width={130} height={130}>
            <Circle cx={65} cy={65} r={50} fill="#55987a" />
          </Svg>
        </View>
        <Text style={styles.text}>{circleText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>polygon(100% 0, 100% 100%, 0 100%)</Text>
        <View
          style={{
            float: 'right',
            width: 130,
            height: 130,
            shapeOutside: 'polygon(100% 0, 100% 100%, 0 100%)',
          }}
        >
          <Svg width={130} height={130}>
            <Polygon points="130,0 130,130 0,130" fill="#c25b56" />
          </Svg>
        </View>
        <Text style={styles.text}>{polygonText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>ellipse(50% 40% at center)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 120,
            shapeOutside: 'ellipse(50% 40% at center)',
          }}
        >
          <Svg width={130} height={120}>
            <Ellipse cx={65} cy={60} rx={55} ry={43} fill="#4069b4" />
          </Svg>
        </View>
        <Text style={styles.text}>{ellipseText}</Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=shape-outside)


# Floats
URL: /docs/v4/floats

react-pdf supports CSS floats. A floated element is taken out of the normal flow and pinned to one side of its container, with the surrounding text wrapping around it. This is the tool for drop caps, figures with captions, pull quotes and other article-style layouts.

Set `float` to `left` or `right` on any View or Image, and place the wrapping text as its sibling:

```jsx
import React from 'react';
import { Page, Text, View, Image, Document } from '@react-pdf/renderer';

const MyDocument = () => (
  <Document>
    <Page size="A4" style={{ padding: 40, fontSize: 12 }}>
      <View style={{ float: 'right', width: 150, marginLeft: 10 }}>
        <Image src="/my-image.jpg" style={{ width: 150 }} />
      </View>
      <Text>
        This text wraps along the left side of the image, and recovers the full
        width of the page once past its bottom edge...
      </Text>
    </Page>
  </Document>
);
```

A float only affects the lines that overlap it vertically, and margins on the floated element define the gap between it and the text. Anything nested inside the floated element (a caption, for instance) travels with it and takes no part in the wrapping.

> **Protip:** Text wrapping is resolved at layout time, so react-pdf may measure a wrapping paragraph shorter than it ends up being. If content below overlaps it, reserve the real height on the wrapping container with `minHeight`

## Clear

The `clear` property moves an element below preceding floats, just like in CSS. Valid values are `left`, `right`, `both` and `none` _(default)_:

```jsx
<View style={{ float: 'left', width: 80, height: 80 }} />
<Text>This text wraps around the float</Text>
<Text style={{ clear: 'left' }}>This text starts below it</Text>
```

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 30,
  },
  text: {
    textAlign: 'justify',
  },
});

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <View style={{ float: 'left', marginRight: 6 }}>
          <Text style={{ fontSize: 46, fontFamily: 'Times-Bold', color: '#4069b4' }}>
            E
          </Text>
        </View>
        <Text style={styles.text}>
          n un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
          mucho tiempo que vivía un hidalgo de los de lanza en astillero,
          adarga antigua, rocín flaco y galgo corredor. Una olla de algo más
          vaca que carnero, salpicón las más noches, duelos y quebrantos los
          sábados, lentejas los viernes, algún palomino de añadidura los
          domingos, consumían las tres partes de su hacienda. El resto della
          concluían sayo de velarte, calzas de velludo para las fiestas con
          sus pantuflos de lo mismo, los días de entre semana se honraba con
          su vellori de lo más fino.
        </Text>
      </View>

      <View style={styles.section}>
        <View
          style={{
            float: 'right',
            width: 120,
            height: 90,
            marginLeft: 10,
            backgroundColor: '#c25b56',
          }}
        />
        <Text style={styles.text}>
          Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
          que no llegaba a los veinte, y un mozo de campo y plaza, que así
          ensillaba el rocín como tomaba la podadera. Frisaba la edad de
          nuestro hidalgo con los cincuenta años, era de complexión recia,
          seco de carnes, enjuto de rostro; gran madrugador y amigo de la
          caza. Quieren decir que tenía el sobrenombre de Quijada o Quesada,
          aunque por conjeturas verosímiles se deja entender que se llama
          Quijana; pero esto importa poco a nuestro cuento.
        </Text>
        <Text style={{ clear: 'right', marginTop: 8 }}>
          This line has clear: right, so it starts below the float.
        </Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=float)

## Shape outside

By default text wraps around the float's rectangular box. The `shapeOutside` property replaces that rectangle with a CSS basic shape, and every line is measured against the shape's real edge instead:

| Shape                          | Example                                      |
| ------------------------------ | -------------------------------------------- |
| `circle(radius at position)`   | `circle(50%)`, `circle(40pt at left center)` |
| `ellipse(rx ry at position)`   | `ellipse(50% 40% at center)`                 |
| `polygon(x y, x y, ...)`       | `polygon(100% 0, 100% 100%, 0 100%)`         |
| `inset(top right bottom left)` | `inset(0 20pt 0 0)`                          |

Radii, coordinates and offsets take the same lengths, percentages and keywords as CSS (`closest-side` and `farthest-side` included), all resolved against the float's box, and a bare number means points. Anything react-pdf can't parse, `url()` among them, drops the property and leaves the plain box exclusion in place.

```jsx
<View
  style={{
    float: 'left',
    width: 130,
    height: 130,
    shapeOutside: 'circle(50%)',
  }}
>
  <Svg width={130} height={130}>
    <Circle cx={65} cy={65} r={50} fill="tomato" />
  </Svg>
</View>
<Text>This text creeps in toward the circle, line by line...</Text>
```

> **Protip:** there is no `shapeMargin`, and side margins stop widening the exclusion once a shape is set. To leave a gap between the artwork and the text, draw the shape smaller than the float box. The 130pt box around that 100pt circle is what keeps the lines 15pt clear of it

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 16,
    // floats don't grow their parent, so reserve the artwork's height
    minHeight: 150,
  },
  label: {
    fontFamily: 'Courier',
    fontSize: 9,
    color: '#4069b4',
    marginBottom: 6,
  },
  text: {
    textAlign: 'justify',
  },
});

const circleText =
  'A circle exclusion is widest across its middle, so the lines beside it ' +
  'grow shorter down to the equator and then open back up, and the ' +
  'paragraph recovers the full measure only once it clears the bottom of ' +
  'the shape. The float box here is 130pt square while the drawn circle is ' +
  'only 100pt across: shape-margin has no equivalent in react-pdf, and ' +
  'side margins stop widening the exclusion once a shape is set, so the ' +
  'extra 15pt of empty box on each side is what keeps the text off the ' +
  'artwork. Make the box bigger than the shape whenever you want ' +
  'breathing room, or shrink ' +
  'the radius and leave the box alone. Below the circle the exclusion is ' +
  'over and the lines run the full width of the page again.';

const polygonText =
  'A polygon takes the same comma-separated coordinate pairs as CSS, each ' +
  'resolved against the float box, and every line is measured against the ' +
  'real edge rather than the bounding rectangle. This wedge is a point at ' +
  'the top and the full width of the box at the bottom, so the first lines ' +
  'run nearly to the right margin and each one after gives back a little ' +
  'more room to the diagonal. Any convex or concave outline works the same ' +
  'way, which is what makes polygons the practical choice for wrapping ' +
  'text around a cut-out illustration, a logo or a chart with an irregular ' +
  'silhouette. Coordinates may be lengths as well, so the same wedge could ' +
  'be written as polygon(130 0, 130 130, 0 130) when the float box has a ' +
  'fixed size and you would rather think in points.';

const ellipseText =
  'An ellipse takes two radii instead of one, so you can flatten or ' +
  'stretch the exclusion independently of the box, and inset() carves a ' +
  'rectangle in from the edges of the float box. Radii and offsets accept ' +
  'lengths or percentages, percentages resolve against the box, and both ' +
  'shapes can be moved with the at keyword exactly like their CSS ' +
  'counterparts. When a value cannot be parsed the property is dropped and ' +
  'text falls back to wrapping around the plain rectangular box, which is ' +
  'also what happens for shapes react-pdf does not support, such as ' +
  'url() references, so a typo costs you the curve and never the ' +
  'paragraph.';

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <Text style={styles.label}>circle(50%)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 130,
            shapeOutside: 'circle(50%)',
          }}
        >
          <Svg width={130} height={130}>
            <Circle cx={65} cy={65} r={50} fill="#55987a" />
          </Svg>
        </View>
        <Text style={styles.text}>{circleText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>polygon(100% 0, 100% 100%, 0 100%)</Text>
        <View
          style={{
            float: 'right',
            width: 130,
            height: 130,
            shapeOutside: 'polygon(100% 0, 100% 100%, 0 100%)',
          }}
        >
          <Svg width={130} height={130}>
            <Polygon points="130,0 130,130 0,130" fill="#c25b56" />
          </Svg>
        </View>
        <Text style={styles.text}>{polygonText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>ellipse(50% 40% at center)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 120,
            shapeOutside: 'ellipse(50% 40% at center)',
          }}
        >
          <Svg width={130} height={120}>
            <Ellipse cx={65} cy={60} rx={55} ry={43} fill="#4069b4" />
          </Svg>
        </View>
        <Text style={styles.text}>{ellipseText}</Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=shape-outside)




# Floats
URL: /docs/v4/floats

react-pdf supports CSS floats. A floated element is taken out of the normal flow and pinned to one side of its container, with the surrounding text wrapping around it. This is the tool for drop caps, figures with captions, pull quotes and other article-style layouts.

Set `float` to `left` or `right` on any View or Image, and place the wrapping text as its sibling:

```jsx
import React from 'react';
import { Page, Text, View, Image, Document } from '@react-pdf/renderer';

const MyDocument = () => (
  <Document>
    <Page size="A4" style={{ padding: 40, fontSize: 12 }}>
      <View style={{ float: 'right', width: 150, marginLeft: 10 }}>
        <Image src="/my-image.jpg" style={{ width: 150 }} />
      </View>
      <Text>
        This text wraps along the left side of the image, and recovers the full
        width of the page once past its bottom edge...
      </Text>
    </Page>
  </Document>
);
```

A float only affects the lines that overlap it vertically, and margins on the floated element define the gap between it and the text. Anything nested inside the floated element (a caption, for instance) travels with it and takes no part in the wrapping.

> **Protip:** Text wrapping is resolved at layout time, so react-pdf may measure a wrapping paragraph shorter than it ends up being. If content below overlaps it, reserve the real height on the wrapping container with `minHeight`

## Clear

The `clear` property moves an element below preceding floats, just like in CSS. Valid values are `left`, `right`, `both` and `none` _(default)_:

```jsx
<View style={{ float: 'left', width: 80, height: 80 }} />
<Text>This text wraps around the float</Text>
<Text style={{ clear: 'left' }}>This text starts below it</Text>
```

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 30,
  },
  text: {
    textAlign: 'justify',
  },
});

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <View style={{ float: 'left', marginRight: 6 }}>
          <Text style={{ fontSize: 46, fontFamily: 'Times-Bold', color: '#4069b4' }}>
            E
          </Text>
        </View>
        <Text style={styles.text}>
          n un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
          mucho tiempo que vivía un hidalgo de los de lanza en astillero,
          adarga antigua, rocín flaco y galgo corredor. Una olla de algo más
          vaca que carnero, salpicón las más noches, duelos y quebrantos los
          sábados, lentejas los viernes, algún palomino de añadidura los
          domingos, consumían las tres partes de su hacienda. El resto della
          concluían sayo de velarte, calzas de velludo para las fiestas con
          sus pantuflos de lo mismo, los días de entre semana se honraba con
          su vellori de lo más fino.
        </Text>
      </View>

      <View style={styles.section}>
        <View
          style={{
            float: 'right',
            width: 120,
            height: 90,
            marginLeft: 10,
            backgroundColor: '#c25b56',
          }}
        />
        <Text style={styles.text}>
          Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
          que no llegaba a los veinte, y un mozo de campo y plaza, que así
          ensillaba el rocín como tomaba la podadera. Frisaba la edad de
          nuestro hidalgo con los cincuenta años, era de complexión recia,
          seco de carnes, enjuto de rostro; gran madrugador y amigo de la
          caza. Quieren decir que tenía el sobrenombre de Quijada o Quesada,
          aunque por conjeturas verosímiles se deja entender que se llama
          Quijana; pero esto importa poco a nuestro cuento.
        </Text>
        <Text style={{ clear: 'right', marginTop: 8 }}>
          This line has clear: right, so it starts below the float.
        </Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=float)

## Shape outside

By default text wraps around the float's rectangular box. The `shapeOutside` property replaces that rectangle with a CSS basic shape, and every line is measured against the shape's real edge instead:

| Shape                          | Example                                      |
| ------------------------------ | -------------------------------------------- |
| `circle(radius at position)`   | `circle(50%)`, `circle(40pt at left center)` |
| `ellipse(rx ry at position)`   | `ellipse(50% 40% at center)`                 |
| `polygon(x y, x y, ...)`       | `polygon(100% 0, 100% 100%, 0 100%)`         |
| `inset(top right bottom left)` | `inset(0 20pt 0 0)`                          |

Radii, coordinates and offsets take the same lengths, percentages and keywords as CSS (`closest-side` and `farthest-side` included), all resolved against the float's box, and a bare number means points. Anything react-pdf can't parse, `url()` among them, drops the property and leaves the plain box exclusion in place.

```jsx
<View
  style={{
    float: 'left',
    width: 130,
    height: 130,
    shapeOutside: 'circle(50%)',
  }}
>
  <Svg width={130} height={130}>
    <Circle cx={65} cy={65} r={50} fill="tomato" />
  </Svg>
</View>
<Text>This text creeps in toward the circle, line by line...</Text>
```

> **Protip:** there is no `shapeMargin`, and side margins stop widening the exclusion once a shape is set. To leave a gap between the artwork and the text, draw the shape smaller than the float box. The 130pt box around that 100pt circle is what keeps the lines 15pt clear of it

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 11,
    fontFamily: 'Times-Roman',
  },
  section: {
    marginBottom: 16,
    // floats don't grow their parent, so reserve the artwork's height
    minHeight: 150,
  },
  label: {
    fontFamily: 'Courier',
    fontSize: 9,
    color: '#4069b4',
    marginBottom: 6,
  },
  text: {
    textAlign: 'justify',
  },
});

const circleText =
  'A circle exclusion is widest across its middle, so the lines beside it ' +
  'grow shorter down to the equator and then open back up, and the ' +
  'paragraph recovers the full measure only once it clears the bottom of ' +
  'the shape. The float box here is 130pt square while the drawn circle is ' +
  'only 100pt across: shape-margin has no equivalent in react-pdf, and ' +
  'side margins stop widening the exclusion once a shape is set, so the ' +
  'extra 15pt of empty box on each side is what keeps the text off the ' +
  'artwork. Make the box bigger than the shape whenever you want ' +
  'breathing room, or shrink ' +
  'the radius and leave the box alone. Below the circle the exclusion is ' +
  'over and the lines run the full width of the page again.';

const polygonText =
  'A polygon takes the same comma-separated coordinate pairs as CSS, each ' +
  'resolved against the float box, and every line is measured against the ' +
  'real edge rather than the bounding rectangle. This wedge is a point at ' +
  'the top and the full width of the box at the bottom, so the first lines ' +
  'run nearly to the right margin and each one after gives back a little ' +
  'more room to the diagonal. Any convex or concave outline works the same ' +
  'way, which is what makes polygons the practical choice for wrapping ' +
  'text around a cut-out illustration, a logo or a chart with an irregular ' +
  'silhouette. Coordinates may be lengths as well, so the same wedge could ' +
  'be written as polygon(130 0, 130 130, 0 130) when the float box has a ' +
  'fixed size and you would rather think in points.';

const ellipseText =
  'An ellipse takes two radii instead of one, so you can flatten or ' +
  'stretch the exclusion independently of the box, and inset() carves a ' +
  'rectangle in from the edges of the float box. Radii and offsets accept ' +
  'lengths or percentages, percentages resolve against the box, and both ' +
  'shapes can be moved with the at keyword exactly like their CSS ' +
  'counterparts. When a value cannot be parsed the property is dropped and ' +
  'text falls back to wrapping around the plain rectangular box, which is ' +
  'also what happens for shapes react-pdf does not support, such as ' +
  'url() references, so a typo costs you the curve and never the ' +
  'paragraph.';

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <View style={styles.section}>
        <Text style={styles.label}>circle(50%)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 130,
            shapeOutside: 'circle(50%)',
          }}
        >
          <Svg width={130} height={130}>
            <Circle cx={65} cy={65} r={50} fill="#55987a" />
          </Svg>
        </View>
        <Text style={styles.text}>{circleText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>polygon(100% 0, 100% 100%, 0 100%)</Text>
        <View
          style={{
            float: 'right',
            width: 130,
            height: 130,
            shapeOutside: 'polygon(100% 0, 100% 100%, 0 100%)',
          }}
        >
          <Svg width={130} height={130}>
            <Polygon points="130,0 130,130 0,130" fill="#c25b56" />
          </Svg>
        </View>
        <Text style={styles.text}>{polygonText}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>ellipse(50% 40% at center)</Text>
        <View
          style={{
            float: 'left',
            width: 130,
            height: 120,
            shapeOutside: 'ellipse(50% 40% at center)',
          }}
        >
          <Svg width={130} height={120}>
            <Ellipse cx={65} cy={60} rx={55} ry={43} fill="#4069b4" />
          </Svg>
        </View>
        <Text style={styles.text}>{ellipseText}</Text>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=shape-outside)




# Line
URL: /docs/v4/svg/line

The `<Line />` element is used to create a line.

```jsx
import { Svg, Line } from '@react-pdf/renderer';

const Rules = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Line x1="8" y1="16" x2="112" y2="16" stroke="#c9c2b6" strokeWidth={3} />
    <Line x1="8" y1="30" x2="112" y2="30" stroke="#c9c2b6" strokeWidth={3} />
    <Line x1="8" y1="44" x2="68" y2="44" stroke="#e82200" strokeWidth={3} />
  </Svg>
);
```

## Valid props

| Prop name |                        Description                        |               Type |     Default |
| --------- | :-------------------------------------------------------: | -----------------: | ----------: |
| x1        | Defines the x-axis coordinate of the line starting point. | _String_, _Number_ | _undefined_ |
| x2        |  Defines the x-axis coordinate of the line ending point.  | _String_, _Number_ | _undefined_ |
| y1        | Defines the y-axis coordinate of the line starting point. | _String_, _Number_ | _undefined_ |
| y2        |  Defines the y-axis coordinate of the line ending point.  | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Polyline
URL: /docs/v4/svg/polyline

The `<Polyline />` element is used to create any shape that consists of only straight lines (that is connected at several points).

```jsx
import { Svg, Polyline } from '@react-pdf/renderer';

const Trend = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Polyline
      points="8,46 28,34 48,38 68,20 88,26 112,10"
      fill="none"
      stroke="#e82200"
      strokeWidth={3}
      strokeLinejoin="round"
    />
  </Svg>
);
```

## Valid props

| Prop name |                                                 Description                                                 |     Type |     Default |
| --------- | :---------------------------------------------------------------------------------------------------------: | -------: | ----------: |
| points    | This attribute defines the list of points (pairs of x,y absolute coordinates) required to draw the polyline | _String_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Polygon
URL: /docs/v4/svg/polygon

The `<Polygon />` element is used to create a graphic that contains at least three sides.

Polygons are made of straight lines, and the shape is "closed" (all the lines connect up).

```jsx
import { Svg, Polygon } from '@react-pdf/renderer';

const Area = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Polygon
      points="8,46 28,34 48,38 68,20 88,26 112,10 112,52 8,52"
      fill="#e82200"
      stroke="#8d1602"
      strokeWidth={2}
    />
  </Svg>
);
```

## Valid props

| Prop name |                                                Description                                                 |     Type |     Default |
| --------- | :--------------------------------------------------------------------------------------------------------: | -------: | ----------: |
| points    | This attribute defines the list of points (pairs of x,y absolute coordinates) required to draw the polygon | _String_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Path
URL: /docs/v4/svg/path

The `<Path />` element is the most powerful element in the SVG library of basic shapes. It can be used to create lines, curves, arcs, and more.

```jsx
import { Svg, Path } from '@react-pdf/renderer';

const Curve = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Path
      d="M 8 46 C 32 46, 36 14, 60 14 S 88 46, 112 14"
      fill="none"
      stroke="#e82200"
      strokeWidth={3}
      strokeLinecap="round"
    />
  </Svg>
);
```

## Valid props

| Prop name |                                                      Description                                                       |     Type |     Default |
| --------- | :--------------------------------------------------------------------------------------------------------------------: | -------: | ----------: |
| d         | This attribute defines the shape of the path. [See more](https://developer.mozilla.org/en-US/docs/Web/SVG/Attribute/d) | _String_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Rect
URL: /docs/v4/svg/rect

The `<Rect />` element is used to create a rectangle and variations of a rectangle shape.

```jsx
import { Svg, Rect } from '@react-pdf/renderer';

const Swatches = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Rect x="8" y="14" width="32" height="32" rx="4" fill="#e82200" />
    <Rect x="44" y="14" width="32" height="32" rx="4" fill="#8d1602" />
    <Rect x="80" y="14" width="32" height="32" rx="4" fill="#c9c2b6" />
  </Svg>
);
```

## Valid props

| Prop name |                Description                |               Type |     Default |
| --------- | :---------------------------------------: | -----------------: | ----------: |
| x         |       The x coordinate of the rect.       | _String_, _Number_ | _undefined_ |
| y         |       The y coordinate of the rect.       | _String_, _Number_ | _undefined_ |
| width     |          The width of the rect.           | _String_, _Number_ | _undefined_ |
| height    |          The height of the rect.          | _String_, _Number_ | _undefined_ |
| rx        | The horizontal corner radius of the rect. | _String_, _Number_ | _undefined_ |
| ry        |  The vertical corner radius of the rect.  | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Circle
URL: /docs/v4/svg/circle

The `<Circle />` element is used to create a circle.

```jsx
import { Svg, Circle } from '@react-pdf/renderer';

const Rings = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Circle cx="48" cy="30" r="24" fill="#e82200" />
    <Circle cx="72" cy="30" r="24" fill="#8d1602" opacity={0.75} />
  </Svg>
);
```

## Valid props

| Prop name |                    Description                     |               Type |     Default |
| --------- | :------------------------------------------------: | -----------------: | ----------: |
| cx        | The x-axis coordinate of the center of the circle. | _String_, _Number_ | _undefined_ |
| cy        | The y-axis coordinate of the center of the circle. | _String_, _Number_ | _undefined_ |
| r         |             The radius of the circle.              | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Ellipse
URL: /docs/v4/svg/ellipse

The `<Ellipse />` element is used to create an ellipse.

An ellipse is closely related to a circle. The difference is that an ellipse has an x and a y radius that differs from each other, while a circle has equal x and y radius.

```jsx
import { Svg, Ellipse } from '@react-pdf/renderer';

const Lenses = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Ellipse cx="48" cy="30" rx="34" ry="20" fill="#e82200" />
    <Ellipse cx="72" cy="30" rx="34" ry="20" fill="#8d1602" opacity={0.75} />
  </Svg>
);
```

## Valid props

| Prop name |               Description                |               Type |     Default |
| --------- | :--------------------------------------: | -----------------: | ----------: |
| cx        |      The x position of the ellipse.      | _String_, _Number_ | _undefined_ |
| cy        |      The y position of the ellipse.      | _String_, _Number_ | _undefined_ |
| rx        | The radius of the ellipse on the x axis. | _String_, _Number_ | _undefined_ |
| ry        | The radius of the ellipse on the y axis. | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Text
URL: /docs/v4/svg/text

The `<Text />` element draws a graphics element consisting of text.

```jsx
import { Svg, Text } from '@react-pdf/renderer';

const heading = { fontSize: 16 };
const caption = { fontSize: 9 };

const Label = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Text x="60" y="28" textAnchor="middle" fill="#3e3e3e" style={heading}>
      React-pdf
    </Text>
    <Text x="60" y="44" textAnchor="middle" fill="#e82200" style={caption}>
      draws text inside SVG
    </Text>
  </Svg>
);
```

## Valid props

| Prop name |                         Description                          |               Type |     Default |
| --------- | :----------------------------------------------------------: | -----------------: | ----------: |
| x         | The x coordinate of the starting point of the text baseline. | _String_, _Number_ | _undefined_ |
| y         | The y coordinate of the starting point of the text baseline. | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Tspan
URL: /docs/v4/svg/tspan

The SVG `<Tspan />` element defines a subtext within a `<Text />` element or another `<Tspan />` element. It allows for adjustment of the style and/or position of that subtext as needed.

```jsx
import { Svg, Text, Tspan } from '@react-pdf/renderer';

const heading = { fontSize: 16 };

const Label = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Text x="24" y="36" fill="#3e3e3e" style={heading}>
      React <Tspan fill="#e82200">pdf</Tspan>
    </Text>
  </Svg>
);
```

## Valid props

| Prop name |                         Description                          |               Type |     Default |
| --------- | :----------------------------------------------------------: | -----------------: | ----------: |
| x         | The x coordinate of the starting point of the text baseline. | _String_, _Number_ | _undefined_ |
| y         | The y coordinate of the starting point of the text baseline. | _String_, _Number_ | _undefined_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# G
URL: /docs/v4/svg/g

The `<G />` SVG element is a container used to group other SVG elements.

Transformations applied to the `<G />` element are performed on its child elements, and its attributes are inherited by its children.

```jsx
import { Svg, G, Rect, Circle } from '@react-pdf/renderer';

const Tilted = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <G
      fill="#e82200"
      stroke="#3e3e3e"
      strokeWidth={2}
      transform="rotate(-8, 60, 30)"
    >
      <Rect x="8" y="16" width="28" height="28" rx="4" />
      <Circle cx="60" cy="30" r="14" />
      <Rect x="84" y="16" width="28" height="28" rx="4" fill="#8d1602" />
    </G>
  </Svg>
);
```

## Valid props

This element only includes [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# Stop
URL: /docs/v4/svg/stop

The SVG `<Stop />` element defines a color and its position to use on a gradient. This element is always a child of a `<LinearGradient />` or `<RadialGradient />` element

```jsx
import { Svg, Defs, LinearGradient, Stop, Rect } from '@react-pdf/renderer';

const Ramp = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <LinearGradient id="ramp" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#e82200" />
        <Stop offset="0.5" stopColor="#c9c2b6" />
        <Stop offset="1" stopColor="#8d1602" />
      </LinearGradient>
    </Defs>
    <Rect x="8" y="14" width="104" height="32" rx="4" fill="url(#ramp)" />
  </Svg>
);
```

## Valid props

| Prop name   |                                 Description                                 |               Type |     Default |
| ----------- | :-------------------------------------------------------------------------: | -----------------: | ----------: |
| offset      |    Defines where the gradient stop is placed along the gradient vector.     | _String_, _Number_ | _undefined_ |
| stopColor   |  Defines the color of the gradient stop. It can be used as a CSS property.  |           _String_ | _undefined_ |
| stopOpacity | Defines the opacity of the gradient stop. It can be used as a CSS property. | _String_, _Number_ |         _1_ |




# Defs
URL: /docs/v4/svg/defs

The `<Defs />` element is used to store graphical objects that will be used at a later time. Objects created inside a `<Defs />` element are not rendered directly. To display them you have to reference them

```jsx
import { Svg, Defs, LinearGradient, Stop, Rect } from '@react-pdf/renderer';

const Reused = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <LinearGradient id="ember" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#e82200" />
        <Stop offset="1" stopColor="#8d1602" />
      </LinearGradient>
    </Defs>
    <Rect x="8" y="14" width="48" height="32" rx="4" fill="url(#ember)" />
    <Rect x="64" y="14" width="48" height="32" rx="4" fill="url(#ember)" />
  </Svg>
);
```




# ClipPath
URL: /docs/v4/svg/clip-path

The `<ClipPath />` SVG element defines a clipping path, to be used by the `clipPath` property.

A clipping path restricts the region to which paint can be applied. Conceptually, parts of the drawing that lie outside of the region bounded by the clipping path are not drawn.

```jsx
import { Svg, Defs, ClipPath, Rect, Circle } from '@react-pdf/renderer';

const Window = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <ClipPath id="window">
        <Rect x="32" y="16" width="56" height="28" />
      </ClipPath>
    </Defs>
    <Circle cx="48" cy="30" r="24" fill="#e82200" clipPath="url(#window)" />
    <Circle cx="72" cy="30" r="24" fill="#8d1602" clipPath="url(#window)" />
  </Svg>
);
```




# Marker
URL: /docs/v4/svg/marker

The `<Marker />` element defines a graphic drawn on the vertices of a `<Line />`, `<Polyline />`, `<Polygon />` or `<Path />`, typically an arrowhead or a data point.

Declare it inside a `<Defs />` element and reference it from the shape through the `markerStart`, `markerMid` and `markerEnd` attributes, which paint it on the first vertex, every intermediate vertex and the last vertex respectively.

```jsx
import {
  Svg,
  Defs,
  Marker,
  Path,
  Circle,
  Line,
  Polyline,
} from '@react-pdf/renderer';

const Flow = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <Marker
        id="arrow"
        viewBox="0 0 10 10"
        refX={9}
        refY={5}
        markerWidth={6}
        markerHeight={6}
        orient="auto"
      >
        <Path d="M 0 0 L 10 5 L 0 10 z" fill="#e82200" />
      </Marker>
      <Marker
        id="dot"
        viewBox="0 0 10 10"
        refX={5}
        refY={5}
        markerWidth={4}
        markerHeight={4}
      >
        <Circle cx="5" cy="5" r="5" fill="#8d1602" />
      </Marker>
    </Defs>
    <Line
      x1="8"
      y1="16"
      x2="104"
      y2="16"
      stroke="#e82200"
      strokeWidth={2}
      markerEnd="url(#arrow)"
    />
    <Polyline
      points="8,48 36,32 64,44 92,26"
      fill="none"
      stroke="#c9c2b6"
      strokeWidth={2}
      markerStart="url(#dot)"
      markerMid="url(#dot)"
      markerEnd="url(#dot)"
    />
  </Svg>
);
```

## Valid props

| Prop name    |                                              Description                                              |               Type |         Default |
| ------------ | :---------------------------------------------------------------------------------------------------: | -----------------: | --------------: |
| id           |                      Unique identifier used to reference the marker from a shape.                      |           _String_ |     _undefined_ |
| viewBox      |             Defines the coordinate system of the marker contents, as `"minX minY maxX maxY"`.             |           _String_ |     _undefined_ |
| markerWidth  |                  Width of the marker viewport. Only applied when `viewBox` is present.                  | _String_, _Number_ |             _3_ |
| markerHeight |                 Height of the marker viewport. Only applied when `viewBox` is present.                 | _String_, _Number_ |             _3_ |
| refX         |                    Position of the marker point on its x-axis, aligned to the vertex.                    | _String_, _Number_ |             _0_ |
| refY         |                    Position of the marker point on its y-axis, aligned to the vertex.                    | _String_, _Number_ |             _0_ |
| orient       | Rotation applied to the marker. `auto` follows the direction of the shape, `auto-start-reverse` also flips the start marker, and a number sets a fixed angle in degrees. |           _String_, _Number_ |             _0_ |
| markerUnits  |     Coordinate system for the marker. `strokeWidth` scales it with the shape's `strokeWidth`, `userSpaceOnUse` keeps its size constant.     |           _String_ | _strokeWidth_ |

See also [Presentation Attributes](/docs/v4/svg/presentation-attributes)




# LinearGradient
URL: /docs/v4/svg/linear-gradient

The `<LinearGradient />` element lets authors define linear gradients that can be applied to fill or stroke of graphical elements.

```jsx
import { Svg, Defs, LinearGradient, Stop, Rect } from '@react-pdf/renderer';

const Ember = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <LinearGradient id="ember" x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#e82200" />
        <Stop offset="1" stopColor="#8d1602" />
      </LinearGradient>
    </Defs>
    <Rect x="8" y="14" width="104" height="32" rx="4" fill="url(#ember)" />
  </Svg>
);
```

## Valid props

| Prop name         |                                                   Description                                                   |               Type |     Default |
| ----------------- | :-------------------------------------------------------------------------------------------------------------: | -----------------: | ----------: |
| x1                | Defines the x coordinate of the starting point of the vector gradient along which the linear gradient is drawn. | _String_, _Number_ | _undefined_ |
| x2                |  Defines the x coordinate of the ending point of the vector gradient along which the linear gradient is drawn.  | _String_, _Number_ | _undefined_ |
| y1                | Defines the y coordinate of the starting point of the vector gradient along which the linear gradient is drawn. | _String_, _Number_ | _undefined_ |
| y2                |  Defines the y coordinate of the ending point of the vector gradient along which the linear gradient is drawn.  | _String_, _Number_ | _undefined_ |
| xlinkHref         | Reference to another gradient to inherit its stops and attributes from.                                          |           _String_ | _undefined_ |
| gradientTransform | Defines a transformation to be applied to the gradient.                                                          |           _String_ | _undefined_ |
| gradientUnits     | Defines the coordinate system for the gradient attributes. _Valid values: "userSpaceOnUse" or "objectBoundingBox"_ |           _String_ | _undefined_ |




# RadialGradient
URL: /docs/v4/svg/radial-gradient

The `<RadialGradient />` element lets authors define radial gradients that can be applied to fill or stroke of graphical elements.

```jsx
import { Svg, Defs, RadialGradient, Stop, Rect } from '@react-pdf/renderer';

const Glow = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Defs>
      <RadialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
        <Stop offset="0" stopColor="#e82200" />
        <Stop offset="1" stopColor="#8d1602" />
      </RadialGradient>
    </Defs>
    <Rect x="8" y="14" width="104" height="32" rx="4" fill="url(#glow)" />
  </Svg>
);
```

## Valid props

| Prop name         |                                                                             Description                                                                             |               Type |     Default |
| ----------------- | :-----------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------: | ----------: |
| cx                |                                                 Defines the x coordinate of the end circle of the radial gradient.                                                  | _String_, _Number_ | _undefined_ |
| cy                |                                                 Defines the y coordinate of the end circle of the radial gradient.                                                  | _String_, _Number_ | _undefined_ |
| r                 |                                                        Defines the radius of the end circle of the radial gradient.                                                 | _String_, _Number_ | _undefined_ |
| fr                | Defines the radius of the start circle of the radial gradient. The gradient will be drawn such that the 0% `<Stop>` is mapped to the perimeter of the start circle. | _String_, _Number_ | _undefined_ |
| fx                |                                                Defines the x coordinate of the start circle of the radial gradient.                                                 | _String_, _Number_ | _undefined_ |
| fy                |                                                Defines the y coordinate of the start circle of the radial gradient.                                                 | _String_, _Number_ | _undefined_ |
| xlinkHref         | Reference to another gradient to inherit its stops and attributes from.                                                                                              |           _String_ | _undefined_ |
| gradientTransform | Defines a transformation to be applied to the gradient.                                                                                                              |           _String_ | _undefined_ |
| gradientUnits     | Defines the coordinate system for the gradient attributes. _Valid values: "userSpaceOnUse" or "objectBoundingBox"_                                                   |           _String_ | _undefined_ |




# Presentation Attributes
URL: /docs/v4/svg/presentation-attributes

SVG presentation attributes are CSS properties that can be used as attributes on SVG elements. This means it can be passed either inside a `style` object or directly by element's props.

```jsx
import { Svg, Circle, Rect } from '@react-pdf/renderer';

const Attributes = () => (
  <Svg viewBox="0 0 120 60" width={240} height={120}>
    <Rect x="8" y="14" width="44" height="32" fill="#e82200" opacity={0.4} />
    <Circle
      cx="88"
      cy="30"
      r="20"
      fill="#c9c2b6"
      stroke="#8d1602"
      strokeWidth={3}
      strokeDasharray="6 4"
    />
  </Svg>
);
```

## Supported attributes

| Prop name        |                                            Description                                             |               Type |     Default |
| ---------------- | :------------------------------------------------------------------------------------------------: | -----------------: | ----------: |
| color            |               Provides a potential indirect value for the fill or stroke attributes.               |           _String_ | _undefined_ |
| dominantBaseline |            Defines the baseline used to align the box’s text and inline-level contents.            |           _String_ |      _auto_ |
| fill             |             It defines the color of the inside of the graphical element it applies to.             |           _String_ | _undefined_ |
| fillOpacity      |      It specifies the opacity of the color or the content the current object is filled with.       | _String_, _Number_ |         _1_ |
| fillRule         |                It indicates how to determine what side of a path is inside a shape.                |           _String_ |   _nonzero_ |
| opacity          |                 It specifies the transparency of an object or a group of objects.                  | _String_, _Number_ |         _1_ |
| stroke           |                     Defines the color used to paint the outline of the shape.                      |           _String_ | _undefined_ |
| strokeWidth      |                    Defines the width of the stroke to be applied to the shape.                     | _String_, _Number_ |         _1_ |
| strokeOpacity    |                           Defines the opacity of the stroke of a shape.                            | _String_, _Number_ |         _1_ |
| strokeLinecap    |          Defines the shape to be used at the end of open subpaths when they are stroked.           |           _String_ |      _butt_ |
| strokeLinejoin   |            Defines the shape to be used at the corners of paths when they are stroked.             |           _String_ |     _miter_ |
| strokeDasharray  |           Defines the pattern of dashes and gaps used to paint the outline of the shape.           |           _String_ | _undefined_ |
| transform        | Defines a list of transform definitions that are applied to an element and the element's children. |           _String_ | _undefined_ |
| textAnchor       |                       Defines the horizontal alignment of a string of text.                        |           _String_ | _undefined_ |
| visibility       |                       Lets you control the visibility of graphical elements.                       |           _String_ |   _visible_ |
| clipPath         |                  References a [ClipPath](/docs/v4/svg/clip-path) restricting where paint is applied.                  |           _String_ | _undefined_ |
| markerStart      |                  References a [Marker](/docs/v4/svg/marker) drawn on the first vertex of the shape.                  |           _String_ | _undefined_ |
| markerMid        |               References a [Marker](/docs/v4/svg/marker) drawn on every intermediate vertex of the shape.               |           _String_ | _undefined_ |
| markerEnd        |                   References a [Marker](/docs/v4/svg/marker) drawn on the last vertex of the shape.                   |           _String_ | _undefined_ |




# Page wrapping
URL: /docs/v4/advanced/page-wrapping

Semantically, the `<Page />` component represents a single page in the rendered document. However, there are scenarios in which you would expect to have page breaks whenever the page contents exceed their limits, specially when handling big chunks of text. After all, PDFs are paged documents. React-pdf has a built-in wrapping engine that is enabled by default, so you can start creating paged documents right out of the box. If that's not what you need, you can disable this very easily by doing:

```jsx
import { Document, Page } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap={false}>
      // something pretty here
    </Page>
  </Document>
);
```

```jsx
const HR = () => (
  <View style={styles.hr} />
);

const ChapterHeading = ({ number, children, ...props }) => (
  <View style={styles.chapterHeading} {...props}>
    <Text style={styles.chapterNumber}>{number}</Text>
    <View style={styles.chapterRule} />
    <Text style={styles.chapterTitle}>{children}</Text>
    <View style={styles.chapterRule} />
  </View>
);

const Quixote = () => (
  <Document>
    <Page style={styles.body}>
      <Text style={styles.header} fixed>
        Don Quijote de la Mancha
      </Text>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>Don Quijote de la Mancha</Text>
        <HR />
        <Text style={styles.author}>Miguel de Cervantes</Text>
      </View>

      <ChapterHeading number="I">
        Que trata de la condición y ejercicio del famoso hidalgo D. Quijote de la Mancha
      </ChapterHeading>

      <Image style={styles.chapterImage} src="/images/quijote1.jpg" />

      <Text style={styles.text}>
        En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
        mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga
        antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que
        carnero, salpicón las más noches, duelos y quebrantos los sábados,
        lentejas los viernes, algún palomino de añadidura los domingos,
        consumían las tres partes de su hacienda. El resto della concluían sayo
        de velarte, calzas de velludo para las fiestas con sus pantuflos de lo
        mismo, los días de entre semana se honraba con su vellori de lo más
        fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
        que no llegaba a los veinte, y un mozo de campo y plaza, que así
        ensillaba el rocín como tomaba la podadera. Frisaba la edad de nuestro
        hidalgo con los cincuenta años, era de complexión recia, seco de carnes,
        enjuto de rostro; gran madrugador y amigo de la caza. Quieren decir que
        tenía el sobrenombre de Quijada o Quesada (que en esto hay alguna
        diferencia en los autores que deste caso escriben), aunque por
        conjeturas verosímiles se deja entender que se llama Quijana; pero esto
        importa poco a nuestro cuento; basta que en la narración dél no se salga
        un punto de la verdad.
      </Text>
      <Text style={styles.text}>
        Es, pues, de saber, que este sobredicho hidalgo, los ratos que estaba
        ocioso (que eran los más del año) se daba a leer libros de caballerías
        con tanta afición y gusto, que olvidó casi de todo punto el ejercicio de
        la caza, y aun la administración de su hacienda; y llegó a tanto su
        curiosidad y desatino en esto, que vendió muchas hanegas de tierra de
        sembradura, para comprar libros de caballerías en que leer; y así llevó
        a su casa todos cuantos pudo haber dellos; y de todos ningunos le
        parecían tan bien como los que compuso el famoso Feliciano de Silva:
        porque la claridad de su prosa, y aquellas intrincadas razones suyas, le
        parecían de perlas; y más cuando llegaba a leer aquellos requiebros y
        cartas de desafío, donde en muchas partes hallaba escrito: la razón de
        la sinrazón que a mi razón se hace, de tal manera mi razón enflaquece,
        que con razón me quejo de la vuestra fermosura, y también cuando leía:
        los altos cielos que de vuestra divinidad divinamente con las estrellas
        se fortifican, y os hacen merecedora del merecimiento que merece la
        vuestra grandeza.
      </Text>

      <View style={styles.pullQuote}>
        <Text style={styles.pullQuoteText}>
          "La razón de la sinrazón que a mi razón se hace, de tal manera mi razón enflaquece, que con razón me quejo de la vuestra fermosura."
        </Text>
      </View>

      <Text style={styles.text}>
        Con estas y semejantes razones perdía el pobre caballero el juicio, y
        desvelábase por entenderlas, y desentrañarles el sentido, que no se lo
        sacara, ni las entendiera el mismo Aristóteles, si resucitara para sólo
        ello. No estaba muy bien con las heridas que don Belianís daba y
        recibía, porque se imaginaba que por grandes maestros que le hubiesen
        curado, no dejaría de tener el rostro y todo el cuerpo lleno de
        cicatrices y señales; pero con todo alababa en su autor aquel acabar su
        libro con la promesa de aquella inacabable aventura, y muchas veces le
        vino deseo de tomar la pluma, y darle fin al pie de la letra como allí
        se promete; y sin duda alguna lo hiciera, y aun saliera con ello, si
        otros mayores y continuos pensamientos no se lo estorbaran.
      </Text>
      <Text style={styles.text}>
        En resolución, él se enfrascó tanto en su lectura, que se le pasaban las
        noches leyendo de claro en claro, y los días de turbio en turbio, y así,
        del poco dormir y del mucho leer, se le secó el cerebro, de manera que
        vino a perder el juicio. Llenósele la fantasía de todo aquello que leía
        en los libros, así de encantamientos, como de pendencias, batallas,
        desafíos, heridas, requiebros, amores, tormentas y disparates
        imposibles, y asentósele de tal modo en la imaginación que era verdad
        toda aquella máquina de aquellas soñadas invenciones que leía, que para
        él no había otra historia más cierta en el mundo.
      </Text>

      <ChapterHeading number="II" break>
        Que trata de la primera salida que de su tierra hizo el ingenioso Don Quijote
      </ChapterHeading>

      <Image style={styles.chapterImage} src="/images/quijote2.png" />

      <Text style={styles.text}>
        Hechas, pues, estas prevenciones, no quiso aguardar más tiempo a poner
        en efeto su pensamiento, apretándole a ello la falta que él pensaba que
        hacía en el mundo su tardanza, según eran los agravios que pensaba
        deshacer, tuertos que enderezar, sinrazones que emendar y abusos que
        mejorar y deudas que satisfacer. Y así, sin dar parte a persona alguna
        de su intención y sin que nadie le viese, una mañana, antes del día, que
        era uno de los calurosos del mes de Julio, se armó de todas sus armas,
        subió sobre Rocinante, puesta su mal compuesta celada, embrazó su
        adarga, tomó su lanza y por la puerta falsa de un corral salió al campo
        con grandísimo contento y alborozo de ver con cuánta facilidad había
        dado principio a su buen deseo.
      </Text>
      <Text style={styles.text}>
        Yendo, pues, caminando nuestro flamante aventurero, iba hablando consigo
        mesmo, y diciendo: —¿Quién duda, sino que en los venideros tiempos,
        cuando salga a luz la verdadera historia de mis famosos hechos, que el
        sabio que los escribiere no ponga, cuando llegue a contar esta mi
        primera salida tan de mañana, desta manera?: Apenas había el rubicundo
        Apolo tendido por la faz de la ancha y espaciosa tierra las doradas
        hebras de sus hermosos cabellos, y apenas los pequeños y pintados
        pajarillos con sus arpadas lenguas habían saludado con dulce y meliflua
        armonía la venida de la rosada Aurora, que, dejando la blanda cama del
        celoso marido, por las puertas y balcones del manchego horizonte a los
        mortales se mostraba, cuando el famoso caballero don Quijote de la
        Mancha, dejando las ociosas plumas, subió sobre su famoso caballo
        Rocinante y comenzó a caminar por el antiguo y conocido Campo de
        Montiel.
      </Text>
      <Text style={styles.text}>
        Casi todo aquel día caminó sin acontecerle cosa que de contar fuese, de
        lo cual se desesperaba, porque quisiera topar luego luego con quien
        hacer experiencia del valor de su fuerte brazo. Autores hay que dicen
        que la primera aventura que le avino fue la del Puerto Lápice, otros
        dicen que la de los molinos de viento; pero lo que yo he podido
        averiguar en este caso, y lo que he hallado escrito en los anales de la
        Mancha, es que él anduvo todo aquel día, y, al anochecer, su rocín y él
        se hallaron cansados y muertos de hambre, y que, mirando a todas partes
        por ver si descubriría algún castillo o alguna majada de pastores donde
        recogerse y adonde pudiese remediar su mucha hambre y necesidad, vio, no
        lejos del camino por donde iba, una venta, que fue como si viera una
        estrella que, no a los portales, sino a los alcázares de su redención le
        encaminaba. Diose priesa a caminar, y llegó a ella a tiempo que
        anochecía.
      </Text>
      <Text style={styles.pageNumber} render={({ pageNumber, totalPages }) => (
        `${pageNumber} / ${totalPages}`
      )} fixed />
    </Page>
  </Document>
);

Font.register({
  family: 'Oswald',
  src: 'https://fonts.gstatic.com/s/oswald/v13/Y_TKV6o8WovbUd3m_X9aAA.ttf'
});

const styles = StyleSheet.create({
  titleBlock: {
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontFamily: 'Oswald',
    textAlign: 'center',
    color: '#2c1810',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  hr: {
    borderBottomWidth: 1,
    borderBottomColor: '#8B4513',
    width: 60,
    marginVertical: 16,
    alignSelf: 'center',
  },
  author: {
    fontSize: 13,
    textAlign: 'center',
    color: '#8B4513',
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
  },
  body: {
    paddingTop: 50,
    paddingBottom: 65,
    paddingHorizontal: 65,
  },
  header: {
    fontSize: 8,
    marginBottom: 24,
    textAlign: 'center',
    color: '#999',
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
  chapterHeading: {
    alignItems: 'center',
    marginBottom: 20,
    paddingTop: 20,
  },
  chapterNumber: {
    fontSize: 36,
    fontFamily: 'Oswald',
    color: '#8B4513',
    marginBottom: 8,
  },
  chapterRule: {
    borderBottomWidth: 0.5,
    borderBottomColor: '#8B4513',
    width: 40,
    marginVertical: 8,
  },
  chapterTitle: {
    fontSize: 14,
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
    textAlign: 'center',
    color: '#555',
    maxWidth: 320,
    lineHeight: 1.6,
  },
  text: {
    marginBottom: 10,
    fontSize: 11,
    textAlign: 'justify',
    fontFamily: 'Times-Roman',
    lineHeight: 1.7,
    color: '#333',
  },
  pullQuote: {
    marginVertical: 16,
    marginHorizontal: 30,
    paddingLeft: 16,
    borderLeftWidth: 2,
    borderLeftColor: '#8B4513',
  },
  pullQuoteText: {
    fontSize: 12,
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
    lineHeight: 1.7,
    color: '#555',
  },
  chapterImage: {
    marginVertical: 16,
    marginHorizontal: 60,
  },
  pageNumber: {
    position: 'absolute',
    fontSize: 9,
    bottom: 30,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: '#999',
  },
});

ReactPDF.render(<Quixote />);
```

[Open in Playground](/playground?example=page-wrap)

## Breakable vs. unbreakable components

We can identify two different types of components based on how they wrap:

- `Breakable components` try to fill up the remaining space before jumping into a new page. By default, this group is composed by _View_, _Text_ and _Link_ components
- `Unbreakable components` are indivisible, therefore if there isn't enough space for them they just get rendered in the following page. This group is composed by _Image_, _Svg_, _Canvas_ and _Note_.

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  intro: { fontSize: 11, lineHeight: 1.5, marginTop: 7, marginBottom: 16 },
  columns: { flexDirection: 'row', justifyContent: 'space-between' },
  caption: { fontSize: 8, letterSpacing: 1, marginBottom: 5 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginBottom: 6, color: deep },
  band: { borderWidth: 0.75, borderColor: red },
  mark: { fontSize: 9 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
});

const rows = Array.from({ length: 14 }, (_, i) => i + 1);
const hairline = { width: 100, height: 0.5, fill: 'white', fillOpacity: 0.3 };

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Text style={[styles.label, { color: red }]}>REACHING THE PAGE EDGE</Text>
      <Text style={styles.intro}>
        Both blocks below are taller than the room left for them. The View is
        breakable, the Svg is not.
      </Text>

      <View style={styles.columns}>
        <View style={{ width: 118 }}>
          <Text style={styles.caption}>BREAKABLE VIEW</Text>
          <Text style={styles.note}>Cut at the edge, resumed overleaf.</Text>
          <View style={styles.band}>
            {rows.map((n) => (
              <View key={n} style={styles.row}>
                <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
                <Text>table row</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ width: 100 }}>
          <Text style={styles.caption}>UNBREAKABLE SVG</Text>
          <Text style={styles.note}>Cannot be cut, so none of it stays.</Text>
          <Svg width={100} height={336}>
            <Rect width={100} height={336} fill={deep} />
            {rows.map((n) => (
              <Rect key={n} y={n * 24} {...hairline} />
            ))}
            <Text x={10} y={16} fill="white" style={styles.mark}>ONE PIECE</Text>
          </Svg>
        </View>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=breakable-unbreakable)

## Disabling component wrapping

React-pdf also enables you to transform _breakable_ elements into their opposite, forcing them to always render in a new page. This can be done by simply setting the prop `wrap={false}` to any valid component:

```jsx
import { Document, Page, View } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <View wrap={false}>
        // fancy things here
      </View>
    </Page>
  </Document>
);
```

Now, if the `<View />` component happens to be at the bottom of the page without enough space, it will be rendered in a new page as it would be _unbreakable_.

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  intro: { fontSize: 11, lineHeight: 1.5, marginTop: 7, marginBottom: 16 },
  caption: { fontSize: 8, letterSpacing: 1, marginBottom: 5 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginBottom: 6, color: deep },
  band: { width: 118, borderWidth: 0.75, borderColor: red },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
});

const rows = Array.from({ length: 14 }, (_, i) => i + 1);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Text style={[styles.label, { color: red }]}>
        THE SAME BAND, MADE UNBREAKABLE
      </Text>
      <Text style={styles.intro}>
        This is the block that split down the middle in the previous example.
        With wrap turned off it moves the way an Image would.
      </Text>

      <Text style={styles.caption}>BREAKABLE VIEW — WRAP DISABLED</Text>
      <Text style={styles.note}>Most of them fitted here. None stayed.</Text>
      <View style={styles.band} wrap={false}>
        {rows.map((n) => (
          <View key={n} style={styles.row}>
            <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
            <Text>table row</Text>
          </View>
        ))}
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=disable-wrapping)

> **Warning:** `wrap={false}` only works for content that fits on a single page. If the element is taller than the available page height, react-pdf logs a warning and does not continue it on the next page: its contents get squeezed into the space that is left, overlapping each other, and can disappear from the document entirely. Keep it for short blocks such as a table row or a card. To keep a heading together with the content below it, use [`minPresenceAhead`](/docs/v4/advanced/orphans-and-widows) on the heading instead of wrapping both in a `wrap={false}` view.

## Page breaks

Page breaks are useful for separating concerns inside the document, or ensuring that a certain element will always show up on the top of the page.

Adding page breaks in react-pdf is very simple: all you have to do is add the `break` prop to any primitive. This will force the wrapping algorithm to start a new page when rendering that element.

```jsx
import { Document, Page, Text } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <Text break>
        // fancy things here
      </Text>
    </Page>
  </Document>
);
```

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  rule: { borderBottomWidth: 1, borderColor: sand, marginVertical: 8 },
  heading: { fontFamily: 'Helvetica-Bold', fontSize: 19, letterSpacing: -0.4 },
  body: { fontSize: 11, lineHeight: 1.6, marginTop: 10 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginTop: 22, color: deep },
});

const Chapter = ({ tone, number, title, children, ...props }) => (
  <View {...props}>
    <Text style={[styles.label, { color: tone }]}>CHAPTER {number}</Text>
    <View style={styles.rule} />
    <Text style={styles.heading}>{title}</Text>
    <Text style={styles.body}>{children}</Text>
  </View>
);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Chapter tone={red} number="ONE" title="Where the reader starts">
        A chapter this short leaves most of the page unused, and nothing in it
        forces a break. Anything that followed would simply carry on below.
      </Chapter>

      <Text style={styles.note}>
        Room to spare — and the next chapter takes a fresh page anyway.
      </Text>

      <Chapter tone={deep} number="TWO" title="Always at the top" break>
        The break prop starts a new page before this chapter is laid out, so it
        opens at the top of one however much room was left on the page before.
      </Chapter>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=page-breaks)

## Fixed components

There is still another scenario we didn't talk about yet: what if you want to wrap pages but also be able to render a component on _all_ pages? This is where the `fixed` prop comes into play.

```jsx
import { Document, Page, View } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <View fixed>
        // fancy things here
      </View>
    </Page>
  </Document>
);
```

Just by that, the `<View />` component will be placed repeatedly throughout all pages.

> **Protip:** This feature can be very handy for creating nice headers, footers or page numbers, among other use cases. You can even absolutely position fixed elements on your page to create more complex layouts!

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 44, fontSize: 11, color: ink },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: 1.5,
    borderColor: red,
    paddingBottom: 5,
    marginBottom: 12,
  },
  brand: { fontFamily: 'Helvetica-Bold', fontSize: 15, letterSpacing: -0.4 },
  small: { fontSize: 8, letterSpacing: 1.2, color: deep },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    right: 24,
    fontSize: 8,
    letterSpacing: 1.2,
    color: deep,
    textAlign: 'center',
  },
});

const rows = Array.from({ length: 20 }, (_, i) => i + 1);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <View style={styles.header} fixed>
        <Text style={styles.brand}>Field manual</Text>
        <Text style={styles.small}>REV 4</Text>
      </View>

      {rows.map((n) => (
        <View key={n} style={styles.row}>
          <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
          <Text>inspection point</Text>
        </View>
      ))}

      <Text
        style={styles.footer}
        render={({ pageNumber, totalPages }) =>
          `PAGE ${pageNumber} OF ${totalPages}`
        }
        fixed
      />
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=fixed-components)




# Page wrapping
URL: /docs/v4/advanced/page-wrapping

Semantically, the `<Page />` component represents a single page in the rendered document. However, there are scenarios in which you would expect to have page breaks whenever the page contents exceed their limits, specially when handling big chunks of text. After all, PDFs are paged documents. React-pdf has a built-in wrapping engine that is enabled by default, so you can start creating paged documents right out of the box. If that's not what you need, you can disable this very easily by doing:

```jsx
import { Document, Page } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap={false}>
      // something pretty here
    </Page>
  </Document>
);
```

```jsx
const HR = () => (
  <View style={styles.hr} />
);

const ChapterHeading = ({ number, children, ...props }) => (
  <View style={styles.chapterHeading} {...props}>
    <Text style={styles.chapterNumber}>{number}</Text>
    <View style={styles.chapterRule} />
    <Text style={styles.chapterTitle}>{children}</Text>
    <View style={styles.chapterRule} />
  </View>
);

const Quixote = () => (
  <Document>
    <Page style={styles.body}>
      <Text style={styles.header} fixed>
        Don Quijote de la Mancha
      </Text>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>Don Quijote de la Mancha</Text>
        <HR />
        <Text style={styles.author}>Miguel de Cervantes</Text>
      </View>

      <ChapterHeading number="I">
        Que trata de la condición y ejercicio del famoso hidalgo D. Quijote de la Mancha
      </ChapterHeading>

      <Image style={styles.chapterImage} src="/images/quijote1.jpg" />

      <Text style={styles.text}>
        En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
        mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga
        antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que
        carnero, salpicón las más noches, duelos y quebrantos los sábados,
        lentejas los viernes, algún palomino de añadidura los domingos,
        consumían las tres partes de su hacienda. El resto della concluían sayo
        de velarte, calzas de velludo para las fiestas con sus pantuflos de lo
        mismo, los días de entre semana se honraba con su vellori de lo más
        fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
        que no llegaba a los veinte, y un mozo de campo y plaza, que así
        ensillaba el rocín como tomaba la podadera. Frisaba la edad de nuestro
        hidalgo con los cincuenta años, era de complexión recia, seco de carnes,
        enjuto de rostro; gran madrugador y amigo de la caza. Quieren decir que
        tenía el sobrenombre de Quijada o Quesada (que en esto hay alguna
        diferencia en los autores que deste caso escriben), aunque por
        conjeturas verosímiles se deja entender que se llama Quijana; pero esto
        importa poco a nuestro cuento; basta que en la narración dél no se salga
        un punto de la verdad.
      </Text>
      <Text style={styles.text}>
        Es, pues, de saber, que este sobredicho hidalgo, los ratos que estaba
        ocioso (que eran los más del año) se daba a leer libros de caballerías
        con tanta afición y gusto, que olvidó casi de todo punto el ejercicio de
        la caza, y aun la administración de su hacienda; y llegó a tanto su
        curiosidad y desatino en esto, que vendió muchas hanegas de tierra de
        sembradura, para comprar libros de caballerías en que leer; y así llevó
        a su casa todos cuantos pudo haber dellos; y de todos ningunos le
        parecían tan bien como los que compuso el famoso Feliciano de Silva:
        porque la claridad de su prosa, y aquellas intrincadas razones suyas, le
        parecían de perlas; y más cuando llegaba a leer aquellos requiebros y
        cartas de desafío, donde en muchas partes hallaba escrito: la razón de
        la sinrazón que a mi razón se hace, de tal manera mi razón enflaquece,
        que con razón me quejo de la vuestra fermosura, y también cuando leía:
        los altos cielos que de vuestra divinidad divinamente con las estrellas
        se fortifican, y os hacen merecedora del merecimiento que merece la
        vuestra grandeza.
      </Text>

      <View style={styles.pullQuote}>
        <Text style={styles.pullQuoteText}>
          "La razón de la sinrazón que a mi razón se hace, de tal manera mi razón enflaquece, que con razón me quejo de la vuestra fermosura."
        </Text>
      </View>

      <Text style={styles.text}>
        Con estas y semejantes razones perdía el pobre caballero el juicio, y
        desvelábase por entenderlas, y desentrañarles el sentido, que no se lo
        sacara, ni las entendiera el mismo Aristóteles, si resucitara para sólo
        ello. No estaba muy bien con las heridas que don Belianís daba y
        recibía, porque se imaginaba que por grandes maestros que le hubiesen
        curado, no dejaría de tener el rostro y todo el cuerpo lleno de
        cicatrices y señales; pero con todo alababa en su autor aquel acabar su
        libro con la promesa de aquella inacabable aventura, y muchas veces le
        vino deseo de tomar la pluma, y darle fin al pie de la letra como allí
        se promete; y sin duda alguna lo hiciera, y aun saliera con ello, si
        otros mayores y continuos pensamientos no se lo estorbaran.
      </Text>
      <Text style={styles.text}>
        En resolución, él se enfrascó tanto en su lectura, que se le pasaban las
        noches leyendo de claro en claro, y los días de turbio en turbio, y así,
        del poco dormir y del mucho leer, se le secó el cerebro, de manera que
        vino a perder el juicio. Llenósele la fantasía de todo aquello que leía
        en los libros, así de encantamientos, como de pendencias, batallas,
        desafíos, heridas, requiebros, amores, tormentas y disparates
        imposibles, y asentósele de tal modo en la imaginación que era verdad
        toda aquella máquina de aquellas soñadas invenciones que leía, que para
        él no había otra historia más cierta en el mundo.
      </Text>

      <ChapterHeading number="II" break>
        Que trata de la primera salida que de su tierra hizo el ingenioso Don Quijote
      </ChapterHeading>

      <Image style={styles.chapterImage} src="/images/quijote2.png" />

      <Text style={styles.text}>
        Hechas, pues, estas prevenciones, no quiso aguardar más tiempo a poner
        en efeto su pensamiento, apretándole a ello la falta que él pensaba que
        hacía en el mundo su tardanza, según eran los agravios que pensaba
        deshacer, tuertos que enderezar, sinrazones que emendar y abusos que
        mejorar y deudas que satisfacer. Y así, sin dar parte a persona alguna
        de su intención y sin que nadie le viese, una mañana, antes del día, que
        era uno de los calurosos del mes de Julio, se armó de todas sus armas,
        subió sobre Rocinante, puesta su mal compuesta celada, embrazó su
        adarga, tomó su lanza y por la puerta falsa de un corral salió al campo
        con grandísimo contento y alborozo de ver con cuánta facilidad había
        dado principio a su buen deseo.
      </Text>
      <Text style={styles.text}>
        Yendo, pues, caminando nuestro flamante aventurero, iba hablando consigo
        mesmo, y diciendo: —¿Quién duda, sino que en los venideros tiempos,
        cuando salga a luz la verdadera historia de mis famosos hechos, que el
        sabio que los escribiere no ponga, cuando llegue a contar esta mi
        primera salida tan de mañana, desta manera?: Apenas había el rubicundo
        Apolo tendido por la faz de la ancha y espaciosa tierra las doradas
        hebras de sus hermosos cabellos, y apenas los pequeños y pintados
        pajarillos con sus arpadas lenguas habían saludado con dulce y meliflua
        armonía la venida de la rosada Aurora, que, dejando la blanda cama del
        celoso marido, por las puertas y balcones del manchego horizonte a los
        mortales se mostraba, cuando el famoso caballero don Quijote de la
        Mancha, dejando las ociosas plumas, subió sobre su famoso caballo
        Rocinante y comenzó a caminar por el antiguo y conocido Campo de
        Montiel.
      </Text>
      <Text style={styles.text}>
        Casi todo aquel día caminó sin acontecerle cosa que de contar fuese, de
        lo cual se desesperaba, porque quisiera topar luego luego con quien
        hacer experiencia del valor de su fuerte brazo. Autores hay que dicen
        que la primera aventura que le avino fue la del Puerto Lápice, otros
        dicen que la de los molinos de viento; pero lo que yo he podido
        averiguar en este caso, y lo que he hallado escrito en los anales de la
        Mancha, es que él anduvo todo aquel día, y, al anochecer, su rocín y él
        se hallaron cansados y muertos de hambre, y que, mirando a todas partes
        por ver si descubriría algún castillo o alguna majada de pastores donde
        recogerse y adonde pudiese remediar su mucha hambre y necesidad, vio, no
        lejos del camino por donde iba, una venta, que fue como si viera una
        estrella que, no a los portales, sino a los alcázares de su redención le
        encaminaba. Diose priesa a caminar, y llegó a ella a tiempo que
        anochecía.
      </Text>
      <Text style={styles.pageNumber} render={({ pageNumber, totalPages }) => (
        `${pageNumber} / ${totalPages}`
      )} fixed />
    </Page>
  </Document>
);

Font.register({
  family: 'Oswald',
  src: 'https://fonts.gstatic.com/s/oswald/v13/Y_TKV6o8WovbUd3m_X9aAA.ttf'
});

const styles = StyleSheet.create({
  titleBlock: {
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontFamily: 'Oswald',
    textAlign: 'center',
    color: '#2c1810',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  hr: {
    borderBottomWidth: 1,
    borderBottomColor: '#8B4513',
    width: 60,
    marginVertical: 16,
    alignSelf: 'center',
  },
  author: {
    fontSize: 13,
    textAlign: 'center',
    color: '#8B4513',
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
  },
  body: {
    paddingTop: 50,
    paddingBottom: 65,
    paddingHorizontal: 65,
  },
  header: {
    fontSize: 8,
    marginBottom: 24,
    textAlign: 'center',
    color: '#999',
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
  chapterHeading: {
    alignItems: 'center',
    marginBottom: 20,
    paddingTop: 20,
  },
  chapterNumber: {
    fontSize: 36,
    fontFamily: 'Oswald',
    color: '#8B4513',
    marginBottom: 8,
  },
  chapterRule: {
    borderBottomWidth: 0.5,
    borderBottomColor: '#8B4513',
    width: 40,
    marginVertical: 8,
  },
  chapterTitle: {
    fontSize: 14,
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
    textAlign: 'center',
    color: '#555',
    maxWidth: 320,
    lineHeight: 1.6,
  },
  text: {
    marginBottom: 10,
    fontSize: 11,
    textAlign: 'justify',
    fontFamily: 'Times-Roman',
    lineHeight: 1.7,
    color: '#333',
  },
  pullQuote: {
    marginVertical: 16,
    marginHorizontal: 30,
    paddingLeft: 16,
    borderLeftWidth: 2,
    borderLeftColor: '#8B4513',
  },
  pullQuoteText: {
    fontSize: 12,
    fontFamily: 'Times-Roman',
    fontStyle: 'italic',
    lineHeight: 1.7,
    color: '#555',
  },
  chapterImage: {
    marginVertical: 16,
    marginHorizontal: 60,
  },
  pageNumber: {
    position: 'absolute',
    fontSize: 9,
    bottom: 30,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: '#999',
  },
});

ReactPDF.render(<Quixote />);
```

[Open in Playground](/playground?example=page-wrap)

## Breakable vs. unbreakable components

We can identify two different types of components based on how they wrap:

- `Breakable components` try to fill up the remaining space before jumping into a new page. By default, this group is composed by _View_, _Text_ and _Link_ components
- `Unbreakable components` are indivisible, therefore if there isn't enough space for them they just get rendered in the following page. This group is composed by _Image_, _Svg_, _Canvas_ and _Note_.

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  intro: { fontSize: 11, lineHeight: 1.5, marginTop: 7, marginBottom: 16 },
  columns: { flexDirection: 'row', justifyContent: 'space-between' },
  caption: { fontSize: 8, letterSpacing: 1, marginBottom: 5 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginBottom: 6, color: deep },
  band: { borderWidth: 0.75, borderColor: red },
  mark: { fontSize: 9 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
});

const rows = Array.from({ length: 14 }, (_, i) => i + 1);
const hairline = { width: 100, height: 0.5, fill: 'white', fillOpacity: 0.3 };

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Text style={[styles.label, { color: red }]}>REACHING THE PAGE EDGE</Text>
      <Text style={styles.intro}>
        Both blocks below are taller than the room left for them. The View is
        breakable, the Svg is not.
      </Text>

      <View style={styles.columns}>
        <View style={{ width: 118 }}>
          <Text style={styles.caption}>BREAKABLE VIEW</Text>
          <Text style={styles.note}>Cut at the edge, resumed overleaf.</Text>
          <View style={styles.band}>
            {rows.map((n) => (
              <View key={n} style={styles.row}>
                <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
                <Text>table row</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ width: 100 }}>
          <Text style={styles.caption}>UNBREAKABLE SVG</Text>
          <Text style={styles.note}>Cannot be cut, so none of it stays.</Text>
          <Svg width={100} height={336}>
            <Rect width={100} height={336} fill={deep} />
            {rows.map((n) => (
              <Rect key={n} y={n * 24} {...hairline} />
            ))}
            <Text x={10} y={16} fill="white" style={styles.mark}>ONE PIECE</Text>
          </Svg>
        </View>
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=breakable-unbreakable)

## Disabling component wrapping

React-pdf also enables you to transform _breakable_ elements into their opposite, forcing them to always render in a new page. This can be done by simply setting the prop `wrap={false}` to any valid component:

```jsx
import { Document, Page, View } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <View wrap={false}>
        // fancy things here
      </View>
    </Page>
  </Document>
);
```

Now, if the `<View />` component happens to be at the bottom of the page without enough space, it will be rendered in a new page as it would be _unbreakable_.

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  intro: { fontSize: 11, lineHeight: 1.5, marginTop: 7, marginBottom: 16 },
  caption: { fontSize: 8, letterSpacing: 1, marginBottom: 5 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginBottom: 6, color: deep },
  band: { width: 118, borderWidth: 0.75, borderColor: red },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
});

const rows = Array.from({ length: 14 }, (_, i) => i + 1);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Text style={[styles.label, { color: red }]}>
        THE SAME BAND, MADE UNBREAKABLE
      </Text>
      <Text style={styles.intro}>
        This is the block that split down the middle in the previous example.
        With wrap turned off it moves the way an Image would.
      </Text>

      <Text style={styles.caption}>BREAKABLE VIEW — WRAP DISABLED</Text>
      <Text style={styles.note}>Most of them fitted here. None stayed.</Text>
      <View style={styles.band} wrap={false}>
        {rows.map((n) => (
          <View key={n} style={styles.row}>
            <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
            <Text>table row</Text>
          </View>
        ))}
      </View>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=disable-wrapping)

> **Warning:** `wrap={false}` only works for content that fits on a single page. If the element is taller than the available page height, react-pdf logs a warning and does not continue it on the next page: its contents get squeezed into the space that is left, overlapping each other, and can disappear from the document entirely. Keep it for short blocks such as a table row or a card. To keep a heading together with the content below it, use [`minPresenceAhead`](/docs/v4/advanced/orphans-and-widows) on the heading instead of wrapping both in a `wrap={false}` view.

## Page breaks

Page breaks are useful for separating concerns inside the document, or ensuring that a certain element will always show up on the top of the page.

Adding page breaks in react-pdf is very simple: all you have to do is add the `break` prop to any primitive. This will force the wrapping algorithm to start a new page when rendering that element.

```jsx
import { Document, Page, Text } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <Text break>
        // fancy things here
      </Text>
    </Page>
  </Document>
);
```

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, fontSize: 11, color: ink },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8.5, letterSpacing: 1.2 },
  rule: { borderBottomWidth: 1, borderColor: sand, marginVertical: 8 },
  heading: { fontFamily: 'Helvetica-Bold', fontSize: 19, letterSpacing: -0.4 },
  body: { fontSize: 11, lineHeight: 1.6, marginTop: 10 },
  note: { fontSize: 8.5, lineHeight: 1.4, marginTop: 22, color: deep },
});

const Chapter = ({ tone, number, title, children, ...props }) => (
  <View {...props}>
    <Text style={[styles.label, { color: tone }]}>CHAPTER {number}</Text>
    <View style={styles.rule} />
    <Text style={styles.heading}>{title}</Text>
    <Text style={styles.body}>{children}</Text>
  </View>
);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <Chapter tone={red} number="ONE" title="Where the reader starts">
        A chapter this short leaves most of the page unused, and nothing in it
        forces a break. Anything that followed would simply carry on below.
      </Chapter>

      <Text style={styles.note}>
        Room to spare — and the next chapter takes a fresh page anyway.
      </Text>

      <Chapter tone={deep} number="TWO" title="Always at the top" break>
        The break prop starts a new page before this chapter is laid out, so it
        opens at the top of one however much room was left on the page before.
      </Chapter>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=page-breaks)

## Fixed components

There is still another scenario we didn't talk about yet: what if you want to wrap pages but also be able to render a component on _all_ pages? This is where the `fixed` prop comes into play.

```jsx
import { Document, Page, View } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <View fixed>
        // fancy things here
      </View>
    </Page>
  </Document>
);
```

Just by that, the `<View />` component will be placed repeatedly throughout all pages.

> **Protip:** This feature can be very handy for creating nice headers, footers or page numbers, among other use cases. You can even absolutely position fixed elements on your page to create more complex layouts!

```jsx
const red = '#e82200';
const deep = '#8d1602';
const sand = '#c9c2b6';
const ink = '#3e3e3e';

const styles = StyleSheet.create({
  page: { padding: 24, paddingBottom: 44, fontSize: 11, color: ink },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderBottomWidth: 1.5,
    borderColor: red,
    paddingBottom: 5,
    marginBottom: 12,
  },
  brand: { fontFamily: 'Helvetica-Bold', fontSize: 15, letterSpacing: -0.4 },
  small: { fontSize: 8, letterSpacing: 1.2, color: deep },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderColor: sand,
  },
  index: { fontFamily: 'Courier-Bold', color: red, marginRight: 7 },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    right: 24,
    fontSize: 8,
    letterSpacing: 1.2,
    color: deep,
    textAlign: 'center',
  },
});

const rows = Array.from({ length: 20 }, (_, i) => i + 1);

const doc = (
  <Document>
    <Page size="A6" style={styles.page} wrap>
      <View style={styles.header} fixed>
        <Text style={styles.brand}>Field manual</Text>
        <Text style={styles.small}>REV 4</Text>
      </View>

      {rows.map((n) => (
        <View key={n} style={styles.row}>
          <Text style={styles.index}>{String(n).padStart(2, '0')}</Text>
          <Text>inspection point</Text>
        </View>
      ))}

      <Text
        style={styles.footer}
        render={({ pageNumber, totalPages }) =>
          `PAGE ${pageNumber} OF ${totalPages}`
        }
        fixed
      />
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=fixed-components)




# On the fly rendering
URL: /docs/v4/advanced/on-the-fly-rendering

There are some cases in which you may need to generate a document without showing it on screen. For those scenarios, react-pdf provides three different solutions:

## Download link

Is it possible that what you need is just a "Download" button. If that's the case, you can use `<PDFDownloadLink />` to easily create and download your document.

```jsx
import { PDFDownloadLink, Document, Page } from '@react-pdf/renderer';

const MyDoc = () => (
  <Document>
    <Page>
      // My document data
    </Page>
  </Document>
);

const App = () => (
  <div>
    <PDFDownloadLink document={<MyDoc />} fileName="somename.pdf">
      {({ blob, url, loading, error }) =>
        loading ? 'Loading document...' : 'Download now!'
      }
    </PDFDownloadLink>
  </div>
);
```

> **Protip:** You still have access to blob's data if you need it.

## Access blob data

However, react-pdf does not stick to just download the document but also enables direct access to the document's blob data for any other possible use case. All you have to do is make use of `<BlobProvider />`.

```jsx
import { BlobProvider, Document, Page } from '@react-pdf/renderer';

const MyDoc = (
  <Document>
    <Page>
      // My document data
    </Page>
  </Document>
);

const App = () => (
  <div>
    <BlobProvider document={MyDoc}>
      {({ blob, url, loading, error }) => {
        // Do whatever you need with blob here
        return <div>There's something going on on the fly</div>;
      }}
    </BlobProvider>
  </div>
);
```

You can also obtain the blob data imperatively, which may be useful if you are using react-pdf on a non-React frontend (web only).

```jsx
import { pdf, Document, Page } from '@react-pdf/renderer';

const MyDoc = (
  <Document>
    <Page>
      // My document data
    </Page>
  </Document>
);

const blob = pdf(MyDoc).toBlob();
```

## Using the usePDF hook

React-pdf now ships a hook API that will give you direct access to the document data (such as blob or url state) as well as with an _update_ function to trigger document re-rendering. Since document re-computation can be an expensive operation, this hook is perfect solution for those cases in where you need a fine control over when this happens.

```js
import { usePDF, Document, Page } from '@react-pdf/renderer';

const MyDoc = (
  <Document>
    <Page>
      // My document data
    </Page>
  </Document>
);

const App = () => {
  const [instance, updateInstance] = usePDF({ document: MyDoc });

  if (instance.loading) return <div>Loading ...</div>;

  if (instance.error) return <div>Something went wrong: {instance.error}</div>;

  return (
    <a href={instance.url} download="test.pdf">
      Download
    </a>
  );
}
```

> **Protip:** You still have access to blob's data inside `instance.blob` if you need it


# Orphan & widow protection
URL: /docs/v4/advanced/orphans-and-widows

When you layout text, orphans and widows can make the difference between a _good_ document and a _great_ one. That's why react-pdf has a built-in orphan and widow protection that you can use right out of the box.

But react-pdf does not reserve this protection just for text. You can adjust this protection to your convenience by just setting some props to **any react-pdf primitive**:

| Prop name             |                                                     Description                                                      |      Type | Default |
| --------------------- | :------------------------------------------------------------------------------------------------------------------: | --------: | ------: |
| minPresenceAhead      |     Hint that no page wrapping should occur between all sibling elements following the element within _n_ points     | _Integer_ |       0 |
| orphans _(text only)_ | Specifies the minimum number of lines in a text element that must be shown at the bottom of a page or its container. | _Integer_ |       2 |
| widows _(text only)_  |  Specifies the minimum number of lines in a text element that must be shown at the top of a page or its container.   | _Integer_ |       2 |

> **Protip:** You can use this API to ensure that headings do not get rendered at the bottom of a page

```jsx
const styles = StyleSheet.create({
  page: {
    padding: 60
  },
  text: {
    margin: 12,
    fontSize: 14,
    textAlign: 'justify',
    fontFamily: 'Times-Roman'
  },
});

const doc = (
  <Document>
    <Page style={styles.page} size="A4">
      <Text style={{ marginTop: 450 }}>Widows example. Try changing prop value</Text>
      <Text style={styles.text} widows={4}>
        En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
        mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga
        antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que
        carnero, salpicón las más noches, duelos y quebrantos los sábados,
        lentejas los viernes, algún palomino de añadidura los domingos,
        consumían las tres partes de su hacienda. El resto della concluían sayo
        de velarte, calzas de velludo para las fiestas con sus pantuflos de lo
        mismo, los días de entre semana se honraba con su vellori de lo más
        fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
        que no llegaba a los veinte, y un mozo de campo y plaza, que así
        ensillaba el rocín como tomaba la podadera. Frisaba la edad de nuestro
        hidalgo con los cincuenta años, era de complexión recia, seco de carnes,
        enjuto de rostro; gran madrugador y amigo de la caza. Quieren decir que
        tenía el sobrenombre de Quijada o Quesada (que en esto hay alguna
        diferencia en los autores que deste caso escriben), aunque por
        conjeturas verosímiles se deja entender que se llama Quijana; pero esto
        importa poco a nuestro cuento; basta que en la narración dél no se salga
        un punto de la verdad
      </Text>

      <Text style={{ marginTop: 550 }}>Orphans example. Try changing prop value</Text>
      <Text style={styles.text} orphans={4}>
        En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha
        mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga
        antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que
        carnero, salpicón las más noches, duelos y quebrantos los sábados,
        lentejas los viernes, algún palomino de añadidura los domingos,
        consumían las tres partes de su hacienda. El resto della concluían sayo
        de velarte, calzas de velludo para las fiestas con sus pantuflos de lo
        mismo, los días de entre semana se honraba con su vellori de lo más
        fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina
        que no llegaba a los veinte, y un mozo de campo y plaza, que así
        ensillaba el rocín como tomaba la podadera. Frisaba la edad de nuestro
        hidalgo con los cincuenta años, era de complexión recia, seco de carnes,
        enjuto de rostro; gran madrugador y amigo de la caza. Quieren decir que
        tenía el sobrenombre de Quijada o Quesada (que en esto hay alguna
        diferencia en los autores que deste caso escriben), aunque por
        conjeturas verosímiles se deja entender que se llama Quijana; pero esto
        importa poco a nuestro cuento; basta que en la narración dél no se salga
        un punto de la verdad
      </Text>
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=orphans-and-widows)




# Dynamic content
URL: /docs/v4/advanced/dynamic-content

With react-pdf, now it is possible to render dynamic text based on the context in which a certain element is being rendered. All you have to do is to pass a function to the `render` prop of the `<Text />` or `<View />` component. The result will be rendered inside the text block as a child.

```jsx
import { Document, Page } from '@react-pdf/renderer'

const doc = () => (
  <Document>
    <Page wrap>
      <Text render={({ pageNumber, totalPages }) => (
        `${pageNumber} / ${totalPages}`
      )} fixed />

      <View render={({ pageNumber }) => (
        pageNumber % 2 === 0 && (
          <View style={{ background: 'red' }}>
            <Text>I'm only visible in odd pages!</Text>
          </View>
        )
      )} />
    </Page>
  </Document>
);
```

## Available arguments

| Name                          |                 Description                 |      Type |
| ----------------------        | :-----------------------------------------: | --------: |
| pageNumber                    |             Current page number             | _Integer_ |
| totalPages `Text only`        | Total amount of pages in the final document | _Integer_ |
| subPageNumber                 | Current subpage in the Page component       | _Integer_ |
| subPageTotalPages `Text only` | Total amount of pages in the Page component | _Integer_ |

Bear in mind that the `render` function is called twice for `<Text />` elements: once for layout on the page wrapping process, and another one after it's know how many pages the document will have.

> **Protip:** Use this API in conjunction with fixed elements to render page number indicators

```jsx
const styles = StyleSheet.create({
  page: { padding: 60 },
  box: { width: '100%', marginBottom: 30, borderRadius: 5 },
  pageNumbers: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    textAlign: 'center'
  },
});

const doc = (
  <Document>
    <Page style={styles.page} size="A4" wrap>
      <View style={[styles.box, { height: 400, backgroundColor: 'tomato' }]} />
      <View style={[styles.box, { height: 280, backgroundColor: 'crimson' }]} />
      <View style={[styles.box, { height: 600, backgroundColor: 'deepskyblue' }]} />
      <View style={[styles.box, { height: 400, backgroundColor: 'tomato' }]} />
      <Text style={styles.pageNumbers} render={({ pageNumber, totalPages }) => (
        `${pageNumber} / ${totalPages}`
      )} fixed />
    </Page>
  </Document>
);

ReactPDF.render(doc);
```

[Open in Playground](/playground?example=page-numbers)




# Debugging
URL: /docs/v4/advanced/debugging

React-pdf ships a built-in debugging system you can use whenever you have doubts about how elements are being laid out on the page. All you have to do is to set the `debug` prop to `true` on any valid primitive (except _Document_) and re-render the document to see the result on the screen.

```jsx
const styles = StyleSheet.create({
  container: {
    height: 300,
    width: 400,
    margin: 20,
    paddingVertical: 20,
  },
});

const MyDocument = () => (
  <Document>
    <Page>
      <View style={styles.container} debug />
    </Page>
  </Document>
);

ReactPDF.render(<MyDocument />);
```

[Open in Playground](/playground?example=debugging)




# Debugging
URL: /docs/v4/advanced/debugging

React-pdf ships a built-in debugging system you can use whenever you have doubts about how elements are being laid out on the page. All you have to do is to set the `debug` prop to `true` on any valid primitive (except _Document_) and re-render the document to see the result on the screen.

```jsx
const styles = StyleSheet.create({
  container: {
    height: 300,
    width: 400,
    margin: 20,
    paddingVertical: 20,
  },
});

const MyDocument = () => (
  <Document>
    <Page>
      <View style={styles.container} debug />
    </Page>
  </Document>
);

ReactPDF.render(<MyDocument />);
```

[Open in Playground](/playground?example=debugging)




# Usage with Express.js
URL: /docs/v4/advanced/express

```jsx
import React from 'react';
import ReactPDF from '@react-pdf/renderer';

const pdfStream = await ReactPDF.renderToStream(<MyDocument />);
res.setHeader('Content-Type', 'application/pdf');
pdfStream.pipe(res);
pdfStream.on('end', () => console.log('Done streaming, response sent.'));
```



