type ListenerEntry = {
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
};

export class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  composed = true;
  defaultPrevented = false;
  cancelBubble = false;
  target: unknown = null;
  currentTarget: unknown = null;
  eventPhase = 0;
  relatedTarget: unknown = null;
  key = "";
  pointerType = "mouse";
  button = 0;
  buttons = 0;
  clientX = 0;
  clientY = 0;
  detail = 1;
  shiftKey = false;
  ctrlKey = false;
  altKey = false;
  metaKey = false;
  isTrusted = true;
  timeStamp = Date.now();

  constructor(
    type: string,
    init: {
      bubbles?: boolean;
      cancelable?: boolean;
      relatedTarget?: unknown;
      key?: string;
      pointerType?: string;
      button?: number;
      buttons?: number;
      clientX?: number;
      clientY?: number;
      detail?: number;
      shiftKey?: boolean;
      ctrlKey?: boolean;
      altKey?: boolean;
      metaKey?: boolean;
    } = {},
  ) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.cancelable = init.cancelable ?? false;
    this.relatedTarget = init.relatedTarget ?? null;
    this.key = init.key ?? "";
    this.pointerType = init.pointerType ?? "mouse";
    this.button = init.button ?? 0;
    this.buttons = init.buttons ?? 0;
    this.clientX = init.clientX ?? 0;
    this.clientY = init.clientY ?? 0;
    this.detail = init.detail ?? 1;
    this.shiftKey = init.shiftKey ?? false;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
  }

  composedPath(): MiniEventTarget[] {
    if (this.target instanceof MiniEventTarget) {
      return getEventPath(this.target);
    }
    return [];
  }

  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation() {
    this.cancelBubble = true;
  }

  stopImmediatePropagation() {
    this.cancelBubble = true;
  }
}

function getEventPath(start: MiniEventTarget): MiniEventTarget[] {
  const path: MiniEventTarget[] = [];
  let current: MiniEventTarget | null = start;
  while (current) {
    path.push(current);
    if (current instanceof MiniNode && current.parentNode) {
      current = current.parentNode;
    } else if (current instanceof MiniDocument) {
      current = current.defaultView;
    } else {
      current = null;
    }
  }
  return path;
}

export class MiniEventTarget {
  private listeners = new Map<string, ListenerEntry[]>();

  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!listener) return;
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this.listeners.get(type) ?? [];
    if (
      !list.some(
        (entry) => entry.listener === listener && entry.capture === capture,
      )
    ) {
      list.push({ listener, capture });
      this.listeners.set(type, list);
    }
  }

  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    if (!listener) return;
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this.listeners.get(type);
    if (!list) return;
    const next = list.filter(
      (entry) => !(entry.listener === listener && entry.capture === capture),
    );
    if (next.length === 0) this.listeners.delete(type);
    else this.listeners.set(type, next);
  }

  invokeListeners(event: MiniEvent, capturePhase: boolean) {
    const list = this.listeners.get(event.type);
    if (!list) return;
    for (const entry of [...list]) {
      if (entry.capture !== capturePhase) continue;
      event.currentTarget = this;
      if (typeof entry.listener === "function") {
        entry.listener.call(this, event as unknown as Event);
      } else {
        entry.listener.handleEvent(event as unknown as Event);
      }
    }
  }

  dispatchEvent(event: MiniEvent): boolean {
    const path = getEventPath(this);

    event.target = this;
    for (let i = path.length - 1; i >= 1; i--) {
      if (event.cancelBubble) break;
      event.eventPhase = 1;
      path[i].invokeListeners(event, true);
    }
    if (!event.cancelBubble) {
      event.eventPhase = 2;
      this.invokeListeners(event, true);
      this.invokeListeners(event, false);
    }
    if (event.bubbles) {
      for (let i = 1; i < path.length; i++) {
        if (event.cancelBubble) break;
        event.eventPhase = 3;
        path[i].invokeListeners(event, false);
      }
    }
    return !event.defaultPrevented;
  }
}

export class MiniNode extends MiniEventTarget {
  static ELEMENT_NODE = 1;
  static TEXT_NODE = 3;
  static COMMENT_NODE = 8;
  static DOCUMENT_NODE = 9;
  static DOCUMENT_FRAGMENT_NODE = 11;
  static DOCUMENT_POSITION_DISCONNECTED = 1;
  static DOCUMENT_POSITION_PRECEDING = 2;
  static DOCUMENT_POSITION_FOLLOWING = 4;
  static DOCUMENT_POSITION_CONTAINS = 8;
  static DOCUMENT_POSITION_CONTAINED_BY = 16;

  nodeType: number;
  nodeName: string;
  ownerDocument: MiniDocument | null;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  nodeValue: string | null = null;

  constructor(
    nodeType: number,
    nodeName: string,
    ownerDocument: MiniDocument | null,
  ) {
    super();
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get parentElement(): MiniElement | null {
    return this.parentNode instanceof MiniElement ? this.parentNode : null;
  }

  get isConnected(): boolean {
    if (this instanceof MiniDocument) return true;
    let cursor: MiniNode | null = this.parentNode;
    while (cursor) {
      if (cursor instanceof MiniDocument) return true;
      cursor = cursor.parentNode;
    }
    return false;
  }

  getRootNode(): MiniNode {
    if (!this.parentNode) return this;
    let cursor: MiniNode = this.parentNode;
    while (cursor.parentNode) cursor = cursor.parentNode;
    return cursor;
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index >= 0 ? (this.parentNode.childNodes[index + 1] ?? null) : null;
  }

  get previousSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index > 0 ? (this.parentNode.childNodes[index - 1] ?? null) : null;
  }

  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? "";
    return this.childNodes.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.nodeValue = String(value);
      return;
    }
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    if (value !== "" && this.ownerDocument) {
      this.appendChild(this.ownerDocument.createTextNode(String(value)));
    }
  }

  contains(other: unknown): boolean {
    let cursor = other as MiniNode | null;
    while (cursor) {
      if (cursor === this) return true;
      cursor = cursor.parentNode;
    }
    return false;
  }

  compareDocumentPosition(other: MiniNode): number {
    if (this === other) return 0;
    if (this.contains(other)) {
      return (
        MiniNode.DOCUMENT_POSITION_CONTAINED_BY |
        MiniNode.DOCUMENT_POSITION_FOLLOWING
      );
    }
    if (other.contains(this)) {
      return (
        MiniNode.DOCUMENT_POSITION_CONTAINS |
        MiniNode.DOCUMENT_POSITION_PRECEDING
      );
    }
    const root = this.getRootNode();
    if (root !== other.getRootNode()) {
      return MiniNode.DOCUMENT_POSITION_DISCONNECTED;
    }
    const order: MiniNode[] = [];
    const walk = (node: MiniNode) => {
      order.push(node);
      for (const child of node.childNodes) walk(child);
    };
    walk(root);
    return order.indexOf(this) < order.indexOf(other)
      ? MiniNode.DOCUMENT_POSITION_FOLLOWING
      : MiniNode.DOCUMENT_POSITION_PRECEDING;
  }

  appendChild<T extends MiniNode>(child: T): T {
    if (child.nodeType === MiniNode.DOCUMENT_FRAGMENT_NODE) {
      for (const nested of [...child.childNodes]) {
        this.appendChild(nested);
      }
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends MiniNode>(child: T, before: MiniNode | null): T {
    if (!before) return this.appendChild(child);
    if (child.nodeType === MiniNode.DOCUMENT_FRAGMENT_NODE) {
      for (const nested of [...child.childNodes]) {
        this.insertBefore(nested, before);
      }
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = this.childNodes.indexOf(before);
    child.parentNode = this;
    if (index === -1) this.childNodes.push(child);
    else this.childNodes.splice(index, 0, child);
    return child;
  }

  removeChild<T extends MiniNode>(child: T): T {
    const index = this.childNodes.indexOf(child);
    if (index >= 0) this.childNodes.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode) {
      this.parentNode.removeChild(this);
    }
  }
}

type MiniStyle = Record<string, unknown> & {
  setProperty: (name: string, value: string) => void;
  removeProperty: (name: string) => string;
  getPropertyValue: (name: string) => string;
};

function createMiniStyle(): MiniStyle {
  const backing: Record<string, string> = {};
  const style: MiniStyle = {
    setProperty(name: string, value: string) {
      backing[name] = String(value);
      style[name] = String(value);
    },
    removeProperty(name: string) {
      const prev = backing[name] ?? "";
      delete backing[name];
      delete style[name];
      return prev;
    },
    getPropertyValue(name: string) {
      return (
        backing[name] ?? (typeof style[name] === "string" ? style[name] : "")
      );
    },
  };
  return style;
}

function matchesSimpleSelector(el: MiniElement, rawSelector: string): boolean {
  const selector = rawSelector.trim();
  if (!selector) return false;
  if (selector === "*") return true;

  let remaining = selector;
  const tagMatch = remaining.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[1].toUpperCase()) return false;
    remaining = remaining.slice(tagMatch[0].length);
  }

  while (remaining.length > 0) {
    if (remaining.startsWith("[")) {
      const end = remaining.indexOf("]");
      if (end === -1) return false;
      const expr = remaining.slice(1, end);
      remaining = remaining.slice(end + 1);
      const eq = expr.indexOf("=");
      if (eq === -1) {
        if (!el.hasAttribute(expr)) return false;
      } else {
        const attrName = expr.slice(0, eq).trim();
        const rawVal = expr
          .slice(eq + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
        if (el.getAttribute(attrName) !== rawVal) return false;
      }
      continue;
    }
    if (remaining.startsWith(".")) {
      const match = remaining.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!match) return false;
      const classes = el.className.split(/\s+/).filter(Boolean);
      if (!classes.includes(match[1])) return false;
      remaining = remaining.slice(match[0].length);
      continue;
    }
    if (remaining.startsWith("#")) {
      const match = remaining.match(/^#([a-zA-Z0-9_-]+)/);
      if (!match) return false;
      if (el.id !== match[1]) return false;
      remaining = remaining.slice(match[0].length);
      continue;
    }
    if (remaining.startsWith(":not(")) {
      const end = remaining.indexOf(")");
      if (end === -1) return false;
      const inner = remaining.slice(5, end);
      remaining = remaining.slice(end + 1);
      if (matchesSimpleSelector(el, inner)) return false;
      continue;
    }
    if (remaining.startsWith(":disabled")) {
      if (!el.disabled) return false;
      remaining = remaining.slice(":disabled".length);
      continue;
    }
    if (remaining.startsWith(":focus-visible")) {
      if (el.ownerDocument?.activeElement !== el) return false;
      remaining = remaining.slice(":focus-visible".length);
      continue;
    }
    return false;
  }

  return true;
}

export class MiniElement extends MiniNode {
  tagName: string;
  localName: string;
  namespaceURI: string;
  style: MiniStyle = createMiniStyle();
  attributes = new Map<string, string>();
  disabled = false;
  hidden = false;
  inert = false;
  offsetWidth = 100;
  offsetHeight = 40;
  clientWidth = 100;
  clientHeight = 40;
  scrollWidth = 100;
  scrollHeight = 40;
  scrollTop = 0;
  scrollLeft = 0;

  constructor(
    tagName: string,
    ownerDocument: MiniDocument,
    namespaceURI = "http://www.w3.org/1999/xhtml",
  ) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.localName = tagName.toLowerCase();
    this.namespaceURI = namespaceURI;
  }

  get children(): MiniElement[] {
    return this.childNodes.filter(
      (node): node is MiniElement => node instanceof MiniElement,
    );
  }

  get firstElementChild(): MiniElement | null {
    return this.children[0] ?? null;
  }

  get lastElementChild(): MiniElement | null {
    const kids = this.children;
    return kids[kids.length - 1] ?? null;
  }

  get offsetParent(): MiniElement | null {
    return this.parentElement;
  }

  get className(): string {
    return this.attributes.get("class") ?? "";
  }

  set className(value: string) {
    this.attributes.set("class", value);
  }

  get id(): string {
    return this.attributes.get("id") ?? "";
  }

  set id(value: string) {
    this.attributes.set("id", value);
  }

  get tabIndex(): number {
    const attr = this.attributes.get("tabindex");
    return attr !== undefined
      ? Number(attr)
      : this.tagName === "BUTTON"
        ? 0
        : -1;
  }

  set tabIndex(value: number) {
    this.attributes.set("tabindex", String(value));
  }

  get dataset(): Record<string, string> {
    const data: Record<string, string> = {};
    for (const [key, value] of this.attributes) {
      if (!key.startsWith("data-")) continue;
      const camel = key
        .slice(5)
        .replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
      data[camel] = value;
    }
    return data;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
    if (name === "disabled") this.disabled = true;
    if (name === "hidden") this.hidden = true;
    if (name === "inert") this.inert = true;
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === "disabled") this.disabled = false;
    if (name === "hidden") this.hidden = false;
    if (name === "inert") this.inert = false;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  toggleAttribute(name: string, force?: boolean): boolean {
    const next = force !== undefined ? force : !this.hasAttribute(name);
    if (next) this.setAttribute(name, "");
    else this.removeAttribute(name);
    return next;
  }

  matches(selector: string): boolean {
    return selector
      .split(",")
      .some((part) => matchesSimpleSelector(this, part));
  }

  closest(selector: string): MiniElement | null {
    if (this.matches(selector)) return this;
    let cursor: MiniElement | null = this.parentElement;
    while (cursor) {
      if (cursor.matches(selector)) return cursor;
      cursor = cursor.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): MiniElement[] {
    return findAll(this, (el) => el !== this && el.matches(selector));
  }

  querySelector(selector: string): MiniElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  getBoundingClientRect() {
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: this.offsetHeight,
      right: this.offsetWidth,
      width: this.offsetWidth,
      height: this.offsetHeight,
      toJSON() {
        return this;
      },
    };
  }

  getClientRects() {
    return [this.getBoundingClientRect()];
  }

  getAnimations() {
    return [];
  }

  focus() {
    const doc = this.ownerDocument;
    if (!doc || doc.activeElement === this) return;
    const prev = doc.activeElement;
    doc.activeElement = this;
    if (prev) {
      prev.dispatchEvent(
        new MiniEvent("focusout", { bubbles: true, relatedTarget: this }),
      );
      prev.dispatchEvent(
        new MiniEvent("blur", { bubbles: false, relatedTarget: this }),
      );
    }
    this.dispatchEvent(
      new MiniEvent("focusin", { bubbles: true, relatedTarget: prev }),
    );
    this.dispatchEvent(
      new MiniEvent("focus", { bubbles: false, relatedTarget: prev }),
    );
  }

  blur(nextTarget: MiniElement | null = null) {
    const doc = this.ownerDocument;
    if (!doc || doc.activeElement !== this) return;
    doc.activeElement = nextTarget ?? doc.body;
    this.dispatchEvent(
      new MiniEvent("focusout", { bubbles: true, relatedTarget: nextTarget }),
    );
    this.dispatchEvent(
      new MiniEvent("blur", { bubbles: false, relatedTarget: nextTarget }),
    );
  }

  click() {
    if (this.disabled) return;
    this.dispatchEvent(
      new MiniEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
    this.dispatchEvent(
      new MiniEvent("mousedown", { bubbles: true, cancelable: true }),
    );
    this.dispatchEvent(
      new MiniEvent("pointerup", { bubbles: true, cancelable: true }),
    );
    this.dispatchEvent(
      new MiniEvent("mouseup", { bubbles: true, cancelable: true }),
    );
    this.dispatchEvent(
      new MiniEvent("click", { bubbles: true, cancelable: true }),
    );
  }
}

export class MiniDocument extends MiniNode {
  hidden = false;
  defaultView: MiniWindow;
  documentElement: MiniElement;
  head: MiniElement;
  body: MiniElement;
  activeElement: MiniElement | null = null;

  constructor(win: MiniWindow) {
    super(9, "#document", null);
    this.defaultView = win;
    this.documentElement = new MiniElement("html", this);
    this.head = new MiniElement("head", this);
    this.body = new MiniElement("body", this);
    this.activeElement = this.body;
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }

  hasFocus(): boolean {
    return true;
  }

  createElement(tag: string): MiniElement {
    return new MiniElement(tag, this);
  }

  createElementNS(ns: string, tag: string): MiniElement {
    return new MiniElement(tag, this, ns);
  }

  createTextNode(text: string): MiniNode {
    const node = new MiniNode(3, "#text", this);
    node.nodeValue = String(text);
    return node;
  }

  createComment(text: string): MiniNode {
    const node = new MiniNode(8, "#comment", this);
    node.nodeValue = String(text);
    return node;
  }

  createDocumentFragment(): MiniNode {
    return new MiniNode(11, "#document-fragment", this);
  }

  getElementById(id: string): MiniElement | null {
    return findAll(this, (el) => el.id === id)[0] ?? null;
  }

  querySelectorAll(selector: string): MiniElement[] {
    return findAll(this, (el) => el.matches(selector));
  }

  querySelector(selector: string): MiniElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class MiniShadowRoot extends MiniNode {}

class MiniObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

export class MiniWindow extends MiniEventTarget {
  document!: MiniDocument;
  innerWidth = 1280;
  innerHeight = 800;
  scrollX = 0;
  scrollY = 0;
  pageXOffset = 0;
  pageYOffset = 0;
  devicePixelRatio = 1;
  visualViewport = null;
  HTMLElement = MiniElement;
  Element = MiniElement;
  SVGElement = MiniElement;
  HTMLIFrameElement = class extends MiniElement {};
  ShadowRoot = MiniShadowRoot;
  Node = MiniNode;
  Document = MiniDocument;
  Event = MiniEvent;
  MouseEvent = MiniEvent;
  PointerEvent = MiniEvent;
  KeyboardEvent = MiniEvent;
  FocusEvent = MiniEvent;
  ResizeObserver = MiniObserver;
  MutationObserver = MiniObserver;
  IntersectionObserver = MiniObserver;

  getComputedStyle(el: MiniElement) {
    return {
      position: String(el.style.position ?? "static"),
      display: el.hidden ? "none" : String(el.style.display ?? "block"),
      visibility: String(el.style.visibility ?? "visible"),
      overflow: String(el.style.overflow ?? "visible"),
      overflowX: String(el.style.overflowX ?? "visible"),
      overflowY: String(el.style.overflowY ?? "visible"),
      transform: String(el.style.transform ?? "none"),
      scale: String(el.style.scale ?? "none"),
      translate: String(el.style.translate ?? "none"),
      rotate: String(el.style.rotate ?? "none"),
      contain: String(el.style.contain ?? "none"),
      perspective: String(el.style.perspective ?? "none"),
      filter: String(el.style.filter ?? "none"),
      backdropFilter: String(el.style.backdropFilter ?? "none"),
      willChange: String(el.style.willChange ?? "auto"),
      direction: "ltr",
      transitionDuration: "0s",
      transitionDelay: "0s",
      animationName: "none",
      animationDuration: "0s",
      getPropertyValue(prop: string) {
        return el.style.getPropertyValue(prop);
      },
    };
  }

  matchMedia(query: string) {
    return {
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    };
  }

  private rafTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextRafId = 1;

  requestAnimationFrame(cb: FrameRequestCallback): number {
    const id = this.nextRafId++;
    const timer = setTimeout(() => {
      this.rafTimers.delete(id);
      cb(Date.now());
    }, 0);
    this.rafTimers.set(id, timer);
    return id;
  }

  cancelAnimationFrame(id: number) {
    const timer = this.rafTimers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.rafTimers.delete(id);
    }
  }

  clearPendingAnimationFrames() {
    for (const timer of this.rafTimers.values()) {
      clearTimeout(timer);
    }
    this.rafTimers.clear();
  }
}

export function findAll(
  root: MiniNode,
  predicate: (el: MiniElement) => boolean,
): MiniElement[] {
  const result: MiniElement[] = [];
  const walk = (node: MiniNode) => {
    if (node instanceof MiniElement && predicate(node)) {
      result.push(node);
    }
    for (const child of node.childNodes) walk(child);
  };
  walk(root);
  return result;
}

export function findByTestId(root: MiniNode, testId: string): MiniElement[] {
  return findAll(root, (el) => el.getAttribute("data-testid") === testId);
}

const GLOBAL_KEYS = [
  "window",
  "document",
  "Node",
  "Element",
  "HTMLElement",
  "SVGElement",
  "ShadowRoot",
  "Document",
  "getComputedStyle",
  "ResizeObserver",
  "MutationObserver",
  "IntersectionObserver",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const;

export function withMiniDom<T>(
  fn: (env: {
    window: MiniWindow;
    document: MiniDocument;
    container: MiniElement;
    outside: MiniElement;
  }) => T,
): T {
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const key of GLOBAL_KEYS) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  const prevAct = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;

  const win = new MiniWindow();
  const doc = new MiniDocument(win);
  win.document = doc;
  const container = doc.createElement("div");
  const outside = doc.createElement("button");
  doc.body.appendChild(container);
  doc.body.appendChild(outside);

  const globals: Record<string, unknown> = {
    window: win,
    document: doc,
    Node: MiniNode,
    Element: MiniElement,
    HTMLElement: MiniElement,
    SVGElement: MiniElement,
    ShadowRoot: MiniShadowRoot,
    Document: MiniDocument,
    getComputedStyle: win.getComputedStyle.bind(win),
    ResizeObserver: MiniObserver,
    MutationObserver: MiniObserver,
    IntersectionObserver: MiniObserver,
    requestAnimationFrame: win.requestAnimationFrame.bind(win),
    cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  };

  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  }
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;

  const restore = () => {
    win.clearPendingAnimationFrames();
    for (const key of GLOBAL_KEYS) {
      const desc = previous.get(key);
      if (desc === undefined) {
        delete (globalThis as Record<string, unknown>)[key];
      } else {
        Object.defineProperty(globalThis, key, desc);
      }
    }
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = prevAct;
  };

  try {
    const result = fn({ window: win, document: doc, container, outside });
    if (
      result &&
      typeof (result as unknown as PromiseLike<unknown>).then === "function"
    ) {
      return (result as unknown as Promise<unknown>).finally(restore) as T;
    }
    restore();
    return result;
  } catch (error) {
    restore();
    throw error;
  }
}
