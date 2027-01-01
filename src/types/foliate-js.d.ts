declare module 'foliate-js/view.js' {
  export interface FoliateTocItem {
    label: string;
    href: string;
    subitems?: FoliateTocItem[];
  }

  export interface FoliateBook {
    toc?: FoliateTocItem[];
    sections: Array<{
      id: string;
      cfi?: string;
      linear?: string;
      load?: () => Promise<Document | string>;
    }>;
    metadata?: {
      title?: string;
      language?: string;
    };
  }

  export interface FoliateLocationDetail {
    fraction?: number;
    cfi?: string;
    tocItem?: { label?: string; href?: string };
    index?: number;
    range?: Range;
  }

  export interface FoliateViewElement extends HTMLElement {
    book?: FoliateBook;
    renderer?: HTMLElement & {
      setStyles?: (css: string) => void;
      getContents?: () => Array<{ doc: Document; index: number; overlayer?: unknown }>;
      goTo?: (target: unknown) => Promise<void>;
    };
    open: (book: File | Blob | string) => Promise<void>;
    close: () => void;
    init: (opts: { lastLocation?: string; showTextStart?: boolean }) => Promise<void>;
    goTo: (target: string | number) => Promise<unknown>;
    goLeft: () => Promise<void>;
    goRight: () => Promise<void>;
    next: () => Promise<void>;
    prev: () => Promise<void>;
    getCFI: (index: number, range?: Range) => string;
    addAnnotation: (
      annotation: { value: string; color?: string; id?: string },
      remove?: boolean
    ) => Promise<unknown>;
    deleteAnnotation: (annotation: { value: string }) => Promise<unknown>;
  }

  export class View extends HTMLElement {}
  export function makeBook(file: File | Blob | string): Promise<FoliateBook>;
}

declare module 'foliate-js/overlayer.js' {
  export class Overlayer {
    static highlight: (rects: DOMRectList | DOMRect[], options?: { color?: string }) => SVGElement;
    static underline: (rects: DOMRectList | DOMRect[], options?: { color?: string }) => SVGElement;
    static outline: (rects: DOMRectList | DOMRect[], options?: { color?: string }) => SVGElement;
  }
}
