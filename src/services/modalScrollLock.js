export function lockDocumentScroll({ body, root, windowRef }) {
  if (!body?.style || !root?.style || !windowRef) return () => {};

  const scrollY = Number(windowRef.scrollY) || 0;
  const previous = {
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyOverflow: body.style.overflow,
    rootOverflow: root.style.overflow,
  };

  body.style.position = 'fixed';
  body.style.top = `${-scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
  root.style.overflow = 'hidden';

  return () => {
    body.style.position = previous.bodyPosition;
    body.style.top = previous.bodyTop;
    body.style.left = previous.bodyLeft;
    body.style.right = previous.bodyRight;
    body.style.width = previous.bodyWidth;
    body.style.overflow = previous.bodyOverflow;
    root.style.overflow = previous.rootOverflow;
    windowRef.scrollTo(0, scrollY);
  };
}
